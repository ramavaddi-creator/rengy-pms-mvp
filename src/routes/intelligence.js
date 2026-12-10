const express=require('express'),crypto=require('crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
function percent(k){
 const target=Number(k.target),actual=Number(k.actual);
 if(!Number.isFinite(target)||target<=0||!Number.isFinite(actual))return null;
 return Math.min(300,Math.round(100*(k.lower_better?target/Math.max(.01,actual):actual/target)));
}
async function overview(){
 const a=(await db.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE status='active')::int AS active FROM employees")).rows[0];
 const t=(await db.query("SELECT count(*)::int AS assigned,count(*) FILTER(WHERE status='completed')::int AS completed,count(*) FILTER(WHERE due_date<current_date AND status<>'completed')::int AS overdue FROM training_assignments")).rows[0];
 const summary=(await db.query("SELECT d.name AS department,count(DISTINCT e.id)::int AS employees FROM departments d LEFT JOIN employees e ON e.dept_id=d.id AND e.status='active' GROUP BY d.id ORDER BY d.name")).rows;
 return {employees:a,training:t,departments:summary,asOf:new Date().toISOString(),source:'verified database counts'};
}
router.get('/overview',requireRole('admin'),async(req,res,next)=>{try{res.json(await overview());}catch(e){next(e);}});
router.get('/manager-brief/:employeeId',async(req,res,next)=>{
 try{
  if(!await canAccessEmployee(req.user,req.params.employeeId))return res.status(403).json({error:'Not authorized'});
  const employee=(await db.query('SELECT id,code,name,dept_id,designation,manager_id FROM employees WHERE id=$1',[req.params.employeeId])).rows[0];
  if(!employee)return res.status(404).json({error:'Employee not found'});
  const metrics=(await db.query('SELECT id,title,cycle,unit,target,actual,lower_better FROM kpis WHERE employee_id=$1 ORDER BY cycle DESC,id LIMIT 30',[employee.id])).rows.map(k=>({...k,achievementPercent:percent(k)}));
  const training=(await db.query('SELECT a.course_id,c.title,a.due_date,a.status,a.progress FROM training_assignments a JOIN training_courses c ON c.id=a.course_id WHERE a.employee_id=$1 ORDER BY a.created_at DESC LIMIT 20',[employee.id])).rows;
  const checkins=(await db.query('SELECT month,text,created_at FROM checkins WHERE employee_id=$1 ORDER BY created_at DESC LIMIT 3',[employee.id])).rows;
  const observations=(await db.query('SELECT kpi_id,observed_actual,recorded_at FROM kpi_observations WHERE employee_id=$1 ORDER BY recorded_at DESC LIMIT 200',[employee.id])).rows;
  const history=new Map();
  for(const point of observations){
    const arr=history.get(point.kpi_id)||[];if(arr.length<5)arr.push(point);history.set(point.kpi_id,arr);
  }
  const risks=metrics.filter(k=>k.achievementPercent!==null&&k.achievementPercent<75).map(k=>({type:'kpi_below_target',kpi:k.title,cycle:k.cycle,achievementPercent:k.achievementPercent}));
  for(const k of metrics){
    const trend=history.get(k.id)||[];
    if(trend.length<2)continue;
    const newest=Number(trend[0].observed_actual),older=Number(trend[1].observed_actual);
    if(older<=0)continue;
    const change=(newest-older)/older;
    if((!k.lower_better&&change<=-0.2)||(k.lower_better&&change>=0.2))risks.push({type:'kpi_worsening_trend',kpi:k.title,changePercent:Math.round(change*100),samples:trend.slice(0,2)});
  }
  for(const a of training)if(a.due_date&&new Date(a.due_date)<new Date()&&a.status!=='completed')risks.push({type:'training_overdue',course:a.title,dueDate:a.due_date});
  res.json({employee,metrics,training,checkins,risks,suggestions:risks.slice(0,5).map(r=>r.type==='kpi_below_target'?'Review causes and coaching support for '+r.kpi:'Discuss training completion plan for '+r.course),generatedAt:new Date().toISOString(),method:'deterministic evidence-based analysis including KPI observations; not an AI employment decision'});
 }catch(e){next(e);}
});
router.get('/settings',requireRole('admin'),async(req,res,next)=>{
 try{res.json((await db.query('SELECT * FROM automation_settings WHERE id=1')).rows[0]);}catch(e){next(e);}
});
router.put('/settings',requireRole('admin'),async(req,res,next)=>{
 try{
  const enabled=req.body.enabled===true;
  const max=Number(req.body.maxActionsPerRun??50);
  if(!Number.isInteger(max)||max<1||max>250)return res.status(400).json({error:'maxActionsPerRun must be 1..250'});
  const r=await db.query("UPDATE automation_settings SET enabled=$1,mode='recommendations-only',max_actions_per_run=$2,updated_by=$3,updated_at=now() WHERE id=1 RETURNING *",[enabled,max,req.user.id]);
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'automation.settings','automation_settings','1',JSON.stringify({enabled,max})]);
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/scan',requireRole('admin'),async(req,res,next)=>{
 try{
  const settings=(await db.query('SELECT * FROM automation_settings WHERE id=1')).rows[0];
  if(!settings||!settings.enabled)return res.status(409).json({error:'Automation paused; enable explicitly first'});
  const kpis=(await db.query("SELECT k.id,k.title,k.cycle,k.target,k.actual,k.lower_better,k.employee_id FROM kpis k JOIN employees e ON e.id=k.employee_id WHERE e.status='active' ORDER BY k.id DESC LIMIT 3000")).rows;
  const overdue=(await db.query("SELECT a.id,a.employee_id,a.due_date,c.title FROM training_assignments a JOIN training_courses c ON c.id=a.course_id JOIN employees e ON e.id=a.employee_id WHERE a.due_date<current_date AND a.status<>'completed' AND e.status='active' ORDER BY a.due_date LIMIT 1000")).rows;
  let inserted=0;
  const proposals=[];
  for(const k of kpis){
   const pct=percent(k);
   if(pct!==null&&pct<75)proposals.push({type:'review_kpi',employeeId:k.employee_id,key:'K:'+k.id+':'+k.cycle,payload:{recommendation:'Investigate KPI variance with employee and manager',kpiTitle:k.title},evidence:{kpiId:k.id,cycle:k.cycle,target:k.target,actual:k.actual,achievementPercent:pct}});
  }
  for(const a of overdue)proposals.push({type:'followup_training',employeeId:a.employee_id,key:'T:'+a.id,payload:{recommendation:'Request training completion plan',courseTitle:a.title},evidence:{assignmentId:a.id,dueDate:a.due_date}});
  for(const p of proposals.slice(0,settings.max_actions_per_run)){
   const fingerprint=crypto.createHash('sha256').update(p.key+':'+p.type).digest('hex');
   const r=await db.query('INSERT INTO automation_actions(id,fingerprint,action_type,employee_id,payload,evidence) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(fingerprint) DO NOTHING RETURNING id',
    [crypto.randomUUID(),fingerprint,p.type,p.employeeId,JSON.stringify(p.payload),JSON.stringify(p.evidence)]);
   inserted+=r.rowCount;
  }
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'automation.scan','automation_settings','1',JSON.stringify({found:proposals.length,inserted})]);
  res.json({found:proposals.length,inserted,mode:'recommendations-only',limit:settings.max_actions_per_run});
 }catch(e){next(e);}
});
router.get('/actions',requireRole('admin'),async(req,res,next)=>{
 try{
  const status=String(req.query.status||'proposed');
  if(!['proposed','approved','rejected'].includes(status))return res.status(400).json({error:'Invalid status'});
  const r=await db.query('SELECT * FROM automation_actions WHERE status=$1 ORDER BY created_at DESC LIMIT 100',[status]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/actions/:id/review',requireRole('admin'),async(req,res,next)=>{
 try{
  const decision=req.body.decision;
  if(!['approved','rejected'].includes(decision))return res.status(400).json({error:'Decision must be approved or rejected'});
  const r=await db.query("UPDATE automation_actions SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3 AND status='proposed' RETURNING id,status",[decision,req.user.id,req.params.id]);
  if(!r.rowCount)return res.status(409).json({error:'Action not found or already reviewed'});
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'automation.review','automation_action',req.params.id,JSON.stringify({decision})]);
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
module.exports=router;
