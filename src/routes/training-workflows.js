const express=require('express'),crypto=require('crypto'),db=require('../db/pool');
const {requireAuth,requireRole}=require('../middleware/auth');
const engine=require('../services/training-workflows');
const router=express.Router();router.use(requireAuth,requireRole('admin'));
function validation(v){
 const name=String(v.name||'').trim().slice(0,120);
 const courseId=String(v.courseId||'').trim();
 const audienceType=String(v.audienceType||'all').trim();
 const audienceValue=String(v.audienceValue||'').trim();
 const frequency=String(v.frequency||'once'),eventType=String(v.eventType||'');
 const startDate=engine.isoDate(v.startDate);
 const dueDays=Number(v.dueDays??14);
 if(name.length<3||!courseId)throw Error('Workflow name and published course are required');
 if(!['once','daily','weekly','fortnightly','monthly','quarterly','semiannual','annual','event'].includes(frequency))throw Error('Invalid repetition frequency');
 if(frequency==='event'&&!['onboarding','department_transfer','promotion','certification_expiring'].includes(eventType))
  throw Error('Select an event type');
 if(!['all','department','employee'].includes(audienceType))throw Error('Invalid target audience');
 if(audienceType!=='all'&&!audienceValue)throw Error('Select an audience');
 if(!Number.isInteger(dueDays)||dueDays<0||dueDays>365)throw Error('Due days must be 0–365');
 return {name,courseId,audienceType,audienceValue:audienceType==='all'?'':audienceValue,frequency,eventType:frequency==='event'?eventType:null,startDate,dueDays,enabled:v.enabled===true};
}
router.get('/',async(req,res,next)=>{
 try{const result=await db.query('SELECT w.*,c.title AS course_title FROM training_workflows w JOIN training_courses c ON c.id=w.course_id ORDER BY w.created_at DESC LIMIT 100');res.json(result.rows);}
 catch(e){next(e);}
});
router.post('/',async(req,res,next)=>{
 try{
  const v=validation(req.body);
  const course=(await db.query('SELECT status FROM training_courses WHERE id=$1',[v.courseId])).rows[0];
  if(!course||course.status!=='published')return res.status(400).json({error:'Publish the course before creating a workflow'});
  if(v.audienceType==='department'){
   const d=(await db.query('SELECT id FROM departments WHERE id=$1',[v.audienceValue])).rows[0];
   if(!d)return res.status(400).json({error:'Department does not exist'});
  }else if(v.audienceType==='employee'){
   const e=(await db.query('SELECT id FROM employees WHERE id=$1 AND status=$2',[v.audienceValue,'active'])).rows[0];
   if(!e)return res.status(400).json({error:'Employee not found'});
  }
  const id=crypto.randomUUID();
  const result=await db.query(
   'INSERT INTO training_workflows(id,name,course_id,audience_type,audience_value,frequency,start_date,due_days,enabled,created_by,event_type) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
   [id,v.name,v.courseId,v.audienceType,v.audienceValue,v.frequency,v.startDate,v.dueDays,v.enabled,req.user.id,v.eventType]);
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'training.workflow.create','training_workflow',id,JSON.stringify(v)]);
  res.status(201).json(result.rows[0]);
 }catch(e){if(/Invalid|Workflow name|Select an audience|Due days/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.patch('/:id',async(req,res,next)=>{
 try{
  if(typeof req.body.enabled!=='boolean')return res.status(400).json({error:'Specify enabled: true or false'});
  const r=await db.query('UPDATE training_workflows SET enabled=$1,updated_at=now() WHERE id=$2 RETURNING *',[req.body.enabled,req.params.id]);
  if(!r.rowCount)return res.status(404).json({error:'Workflow not found'});
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'training.workflow.toggle','training_workflow',req.params.id,JSON.stringify({enabled:req.body.enabled})]);
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.get('/:id/preview',async(req,res,next)=>{
 try{
  const r=(await db.query('SELECT * FROM training_workflows WHERE id=$1',[req.params.id])).rows[0];
  if(!r)return res.status(404).json({error:'Workflow not found'});
  const result=await engine.preview(r);
  res.json(result);
 }catch(e){next(e);}
});
router.post('/run-now',async(req,res,next)=>{
 try{
  if(req.body.confirm!==true)return res.status(400).json({error:'Confirm the current training assignment run'});
  const result=await engine.run({actorId:req.user.id,manual:true,max:4000});
  res.json(result);
 }catch(e){next(e);}
});
module.exports=router;
