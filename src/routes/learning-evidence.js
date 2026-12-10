// Evidence-first learning and quarterly performance: never equate uploaded emails with authenticated facts.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const text=(s,n=1000)=>String(s??'').trim().slice(0,n);
function numeric(v){return v===null||v===undefined||v===''?null:Number(v);}
function score(baseline,actual,direction){
 if(actual===null||baseline===null)return null;
 const b=Number(baseline),a=Number(actual);
 if(!Number.isFinite(a)||!Number.isFinite(b)||b===0)return null;
 return Math.round(10000*(direction==='lower'?(b-a)/Math.abs(b):(a-b)/Math.abs(b)))/100;
}
const audit=(actor,action,type,id,metadata)=>db.query(
 'INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
 [actor,action,type,id,JSON.stringify(metadata||{})]
);
router.post('/evidence',async(req,res,next)=>{
 try{
  const b=req.body||{},employeeId=text(b.employeeId||req.user.id,120);
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized to submit evidence for employee'});
  const source=text(b.sourceType||'manual',40),title=text(b.title,200),description=text(b.description,4000);
  const ref=text(b.sourceReference,1000),value=numeric(b.metricValue);
  if(!['manual','email_upload','document','metric'].includes(source)||title.length<4)
   return res.status(400).json({error:'Valid source and evidence title required'});
  if(value!==null&&(!Number.isFinite(value)||Math.abs(value)>1e12))return res.status(400).json({error:'Invalid metric value'});
  if(ref&&(!/^https:\/\/[^@/\s]+\.[^@/\s]+(?:\/|$)/i.test(ref)&&!(/^[a-z0-9._/-]{1,500}$/i.test(ref))))
   return res.status(400).json({error:'Reference must be an HTTPS link or safe internal document ID'});
  const kpiId=b.kpiId===undefined||b.kpiId===null?null:Number(b.kpiId);
  if(kpiId!==null){
   const k=(await db.query('SELECT employee_id FROM kpis WHERE id=$1',[kpiId])).rows[0];
   if(!k||k.employee_id!==employeeId)return res.status(422).json({error:'KPI does not belong to selected employee'});
  }
  const taskId=text(b.trainingTaskId,100)||null;
  if(taskId){
   const t=(await db.query('SELECT a.employee_id FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id WHERE t.id=$1',[taskId])).rows[0];
   if(!t||t.employee_id!==employeeId)return res.status(422).json({error:'Task does not belong to selected employee'});
  }
  const occurred= b.occurredAt?new Date(b.occurredAt):new Date();
  if(Number.isNaN(occurred.getTime())||occurred>Date.now()+86400000)return res.status(400).json({error:'Invalid evidence date'});
  const timestamp=occurred.toISOString(),fingerprint=crypto.createHash('sha256')
   .update(JSON.stringify([employeeId,source,title,ref,timestamp.slice(0,10),kpiId,taskId,value,description.slice(0,300)])).digest('hex');
  const id=crypto.randomUUID();
  const q=await db.query([
   'INSERT INTO evidence_items(id,employee_id,kpi_id,training_task_id,source_type,source_reference,title,description,occurred_at,metric_value,fingerprint,submitted_by)',
   'VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) ON CONFLICT(fingerprint) DO NOTHING RETURNING *'
  ].join(' '),[id,employeeId,kpiId,taskId,source,ref,title,description,timestamp,value,fingerprint,req.user.id]);
  if(!q.rowCount)return res.status(409).json({error:'Duplicate evidence already staged'});
  await audit(req.user.id,'evidence.stage','evidence_item',id,{source,employeeId,unverified:true});
  res.status(201).json({id,status:'proposed',authenticity:'unverified',message:'Evidence staged for independent approval; upload alone does not prove authenticity'});
 }catch(e){next(e);}
});
router.get('/evidence',async(req,res,next)=>{
 try{
  const employeeId=text(req.query.employeeId||req.user.id,120);
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const r=await db.query([
   'SELECT id,employee_id,kpi_id,training_task_id,source_type,source_reference,title,description,occurred_at,metric_value,',
   'authenticity,status,submitted_by,reviewed_by,reviewed_at,created_at FROM evidence_items',
   'WHERE employee_id=$1 ORDER BY occurred_at DESC,id LIMIT 250'
  ].join(' '),[employeeId]);res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/evidence/:id/review',requireRole('manager','admin'),async(req,res,next)=>{
 const client=await db.connect();
 try{
  const decision=req.body.decision,apply=req.body.updateKpi===true;
  if(!['approved','rejected'].includes(decision)||apply&&decision!=='approved')
   return res.status(400).json({error:'Valid approval or rejection required'});
  await client.query('BEGIN');
  const e=(await client.query('SELECT * FROM evidence_items WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
  if(!e||e.status!=='proposed'){await client.query('ROLLBACK');return res.status(409).json({error:'Evidence is not pending review'});}
  if(e.employee_id===req.user.id||e.submitted_by===req.user.id||!await canAccessEmployee(req.user,e.employee_id)){await client.query('ROLLBACK');return res.status(403).json({error:'Independent reporting manager approval required'});}
  if(decision==='approved'){
   const scan=(await client.query("SELECT count(*)::int AS pending FROM appraisal_evidence_files WHERE evidence_id=$1 AND status<>'scanned'",[e.id])).rows[0];
   if(scan.pending>0){await client.query('ROLLBACK');return res.status(409).json({error:'Appraisal files must pass independent malware scanning before approval'});}
  }
  if(apply){
   if(!e.kpi_id||e.metric_value===null){await client.query('ROLLBACK');return res.status(422).json({error:'Approved KPI evidence needs a numeric value and linked KPI'});}
   const k=(await client.query('SELECT * FROM kpis WHERE id=$1 FOR UPDATE',[e.kpi_id])).rows[0];
   const open=(await client.query("SELECT 1 FROM cycles WHERE name=$1 AND status='open'",[k.cycle])).rowCount>0;
   if(!open){await client.query('ROLLBACK');return res.status(409).json({error:'This KPI performance cycle is closed'});}
   await client.query('UPDATE kpis SET actual=$1 WHERE id=$2',[e.metric_value,k.id]);
   await client.query('INSERT INTO kpi_observations(kpi_id,employee_id,observed_actual,source,recorded_by,note) VALUES($1,$2,$3,$4,$5,$6)',
    [k.id,e.employee_id,e.metric_value,'approved-evidence',req.user.id,'Evidence ID: '+e.id]);
  }
  await client.query('UPDATE evidence_items SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3',[decision,req.user.id,e.id]);
  await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'evidence.review','evidence_item',e.id,JSON.stringify({decision,appliedToKpi:apply,source:e.source_type,authenticity:e.authenticity})]);
  await client.query('COMMIT');
  res.json({status:decision,updatedKpi:apply,sourceVerified:false});
 }catch(e){await client.query('ROLLBACK').catch(()=>{});next(e);}finally{client.release();}
});
router.post('/assignments/:id/tasks',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT * FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!a)return res.status(404).json({error:'Training assignment not found'});
  if(!await canAccessEmployee(req.user,a.employee_id)||a.employee_id===req.user.id)
   return res.status(403).json({error:'Reporting manager required'});
  const b=req.body||{},baseline=numeric(b.baseline),target=numeric(b.target),title=text(b.title,220),metric=text(b.metricName,120);
  if(title.length<4||metric.length<3||baseline===null||target===null||!Number.isFinite(baseline)||!Number.isFinite(target))
   return res.status(400).json({error:'Task needs title, measurable metric, baseline and target'});
  const id=crypto.randomUUID(),due=b.dueDate?text(b.dueDate,10):null;
  if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return res.status(400).json({error:'Invalid due date'});
  const r=await db.query([
   'INSERT INTO training_outcome_tasks(id,assignment_id,title,metric_name,metric_unit,direction,baseline,target,due_date,assigned_by)',
   'VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *'
  ].join(' '),[id,a.id,title,metric,text(b.metricUnit,40)||'count',b.direction==='lower'?'lower':'higher',baseline,target,due,req.user.id]);
  await audit(req.user.id,'training.task.assign','training_outcome_task',id,{assignmentId:a.id});
  res.status(201).json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/tasks/:id/submit',async(req,res,next)=>{
 try{
  const t=(await db.query('SELECT t.*,a.employee_id FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id WHERE t.id=$1',[req.params.id])).rows[0];
  if(!t)return res.status(404).json({error:'Task not found'});
  if(t.employee_id!==req.user.id)return res.status(403).json({error:'Only assigned employee can submit'});
  if(!['assigned','rejected'].includes(t.status))return res.status(409).json({error:'Already submitted or verified'});
  const actual=numeric(req.body.actual),note=text(req.body.evidenceNote,4000);
  if(actual===null||!Number.isFinite(actual)||note.length<10)return res.status(400).json({error:'Provide a measured result and evidence explanation (10+ characters)'});
  const r=await db.query("UPDATE training_outcome_tasks SET actual=$1,evidence_note=$2,status='submitted',submitted_by=$3 WHERE id=$4 RETURNING *",[actual,note,req.user.id,t.id]);
  await audit(req.user.id,'training.task.submit','training_outcome_task',t.id,{actual,unverified:true});
  res.json({...r.rows[0],improvementPercent:score(t.baseline,actual,t.direction),evidenceVerified:false});
 }catch(e){next(e);}
});
router.post('/tasks/:id/review',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const t=(await db.query('SELECT t.*,a.employee_id FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id WHERE t.id=$1',[req.params.id])).rows[0];
  if(!t)return res.status(404).json({error:'Task not found'});
  if(t.employee_id===req.user.id||!await canAccessEmployee(req.user,t.employee_id))
   return res.status(403).json({error:'Independent verifier required'});
  const decision=req.body.decision;
  if(!['verified','rejected'].includes(decision)||t.status!=='submitted')return res.status(409).json({error:'Only submitted tasks can be reviewed'});
  const r=await db.query("UPDATE training_outcome_tasks SET status=$1,verified_by=$2,verified_at=CASE WHEN $1='verified' THEN now() ELSE NULL END WHERE id=$3 AND status='submitted' RETURNING *",
   [decision,req.user.id,t.id]);
  if(!r.rowCount)return res.status(409).json({error:'Already reviewed'});
  await audit(req.user.id,'training.task.review','training_outcome_task',t.id,{decision});
  res.json({status:decision,improvementPercent:score(t.baseline,t.actual,t.direction),
   interpretation:'Observed task metric; not evidence that training alone caused the change'});
 }catch(e){next(e);}
});
router.get('/tasks',async(req,res,next)=>{
 try{
  const employeeId=text(req.query.employeeId||req.user.id,120);
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const rows=(await db.query([
   'SELECT t.*,a.course_id,a.employee_id,c.title AS course_title FROM training_outcome_tasks t',
   'JOIN training_assignments a ON a.id=t.assignment_id JOIN training_courses c ON c.id=a.course_id',
   'WHERE a.employee_id=$1 ORDER BY t.created_at DESC LIMIT 250'
  ].join(' '),[employeeId])).rows;
  res.json(rows.map(t=>({...t,improvementPercent:score(t.baseline,t.actual,t.direction)})));
 }catch(e){next(e);}
});
router.post('/assignments/:id/learning-checks',async(req,res,next)=>{
 try{
  const assignment=(await db.query('SELECT employee_id FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!assignment)return res.status(404).json({error:'Assignment not found'});
  if(assignment.employee_id!==req.user.id)return res.status(403).json({error:'Only assigned learner can report their assessment'});
  const phase=text(req.body.phase,20),scoreVal=numeric(req.body.score);
  if(!['before','after','followup'].includes(phase)||scoreVal===null||!Number.isFinite(scoreVal)||scoreVal<0||scoreVal>100)
   return res.status(400).json({error:'Phase and score between 0 and 100 required'});
  const id=crypto.randomUUID();
  const r=await db.query([
   'INSERT INTO training_learning_checks(id,assignment_id,phase,score,measured_by,evidence_note)',
   'VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(assignment_id,phase) DO NOTHING RETURNING *'
  ].join(' '),[id,req.params.id,phase,scoreVal,req.user.id,text(req.body.evidenceNote,2000)]);
  if(!r.rowCount)return res.status(409).json({error:'This measurement phase is already recorded'});
  await audit(req.user.id,'training.learning.measure','training_assignment',req.params.id,{phase,score:scoreVal,verified:false});
  res.status(201).json({...r.rows[0],selfReported:true});
 }catch(e){next(e);}
});
router.post('/learning-checks/:id/verify',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const q=(await db.query([
   'SELECT c.*,a.employee_id FROM training_learning_checks c',
   'JOIN training_assignments a ON a.id=c.assignment_id WHERE c.id=$1'
  ].join(' '),[req.params.id])).rows[0];
  if(!q)return res.status(404).json({error:'Learning measurement not found'});
  if(q.measured_by===req.user.id||q.employee_id===req.user.id||!await canAccessEmployee(req.user,q.employee_id))
   return res.status(403).json({error:'Independent manager verification required'});
  if(q.verified_at)return res.status(409).json({error:'Measurement already verified'});
  if(String(req.body.reviewNote||'').trim().length<10)return res.status(400).json({error:'Provide verification details'});
  const r=await db.query('UPDATE training_learning_checks SET verified_by=$1,verified_at=now() WHERE id=$2 AND verified_at IS NULL RETURNING id',[req.user.id,q.id]);
  if(!r.rowCount)return res.status(409).json({error:'Already reviewed'});
  await audit(req.user.id,'learning.check.verify','training_learning_check',q.id,{phase:q.phase,reviewNote:text(req.body.reviewNote,500)});
  res.json({ok:true,verified:true});
 }catch(e){next(e);}
});
router.get('/learning-checks',async(req,res,next)=>{
 try{
  const employeeId=text(req.query.employeeId||req.user.id,120);
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const r=await db.query([
   'SELECT c.id,c.assignment_id,c.phase,c.score,c.measured_at,c.evidence_note,c.verified_by,c.verified_at',
   'FROM training_learning_checks c JOIN training_assignments a ON a.id=c.assignment_id',
   'WHERE a.employee_id=$1 ORDER BY c.measured_at DESC LIMIT 100'
  ].join(' '),[employeeId]);res.json(r.rows);
 }catch(e){next(e);}
});
router.get('/impact/:employeeId',async(req,res,next)=>{
 try{
  if(!await canAccessEmployee(req.user,req.params.employeeId))return res.status(403).json({error:'Not authorized'});
  const tasks=(await db.query([
   'SELECT t.*,a.course_id,c.title AS course_title FROM training_outcome_tasks t',
   'JOIN training_assignments a ON a.id=t.assignment_id JOIN training_courses c ON c.id=a.course_id',
   'WHERE a.employee_id=$1 ORDER BY t.created_at DESC LIMIT 250'
  ].join(' '),[req.params.employeeId])).rows;
  const checks=(await db.query([
   'SELECT p.assignment_id,p.phase,p.score,p.measured_at,p.verified_at',
   'FROM training_learning_checks p JOIN training_assignments a ON a.id=p.assignment_id',
   'WHERE a.employee_id=$1 ORDER BY p.measured_at DESC LIMIT 250'
  ].join(' '),[req.params.employeeId])).rows;
  const per=new Map();
  for(const c of checks){const rec=per.get(c.assignment_id)||{};rec[c.phase]={score:Number(c.score),verified:Boolean(c.verified_at),date:c.measured_at};per.set(c.assignment_id,rec);}
  res.json({employeeId:req.params.employeeId,
   verifiedTaskOutcomes:tasks.filter(t=>t.status==='verified').map(t=>({...t,improvementPercent:score(t.baseline,t.actual,t.direction)})),
   unverifiedTaskCount:tasks.filter(t=>t.status!=='verified').length,
   learningChecks:[...per.entries()].map(([assignmentId,v])=>({assignmentId,...v,
    beforeAfterDelta:v.before&&v.after?v.after.score-v.before.score:null,provenLearning:v.before?.verified&&v.after?.verified===true})),
   interpretation:'Pre/post scores and independently reviewed task outcomes show measured changes, but do not establish that training alone caused them.'});
 }catch(e){next(e);}
});
module.exports=router;
