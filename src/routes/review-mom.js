const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const txt=(v,max=4000)=>String(v??'').trim().slice(0,max);
const audit=(c,actor,action,id,meta)=>c.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
 [actor,action,'review_mom',id,JSON.stringify(meta||{})]);
async function get(id){return (await db.query('SELECT * FROM review_mom WHERE id=$1',[id])).rows[0];}
async function access(req,r,edit=false){
 if(!r||!await canAccessEmployee(req.user,r.employee_id))return false;
 if(edit)return (isAdmin(req.user)||req.user.role==='manager')&&req.user.id!==r.employee_id;
 return req.user.id!==r.employee_id||r.status!=='draft';
}
async function present(req,res,r){
 if(!await access(req,r))return res.status(404).json({error:'Approved meeting notes not available'});
 const actions=(await db.query('SELECT id,owner_id,title,success_measure,due_date,status,evidence_note,verified_at FROM review_mom_actions WHERE mom_id=$1 ORDER BY created_at,id',[r.id])).rows;
 const view={id:r.id,ratingId:r.rating_id,employeeId:r.employee_id,cycle:r.cycle,
  status:r.status,meetingHeldAt:r.meeting_held_at,approvedAt:r.approved_at,acknowledgedAt:r.acknowledged_at,
  employeeResponse:r.employee_response,generated:r.generated_content,meetingNotes:r.meeting_notes,
  decisions:r.decisions,actions,createdAt:r.created_at};
 // Never expose an unapproved meeting draft to the subject employee.
 res.json(view);
}
router.get('/employee/:employeeId',async(req,res,next)=>{
 try{
  const id=req.params.employeeId,cycle=txt(req.query.cycle,100);
  if(!cycle||!await canAccessEmployee(req.user,id))return res.status(403).json({error:'Authorized employee and cycle required'});
  const r=(await db.query('SELECT * FROM review_mom WHERE employee_id=$1 AND cycle=$2 ORDER BY created_at DESC LIMIT 1',[id,cycle])).rows[0];
  if(!r)return res.status(404).json({error:'No review meeting draft for this cycle'});
  await present(req,res,r);
 }catch(e){next(e);}
});
router.get('/:id',async(req,res,next)=>{
 try{const r=await get(req.params.id);if(!r)return res.status(404).json({error:'Not found'});await present(req,res,r);}
 catch(e){next(e);}
});
router.patch('/:id',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const r=await get(req.params.id);
  if(!await access(req,r,true))return res.status(403).json({error:'Not authorized'});
  if(r.status!=='draft')return res.status(409).json({error:'Approved MoM is locked; create a documented addendum separately'});
  const notes=txt(req.body.meetingNotes,12000);
  const decisions=req.body.decisions;
  if(!Array.isArray(decisions)||decisions.length>20||decisions.some(x=>typeof x!=='string'||x.trim().length>500))
   return res.status(400).json({error:'Provide up to 20 meeting decisions, each under 500 characters'});
  await db.query('UPDATE review_mom SET meeting_notes=$1,decisions=$2,updated_at=now() WHERE id=$3',[notes,JSON.stringify(decisions.map(x=>x.trim()).filter(Boolean)),r.id]);
  await audit(db,req.user.id,'review.mom.edit',r.id,{notesEdited:true,decisionCount:decisions.length});
  res.json({ok:true,status:'draft'});
 }catch(e){next(e);}
});
router.post('/:id/actions',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const r=await get(req.params.id);
  if(!await access(req,r,true))return res.status(403).json({error:'Not authorized'});
  if(r.status!=='draft')return res.status(409).json({error:'Meeting action list locked after approval'});
  const title=txt(req.body.title,260),measure=txt(req.body.successMeasure,500);
  const owner=req.body.ownerId||r.employee_id,due=req.body.dueDate||null;
  if(title.length<4||!measure||due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))
   return res.status(400).json({error:'Action title, measurable success criterion and valid optional due date required'});
  if(owner!==r.employee_id&&owner!==req.user.id)return res.status(403).json({error:'Action owner must be the review employee or reviewer'});
  const id=crypto.randomUUID();
  const q=await db.query('INSERT INTO review_mom_actions(id,mom_id,owner_id,title,success_measure,due_date,created_by) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id,title,status',
   [id,r.id,owner,title,measure,due,req.user.id]);
  await audit(db,req.user.id,'review.mom.action.add',r.id,{actionId:id});
  res.status(201).json(q.rows[0]);
 }catch(e){next(e);}
});
router.post('/:id/approve',requireRole('manager','admin'),async(req,res,next)=>{
 const client=await db.connect();
 try{
  const held=txt(req.body.meetingHeldAt,40),date=new Date(held);
  if(req.body.confirmMeetingHeld!==true||!held||Number.isNaN(date.getTime())||date>Date.now()+60000)
   return res.status(400).json({error:'Confirm an actual completed meeting and provide its real date/time'});
  await client.query('BEGIN');
  const r=(await client.query('SELECT * FROM review_mom WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
  if(!r||r.status!=='draft'){await client.query('ROLLBACK');return res.status(409).json({error:'Draft not available'});}
  if(!await access(req,r,true)){await client.query('ROLLBACK');return res.status(403).json({error:'Not authorized'});}
  if(!r.meeting_notes.trim()){await client.query('ROLLBACK');return res.status(422).json({error:'Enter actual meeting discussion before approving'});}
  const update=await client.query("UPDATE review_mom SET status='approved',meeting_held_at=$1,approved_by=$2,approved_at=now(),updated_at=now() WHERE id=$3 RETURNING id,status",
   [date.toISOString(),req.user.id,r.id]);
  await audit(client,req.user.id,'review.mom.approve',r.id,{meetingHeldAt:date.toISOString()});
  await client.query('COMMIT');res.json(update.rows[0]);
 }catch(e){await client.query('ROLLBACK').catch(()=>{});next(e);}finally{client.release();}
});
router.post('/:id/acknowledge',async(req,res,next)=>{
 try{
  const r=await get(req.params.id);
  if(!r||r.employee_id!==req.user.id)return res.status(403).json({error:'Only the employee can acknowledge receipt'});
  if(r.status!=='approved')return res.status(409).json({error:'Only approved meeting notes may be acknowledged'});
  const response=txt(req.body.response,2000);
  const update=await db.query("UPDATE review_mom SET status='acknowledged',acknowledged_at=now(),employee_response=$1 WHERE id=$2 AND status='approved' RETURNING id,status",
   [response,r.id]);
  if(!update.rowCount)return res.status(409).json({error:'Already acknowledged'});
  await audit(db,req.user.id,'review.mom.acknowledge',r.id,{receiptOnly:true});
  res.json({...update.rows[0],receiptOnly:true,message:'Acknowledgment records receipt, not agreement with the appraisal.'});
 }catch(e){next(e);}
});
router.post('/actions/:id/submit',async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT a.*,m.employee_id,m.status AS mom_status FROM review_mom_actions a JOIN review_mom m ON m.id=a.mom_id WHERE a.id=$1',[req.params.id])).rows[0];
  if(!a||a.owner_id!==req.user.id)return res.status(403).json({error:'Only action owner can report completion'});
  if(a.mom_status==='draft'||a.status!=='open')return res.status(409).json({error:'Approved, open action required'});
  const note=txt(req.body.evidenceNote,2000);
  if(note.length<10)return res.status(400).json({error:'Explain measurable completion evidence (10+ characters)'});
  const r=await db.query("UPDATE review_mom_actions SET status='submitted',evidence_note=$1,submitted_at=now() WHERE id=$2 AND status='open' RETURNING id,status",[note,a.id]);
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/actions/:id/verify',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT a.*,m.employee_id FROM review_mom_actions a JOIN review_mom m ON m.id=a.mom_id WHERE a.id=$1',[req.params.id])).rows[0];
  if(!a||a.owner_id===req.user.id||!await canAccessEmployee(req.user,a.employee_id))return res.status(403).json({error:'Independent authorized reviewer required'});
  const r=await db.query("UPDATE review_mom_actions SET status='verified',verified_by=$1,verified_at=now() WHERE id=$2 AND status='submitted' RETURNING id,status",[req.user.id,a.id]);
  if(!r.rowCount)return res.status(409).json({error:'Submitted action required'});
  await audit(db,req.user.id,'review.mom.action.verify',a.mom_id,{actionId:a.id});
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
module.exports=router;
