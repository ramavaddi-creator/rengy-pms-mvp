// Evidence-grounded coaching agent. It has no tools to change payroll, ratings or employee records.
const db=require('../db/pool');
let day='',calls=0;
function budget(){
 const today=new Date().toISOString().slice(0,10);
 if(day!==today){day=today;calls=0;}
 const max=Number(process.env.AI_COACH_MAX_DAILY_CALLS||10);
 if(!Number.isFinite(max)||max<=0||calls>=Math.min(max,100))return false;
 calls++;return true;
}
function safeNumbers(r){
 return {
  matchedKpis:r.metrics.length,
  meanAchievementChangePoints:r.metrics.length?Math.round(r.metrics.reduce((s,x)=>s+x.delta,0)/r.metrics.length*10)/10:null,
  decliningKpis:r.metrics.filter(x=>x.delta<=-10).length,
  improvingKpis:r.metrics.filter(x=>x.delta>=10).length,
  verifiedTaskCount:r.tasks.length,
  verifiedTaskRegressions:r.tasks.filter(x=>x.improvement<-5).length,
  verifiedTaskGains:r.tasks.filter(x=>x.improvement>=5).length,
  outstandingEvidence:r.pendingEvidence,
  beforeAfterChecksVerified:r.verifiedChecks,
  completeness:r.metrics.length>=2&&r.tasks.length>=1?'moderate':'thin'
 };
}
async function measured(employeeId,before,after){
 const old=await db.query('SELECT title,unit,target,actual,lower_better FROM kpis WHERE employee_id=$1 AND cycle=$2',[employeeId,before]);
 const latest=await db.query('SELECT title,unit,target,actual,lower_better FROM kpis WHERE employee_id=$1 AND cycle=$2',[employeeId,after]);
 const prev=new Map(old.rows.map(x=>[x.title.toLowerCase().trim()+'|'+x.unit,x]));
 const ratio=x=>{const t=Number(x.target),a=Number(x.actual);return t>0&&Number.isFinite(a)?Math.min(150,Math.round(100*(x.lower_better?t/Math.max(.01,a):a/t))):null;};
 const metrics=latest.rows.map(x=>{const p=prev.get(x.title.toLowerCase().trim()+'|'+x.unit),a=ratio(x),b=p?ratio(p):null;return p&&a!==null&&b!==null?{delta:a-b}:null;}).filter(Boolean);
 const tasks=(await db.query([
  'SELECT t.baseline,t.actual,t.direction FROM training_outcome_tasks t',
  'JOIN training_assignments a ON a.id=t.assignment_id',
  "WHERE a.employee_id=$1 AND t.status='verified' AND t.actual IS NOT NULL ORDER BY t.verified_at DESC LIMIT 100"
 ].join(' '),[employeeId])).rows.map(t=>{
  const a=Number(t.actual),b=Number(t.baseline);
  return {improvement:b!==0?Math.round(100*(t.direction==='lower'?(b-a)/Math.abs(b):(a-b)/Math.abs(b))):0};
 });
 const pending=(await db.query("SELECT count(*)::int AS n FROM evidence_items WHERE employee_id=$1 AND status='proposed'",[employeeId])).rows[0].n;
 const checks=(await db.query([
  'SELECT count(*)::int n FROM training_learning_checks c JOIN training_assignments a ON a.id=c.assignment_id',
  'WHERE a.employee_id=$1 AND c.verified_at IS NOT NULL'
 ].join(' '),[employeeId])).rows[0].n;
 return {metrics,tasks,pendingEvidence:pending,verifiedChecks:checks};
}
function rules(summary){
 const actions=[];
 if(summary.decliningKpis)actions.push({type:'review_measurements',action:'Review unchanged KPI definitions, source reliability and operational causes before assigning training.'});
 if(summary.verifiedTaskRegressions)actions.push({type:'supervised_practice',action:'Investigate verified post-training task regression and agree on a coached practice assignment.'});
 if(summary.outstandingEvidence)actions.push({type:'evidence_review',action:'Request timely independent review of staged appraisal evidence.'});
 if(!summary.verifiedTaskCount)actions.push({type:'measure_workplace_outcomes',action:'Assign a measurable work task with baseline, target, follow-up and manager verification.'});
 if(summary.completeness==='thin')actions.push({type:'insufficient_evidence',action:'Collect at least two comparable KPI periods and a verified workplace outcome before drawing conclusions.'});
 if(!actions.length)actions.push({type:'continue_measurement',action:'Maintain consistent metrics and check for sustained performance over another review period.'});
 return actions;
}
async function modelAdvice(summary){
 if(process.env.AI_COACH_ENABLED!=='true'||!budget())return null;
 const provider=(process.env.AI_PROVIDER||'rules').toLowerCase(),model=process.env.AI_MODEL;
 if(!model)return null;
 const system='You are a workplace learning measurement assistant. Do not infer causes, personal traits, protected characteristics or make appraisal, compensation, promotion, discipline or termination decisions. Suggest only measurable, reversible manager-reviewed development actions. Return JSON with an actions array containing 1-4 objects with type and action strings. Do not claim facts absent in numeric summary.';
 const prompt=system+'\nAnonymous organization-approved aggregate measurements (no personal identifiers): '+JSON.stringify(summary);
 try{
  let raw;
  if(provider==='openai'&&process.env.OPENAI_API_KEY){
   const r=await fetch('https://api.openai.com/v1/responses',{method:'POST',
    headers:{'content-type':'application/json',authorization:'Bearer '+process.env.OPENAI_API_KEY},
    body:JSON.stringify({model,input:prompt,text:{format:{type:'json_object'}},max_output_tokens:650}),signal:AbortSignal.timeout(7000)});
   if(!r.ok)return null;const j=await r.json();
   raw=j.output?.flatMap(x=>x.content||[]).map(x=>x.text||'').join('')||j.output_text;
  }else if(provider==='gemini'&&process.env.GEMINI_API_KEY){
   const r=await fetch('https://generativelanguage.googleapis.com/v1beta/models/'+encodeURIComponent(model)+':generateContent',
    {method:'POST',headers:{'content-type':'application/json','x-goog-api-key':process.env.GEMINI_API_KEY},
     body:JSON.stringify({contents:[{parts:[{text:prompt}]}],generationConfig:{responseMimeType:'application/json',maxOutputTokens:650}}),
     signal:AbortSignal.timeout(7000)});
   if(!r.ok)return null;const j=await r.json();raw=j.candidates?.[0]?.content?.parts?.find(x=>x.text)?.text;
  }
  if(!raw)return null;
  const parsed=JSON.parse(raw);if(!Array.isArray(parsed.actions))return null;
  const allowed=new Set(['review_measurements','supervised_practice','evidence_review',
   'measure_workplace_outcomes','insufficient_evidence','continue_measurement','skill_practice','set_followup']);
  const prohibited=/\b(terminate|termination|fire|dismiss|sack|demote|demotion|punish|disciplin(e|ary)|salary|pay\s*cut|cut\s*pay|promot(e|ion)|layoff|furlough)\b/i;
  const safe=parsed.actions.slice(0,4)
   .filter(x=>x&&allowed.has(String(x.type||''))&&typeof x.action==='string'&&!prohibited.test(x.action))
   .map(x=>({type:String(x.type),action:String(x.action).slice(0,350)}));
  return safe.length?safe:null;
 }catch(e){return null;}
}
async function advise(employeeId,before,after,consent){
 const evidence=await measured(employeeId,before,after),summary=safeNumbers(evidence);
 const suggested=consent?await modelAdvice(summary):null;
 return {source:suggested?'optional-ai-anonymous':'deterministic-rules',summary,
  recommendations:suggested||rules(summary),confidence:summary.completeness,
  policy:'Recommendations only. No employee data, email content, names or direct identifiers were transmitted to the model.',
  limitations:'Observed changes do not establish causation, accuracy depends on independently verified source data.'};
}
module.exports={advise,measured,safeNumbers,rules};
