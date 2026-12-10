const express=require('express'),crypto=require('crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const uuid=()=>crypto.randomUUID();
const audit=async(actor,action,type,id,metadata={})=>db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[actor,action,type,id,JSON.stringify(metadata)]);
const clean=(x,n=255)=>String(x||'').trim().slice(0,n);
function validUrl(s){if(!s)return true;try{return ['https:','http:'].includes(new URL(s).protocol);}catch(e){return false;}}
router.get('/courses',async(req,res,next)=>{
 try{const admin=isAdmin(req.user);
 const r=await db.query(admin?'SELECT * FROM training_courses ORDER BY created_at DESC':'SELECT * FROM training_courses WHERE status=$1 ORDER BY created_at DESC',admin?[]:['published']);
 res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/courses',requireRole('admin'),async(req,res,next)=>{
 try{
  const title=clean(req.body.title);
  if(title.length<3)return res.status(400).json({error:'Course title required'});
  const modality=clean(req.body.modality)||'self-paced';
  if(!['self-paced','classroom','virtual','blended'].includes(modality))return res.status(400).json({error:'Invalid modality'});
  const duration=Number(req.body.durationMinutes||0);
  if(!Number.isInteger(duration)||duration<0||duration>100000)return res.status(400).json({error:'Invalid duration'});
  const certificateValidDays=Number(req.body.certificateValidDays??0);
  if(!Number.isInteger(certificateValidDays)||certificateValidDays<0||certificateValidDays>3650)return res.status(400).json({error:'Certificate validity must be 0–3650 days'});
  const id=uuid();
  await db.query('INSERT INTO training_courses(id,title,description,category,modality,duration_minutes,required,status,created_by,certificate_valid_days) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
   [id,title,clean(req.body.description,5000),clean(req.body.category)||'General',modality,duration,Boolean(req.body.required),'draft',req.user.id,certificateValidDays]);
  await audit(req.user.id,'training.course.create','training_course',id,{title});
  res.status(201).json({id,title,status:'draft'});
 }catch(e){next(e);}
});
router.patch('/courses/:id',requireRole('admin'),async(req,res,next)=>{
 try{
  const status=clean(req.body.status);
  if(!['draft','published','archived'].includes(status))return res.status(400).json({error:'Invalid course status'});
  const r=await db.query('UPDATE training_courses SET status=$1 WHERE id=$2 RETURNING id,status',[status,req.params.id]);
  if(!r.rowCount)return res.status(404).json({error:'Course not found'});
  await audit(req.user.id,'training.course.status','training_course',req.params.id,{status});
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/courses/:id/modules',requireRole('admin'),async(req,res,next)=>{
 try{
  const title=clean(req.body.title),url=clean(req.body.resourceUrl,2000);
  const kind=clean(req.body.mediaType,20)||'text',transcript=clean(req.body.transcript,12000),
   captionUrl=clean(req.body.captionUrl,2000),durationSeconds=Number(req.body.durationSeconds||0);
  if(!title||!['text','video','audio','document','image'].includes(kind)||!validUrl(url)||!validUrl(captionUrl))
    return res.status(400).json({error:'Valid title, media type and HTTP(S) resource URL required'});
  const mediaFileId=clean(req.body.mediaFileId,100)||null;
  if(kind!=='text'&&!url&&!mediaFileId)return res.status(400).json({error:'Secure media link or approved private media ID required'});
  if(mediaFileId){
   const file=(await db.query('SELECT course_id,media_type,status FROM training_media_files WHERE id=$1',[mediaFileId])).rows[0];
   if(!file||file.course_id!==req.params.id||file.media_type!==kind||file.status!=='approved')
    return res.status(422).json({error:'Private media must be scanned, approved and belong to this course'});
  }
  if((url||captionUrl)&&(![url,captionUrl].filter(Boolean).every(x=>x.startsWith('https://')&&!new URL(x).username&&!new URL(x).password)))
    return res.status(400).json({error:'Media must use HTTPS without embedded credentials'});
  if(!Number.isInteger(durationSeconds)||durationSeconds<0||durationSeconds>86400)return res.status(400).json({error:'Invalid media duration'});
  const id=uuid();
  const r=await db.query('INSERT INTO training_modules(id,course_id,title,content,resource_url,position,media_type,transcript,caption_url,duration_seconds,media_file_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11) RETURNING *',
   [id,req.params.id,title,clean(req.body.content,10000),url||null,Number(req.body.position)||0,kind,transcript,captionUrl||null,durationSeconds,mediaFileId]);
  res.status(201).json(r.rows[0]);
 }catch(e){if(e.code==='23503')return res.status(404).json({error:'Course not found'});next(e);}
});
router.get('/courses/:id',async(req,res,next)=>{
 try{
  const r=await db.query('SELECT * FROM training_courses WHERE id=$1',[req.params.id]);
  if(!r.rowCount||(r.rows[0].status!=='published'&&!isAdmin(req.user)))return res.status(404).json({error:'Course not found'});
  const modules=(await db.query('SELECT id,title,content,resource_url,position,media_type,transcript,caption_url,duration_seconds,version,media_file_id FROM training_modules WHERE course_id=$1 ORDER BY position,id',[req.params.id])).rows;
  res.json({...r.rows[0],modules});
 }catch(e){next(e);}
});
router.post('/assignments',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const employeeId=clean(req.body.employeeId),courseId=clean(req.body.courseId);
  if(!employeeId||!courseId)return res.status(400).json({error:'employeeId and courseId required'});
  if(req.user.id===employeeId&&!isAdmin(req.user))return res.status(403).json({error:'Manager cannot assign to self'});
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not in your reporting team'});
  const course=(await db.query('SELECT status FROM training_courses WHERE id=$1',[courseId])).rows[0];
  if(!course||course.status!=='published')return res.status(400).json({error:'Course must be published'});
  const due=clean(req.body.dueDate)||null;
  if(due&&!/^\d{4}-\d{2}-\d{2}$/.test(due))return res.status(400).json({error:'Use YYYY-MM-DD'});
  const prereqs=(await db.query('SELECT requires_course_id FROM training_course_prerequisites WHERE course_id=$1',[courseId])).rows;
  for(const prereq of prereqs){
   const met=(await db.query("SELECT 1 FROM training_assignments WHERE employee_id=$1 AND course_id=$2 AND status='completed' LIMIT 1",[employeeId,prereq.requires_course_id])).rowCount>0;
   if(!met)return res.status(409).json({error:'Required prerequisite course not yet completed'});
  }
  const id=uuid();
  const r=await db.query('INSERT INTO training_assignments(id,course_id,employee_id,assigned_by,due_date) VALUES($1,$2,$3,$4,$5) ON CONFLICT(course_id,employee_id,period_key) DO NOTHING RETURNING *',
   [id,courseId,employeeId,req.user.id,due]);
  if(!r.rowCount)return res.status(409).json({error:'Already assigned'});
  await audit(req.user.id,'training.assign','training_assignment',id,{courseId,employeeId});
  res.status(201).json(r.rows[0]);
 }catch(e){if(e.code==='23503')return res.status(400).json({error:'Employee not found'});next(e);}
});
router.get('/all-assignments',requireRole('admin'),async(req,res,next)=>{
 try{
  const r=await db.query('SELECT a.*,c.title AS course_title,e.name AS employee_name,e.code AS employee_code FROM training_assignments a JOIN training_courses c ON c.id=a.course_id JOIN employees e ON e.id=a.employee_id ORDER BY a.created_at DESC LIMIT 300');
  res.json(r.rows);
 }catch(e){next(e);}
});
router.get('/team-assignments',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const admin=isAdmin(req.user);
  const sql=[
   'SELECT a.*,c.title AS course_title,e.name AS employee_name,e.code AS employee_code',
   'FROM training_assignments a JOIN training_courses c ON c.id=a.course_id',
   'JOIN employees e ON e.id=a.employee_id',
   'WHERE ($1::boolean=true OR EXISTS(',
   'WITH RECURSIVE chain AS (SELECT id,manager_id,ARRAY[id]::text[] seen,0 depth FROM employees WHERE id=e.id',
   'UNION ALL SELECT x.id,x.manager_id,c.seen||x.id,c.depth+1 FROM employees x JOIN chain c ON x.id=c.manager_id',
   'WHERE c.depth<24 AND NOT x.id=ANY(c.seen)) SELECT 1 FROM chain WHERE manager_id=$2))',
   'ORDER BY a.created_at DESC LIMIT 300'
  ].join(' ');
  const r=await db.query(sql,[admin,req.user.id]);res.json(r.rows);
 }catch(e){next(e);}
});
router.get('/assignments',async(req,res,next)=>{
 try{
  const employeeId=clean(req.query.employeeId)||req.user.id;
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const r=await db.query('SELECT a.*,c.title,c.category,c.modality,c.duration_minutes FROM training_assignments a JOIN training_courses c ON c.id=a.course_id WHERE a.employee_id=$1 ORDER BY a.created_at DESC',[employeeId]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.patch('/assignments/:id/progress',async(req,res,next)=>{
 try{
  const r=(await db.query('SELECT * FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!r)return res.status(404).json({error:'Assignment not found'});
  if(r.employee_id!==req.user.id)return res.status(403).json({error:'Only assigned employee can report progress'});
  if(['completed','submitted'].includes(r.status))return res.status(409).json({error:'Already submitted'});
  const progress=Number(req.body.progress);
  if(!Number.isInteger(progress)||progress<0||progress>100)return res.status(400).json({error:'Progress must be 0..100'});
  await db.query('UPDATE training_assignments SET progress=$1,status=$2 WHERE id=$3',[progress,progress===100?'submitted':'in_progress',r.id]);
  await audit(req.user.id,'training.progress','training_assignment',r.id,{progress});
  res.json({id:r.id,progress,status:progress===100?'submitted':'in_progress',requiresVerification:true});
 }catch(e){next(e);}
});
router.post('/assignments/:id/verify',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const r=(await db.query('SELECT * FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!r)return res.status(404).json({error:'Assignment not found'});
  if(!await canAccessEmployee(req.user,r.employee_id)||req.user.id===r.employee_id)return res.status(403).json({error:'Not an authorized verifier'});
  if(r.status!=='submitted')return res.status(409).json({error:'Completion must first be submitted'});
  const assessment=(await db.query('SELECT id FROM training_assessments WHERE course_id=$1',[r.course_id])).rows[0];
  if(assessment){
   const passed=(await db.query('SELECT 1 FROM training_attempts WHERE assessment_id=$1 AND employee_id=$2 AND assignment_id=$3 AND passed=true LIMIT 1',[assessment.id,r.employee_id,r.id])).rowCount>0;
   if(!passed)return res.status(409).json({error:'Passing assessment required'});
  }
  const client=await db.connect();
  try{
   await client.query('BEGIN');
   const updated=await client.query("UPDATE training_assignments SET status='completed',completed_at=now(),manager_verified_at=now() WHERE id=$1 AND status='submitted' RETURNING id",[r.id]);
   if(!updated.rowCount){await client.query('ROLLBACK');return res.status(409).json({error:'Completion already reviewed'});}
   const course=(await client.query('SELECT certificate_valid_days FROM training_courses WHERE id=$1',[r.course_id])).rows[0];
   if(course&&course.certificate_valid_days>0){
    await client.query("INSERT INTO employee_certifications(id,employee_id,course_id,assignment_id,expires_at,verified_by) VALUES($1,$2,$3,$4,now()+($5::int * interval '1 day'),$6) ON CONFLICT(assignment_id) DO NOTHING",
     [uuid(),r.employee_id,r.course_id,r.id,course.certificate_valid_days,req.user.id]);
   }
   await client.query('COMMIT');
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
  await audit(req.user.id,'training.verify','training_assignment',r.id,{employeeId:r.employee_id});
  res.json({ok:true,status:'completed'});
 }catch(e){next(e);}
});
router.post('/courses/:id/assessment',requireRole('admin'),async(req,res,next)=>{
 try{
  const questions=req.body.questions;
  if(!Array.isArray(questions)||questions.length<1||questions.length>30||
   !questions.every(q=>q&&typeof q.question==='string'&&q.question.length>2&&Array.isArray(q.options)&&q.options.length>=2&&q.options.length<=6&&q.options.every(s=>typeof s==='string')&&Number.isInteger(q.answerIndex)&&q.answerIndex>=0&&q.answerIndex<q.options.length))return res.status(400).json({error:'Invalid assessment questions'});
  const pass=Number(req.body.passingPercentage??70);
  if(!Number.isInteger(pass)||pass<0||pass>100)return res.status(400).json({error:'Invalid passing percentage'});
  const id=uuid();
  await db.query('INSERT INTO training_assessments(id,course_id,questions,passing_percentage) VALUES($1,$2,$3,$4) ON CONFLICT DO NOTHING',[id,req.params.id,JSON.stringify(questions),pass]);
  await audit(req.user.id,'training.assessment.create','training_course',req.params.id,{questions:questions.length});
  res.status(201).json({id,questions:questions.length});
 }catch(e){if(e.code==='23503')return res.status(404).json({error:'Course not found'});next(e);}
});
router.get('/courses/:id/assessment',async(req,res,next)=>{
 try{
  const r=(await db.query('SELECT * FROM training_assessments WHERE course_id=$1 ORDER BY id LIMIT 1',[req.params.id])).rows[0];
  if(!r)return res.status(404).json({error:'Assessment not available'});
  res.json({id:r.id,courseId:r.course_id,passingPercentage:r.passing_percentage,
   questions:r.questions.map((q,i)=>({index:i,question:q.question,options:q.options}))});
 }catch(e){next(e);}
});
router.post('/assessments/:id/attempt',async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT * FROM training_assessments WHERE id=$1',[req.params.id])).rows[0];
  if(!a)return res.status(404).json({error:'Assessment not found'});
  const assignment=(await db.query('SELECT id FROM training_assignments WHERE course_id=$1 AND employee_id=$2 ORDER BY created_at DESC LIMIT 1',[a.course_id,req.user.id])).rows[0];
  if(!assignment)return res.status(403).json({error:'Course not assigned'});
  const answers=req.body.answers;
  if(!Array.isArray(answers)||answers.length!==a.questions.length||!answers.every(x=>Number.isInteger(x)))return res.status(400).json({error:'Submit one answer index per question'});
  const score=Math.round(100*a.questions.filter((q,i)=>answers[i]===q.answerIndex).length/a.questions.length);
  const passed=score>=a.passing_percentage,id=uuid();
  await db.query('INSERT INTO training_attempts(id,assessment_id,employee_id,assignment_id,submitted_answers,score,passed) VALUES($1,$2,$3,$4,$5,$6,$7)',[id,a.id,req.user.id,assignment.id,JSON.stringify(answers),score,passed]);
  await audit(req.user.id,'training.assessment.attempt','training_assignment',assignment.id,{passed,score});
  res.json({score,passed,passingPercentage:a.passing_percentage});
 }catch(e){next(e);}
});
router.get('/analytics',requireRole('admin'),async(req,res,next)=>{
 try{
  const r=await db.query("SELECT count(*)::int AS total,count(*) FILTER(WHERE status='completed')::int AS completed,count(*) FILTER(WHERE due_date<current_date AND status<>'completed')::int AS overdue,count(*) FILTER(WHERE status='submitted')::int AS pending_verification FROM training_assignments");
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.get('/demo-templates',requireRole('admin'),(req,res)=>{
 res.json([
  {title:'Manufacturing: Workplace Safety & Reporting',category:'Manufacturing',modality:'classroom',durationMinutes:60,description:'Starter template: safety hazards, incident reporting and supervisor escalation. Requires company-specific review.'},
  {title:'Manufacturing: Quality & SOP Fundamentals',category:'Manufacturing',modality:'blended',durationMinutes:90,description:'Starter template for inspection, documented procedures and quality improvement.'},
  {title:'Marketing: Campaign Measurement',category:'Marketing',modality:'self-paced',durationMinutes:60,description:'Starter template covering campaign goals, attribution and reporting.'},
  {title:'Marketing: Client Communication',category:'Marketing',modality:'virtual',durationMinutes:45,description:'Starter template covering briefs, feedback, approval and professional communication.'},
  {title:'Management: Coaching & One-to-Ones',category:'Leadership',modality:'blended',durationMinutes:45,description:'Starter template for feedback, expectations and measurable follow-ups.'}
 ]);
});
router.post('/courses/:id/prerequisites',requireRole('admin'),async(req,res,next)=>{
 try{
  const required=clean(req.body.requiredCourseId,80);
  if(!required||required===req.params.id)return res.status(400).json({error:'Select a different prerequisite course'});
  const exists=(await db.query('SELECT id FROM training_courses WHERE id=ANY($1::text[])',[[req.params.id,required]])).rowCount;
  if(exists!==2)return res.status(404).json({error:'Course or prerequisite not found'});
  const r=await db.query('INSERT INTO training_course_prerequisites(course_id,requires_course_id) VALUES($1,$2) ON CONFLICT DO NOTHING RETURNING *',[req.params.id,required]);
  res.status(r.rowCount?201:409).json(r.rows[0]||{error:'Prerequisite already registered'});
 }catch(e){next(e);}
});
router.get('/assignments/:id/learning-events',async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT employee_id FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!a)return res.status(404).json({error:'Assignment not found'});
  if(!await canAccessEmployee(req.user,a.employee_id))return res.status(403).json({error:'Not authorized'});
  const r=await db.query('SELECT module_id,event_type,occurred_at FROM training_progress_events WHERE assignment_id=$1 ORDER BY occurred_at DESC',[req.params.id]);
  res.json({events:r.rows,note:'Learner interactions are self-reported; playback is not proof of competence'});
 }catch(e){next(e);}
});
router.post('/assignments/:id/modules/:moduleId/event',async(req,res,next)=>{
 try{
  const a=(await db.query('SELECT * FROM training_assignments WHERE id=$1',[req.params.id])).rows[0];
  if(!a)return res.status(404).json({error:'Assignment not found'});
  if(a.employee_id!==req.user.id)return res.status(403).json({error:'Only the assigned learner can report lesson progress'});
  const exists=(await db.query('SELECT 1 FROM training_modules WHERE id=$1 AND course_id=$2',[req.params.moduleId,a.course_id])).rowCount;
  if(!exists)return res.status(422).json({error:'Lesson does not belong to assigned course'});
  if(!['opened','self_reported_complete'].includes(req.body.eventType))
   return res.status(400).json({error:'Invalid lesson event'});
  const id=uuid();
  await db.query('INSERT INTO training_progress_events(id,assignment_id,module_id,reported_by,event_type) VALUES($1,$2,$3,$4,$5) ON CONFLICT(assignment_id,module_id,event_type) DO NOTHING',
   [id,a.id,req.params.moduleId,req.user.id,req.body.eventType]);
  res.json({ok:true,selfReported:true,verified:false});
 }catch(e){next(e);}
});
router.get('/certifications',async(req,res,next)=>{
 try{
  const employeeId=clean(req.query.employeeId)||req.user.id;
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const r=await db.query('SELECT e.id,e.course_id,e.issued_at,e.expires_at,c.title AS course_title FROM employee_certifications e JOIN training_courses c ON c.id=e.course_id WHERE e.employee_id=$1 ORDER BY e.issued_at DESC LIMIT 300',[employeeId]);
  res.json(r.rows);
 }catch(e){next(e);}
});

module.exports=router;
