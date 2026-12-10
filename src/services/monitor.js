const crypto=require('crypto');
const db=require('../db/pool');
// Only writes recommendations: no emails, pay changes, ratings, promotions or discipline.
async function proposeActions(maxActions=50){
 const kpis=(await db.query("SELECT k.id,k.title,k.cycle,k.target,k.actual,k.lower_better,k.employee_id FROM kpis k JOIN employees e ON e.id=k.employee_id WHERE e.status='active' ORDER BY k.id DESC LIMIT 3000")).rows;
 const overdue=(await db.query("SELECT a.id,a.employee_id,a.due_date,c.title FROM training_assignments a JOIN training_courses c ON c.id=a.course_id JOIN employees e ON e.id=a.employee_id WHERE a.due_date<current_date AND a.status<>'completed' AND e.status='active' ORDER BY a.due_date LIMIT 1000")).rows;
 const proposals=[];
 for(const k of kpis){
  const target=Number(k.target),actual=Number(k.actual);
  if(!Number.isFinite(target)||target<=0||!Number.isFinite(actual))continue;
  const pct=Math.min(300,Math.round(100*(k.lower_better?target/Math.max(.01,actual):actual/target)));
  if(pct<75)proposals.push({type:'review_kpi',employeeId:k.employee_id,key:'K:'+k.id+':'+k.cycle,payload:{recommendation:'Investigate KPI variance with employee and manager',kpiTitle:k.title},evidence:{kpiId:k.id,cycle:k.cycle,target:k.target,actual:k.actual,achievementPercent:pct}});
 }
 for(const a of overdue)proposals.push({type:'followup_training',employeeId:a.employee_id,key:'T:'+a.id,payload:{recommendation:'Request training completion plan',courseTitle:a.title},evidence:{assignmentId:a.id,dueDate:a.due_date}});
 // Agent step 3: compare previously completed training with independently verified workplace tasks.
 const outcomes=(await db.query([
  'SELECT t.id,t.title,t.metric_name,t.baseline,t.actual,t.direction,a.employee_id,c.title AS course_title',
  'FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id',
  'JOIN training_courses c ON c.id=a.course_id',
  "WHERE t.status='verified' AND t.actual IS NOT NULL",
  'ORDER BY t.verified_at DESC LIMIT 1200'
 ].join(' '))).rows;
 for(const t of outcomes){
  const before=Number(t.baseline),after=Number(t.actual);
  if(!Number.isFinite(before)||!Number.isFinite(after)||before===0)continue;
  const improvement=100*(t.direction==='lower'?(before-after)/Math.abs(before):(after-before)/Math.abs(before));
  if(improvement<=-10)proposals.push({
   type:'learning_outcome_regression',employeeId:t.employee_id,key:'OUT:'+t.id,
   payload:{recommendation:'Manager should review whether the employee needs support, changed processes or further practice. Do not presume training failed.',
    training:t.course_title,task:t.title},
   evidence:{trainingTaskId:t.id,metric:t.metric_name,baseline:before,actual:after,improvementPercent:Math.round(improvement)}
  });
 }
 const waiting=(await db.query([
  'SELECT id,employee_id,kpi_id,title,created_at FROM evidence_items',
  "WHERE status='proposed' AND created_at<now()-interval '3 days'",
  'ORDER BY created_at LIMIT 800'
 ].join(' '))).rows;
 for(const e of waiting)proposals.push({
  type:'evidence_review_pending',employeeId:e.employee_id,key:'E:'+e.id,
  payload:{recommendation:'Authorized manager should review staged evidence; do not update appraisal automatically.'},
  evidence:{evidenceId:e.id,kpiId:e.kpi_id,createdAt:e.created_at}
 });
 const expiring=(await db.query([
  'SELECT id,employee_id,expires_at,course_id FROM employee_certifications',
  "WHERE expires_at IS NOT NULL AND expires_at<now()+interval '30 days'",
  'ORDER BY expires_at LIMIT 800'
 ].join(' '))).rows;
 for(const c of expiring)proposals.push({
  type:'certification_renewal',employeeId:c.employee_id,key:'CERT:'+c.id,
  payload:{recommendation:'Manager should schedule certification refresher and confirm validity.'},
  evidence:{certificateId:c.id,courseId:c.course_id,expiresAt:c.expires_at}
 });

 let inserted=0;
 for(const p of proposals.slice(0,maxActions)){
  const fingerprint=crypto.createHash('sha256').update(p.key+':'+p.type).digest('hex');
  const r=await db.query('INSERT INTO automation_actions(id,fingerprint,action_type,employee_id,payload,evidence) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(fingerprint) DO NOTHING RETURNING id',
   [crypto.randomUUID(),fingerprint,p.type,p.employeeId,JSON.stringify(p.payload),JSON.stringify(p.evidence)]);
  inserted+=r.rowCount;
 }
 return {found:proposals.length,inserted,mode:'recommendations-only',limit:maxActions};
}
let timer=null;
function startMonitor(){
 if(process.env.AUTOMATION_WORKER_ENABLED!=='true')return;
 const minutes=Number(process.env.AUTOMATION_MONITOR_INTERVAL_MINUTES||60);
 if(!Number.isFinite(minutes)||minutes<15||minutes>1440)throw Error('Monitor interval must be 15..1440 minutes');
 timer=setInterval(async()=>{
  const client=await db.connect().catch(()=>null);if(!client)return;
  let locked=false;
  try{
   const lock=await client.query('SELECT pg_try_advisory_lock($1) AS acquired',[1247739]);
   locked=lock.rows[0].acquired;
   if(!locked)return;
   const settings=(await client.query('SELECT * FROM automation_settings WHERE id=1')).rows[0];
   if(!settings||!settings.enabled)return;
   const result=await proposeActions(settings.max_actions_per_run);
   await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[null,'automation.scheduled_scan','automation_settings','1',JSON.stringify(result)]);
  }catch(e){console.error('Background recommendation scan failed:',e.message);
   require('./incident-engine').report('app_error',e.code||'agent_scan_failure','Agent monitor scan failed; review worker logs').catch(()=>{});}
  finally{if(locked)await client.query('SELECT pg_advisory_unlock($1)',[1247739]).catch(()=>{});client.release();}
 },minutes*60000);
 timer.unref();
 console.log('Recommendation monitor configured for '+minutes+' minute interval; governed by database pause switch');
}
module.exports={proposeActions,startMonitor};
