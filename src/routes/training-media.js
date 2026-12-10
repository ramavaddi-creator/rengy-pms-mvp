// Private object storage: client uploads directly to R2; backend never makes training media public.
// Requires R2 credentials, origin CORS and an external malware scanning control.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const {presign,config}=require('../services/r2-signing');
const router=express.Router();router.use(requireAuth);
const MIMES={
 'video/mp4':'video','video/webm':'video',
 'audio/mpeg':'audio','audio/mp4':'audio','audio/ogg':'audio','audio/wav':'audio',
 'image/jpeg':'image','image/png':'image','image/webp':'image',
 'application/pdf':'document','text/plain':'document'
};
function enabled(){return process.env.MEDIA_UPLOAD_ENABLED==='true';}
function safeName(v){return String(v||'file').replace(/[^a-zA-Z0-9._ -]/g,'').slice(0,140)||'file';}
router.get('/status',requireRole('admin'),(req,res)=>{
 try{config();res.json({enabled:enabled(),storageConfigured:true,requiresMalwareScan:true});}
 catch(e){res.json({enabled:false,storageConfigured:false,requiresMalwareScan:true});}
});
router.post('/initiate',requireRole('admin'),async(req,res,next)=>{
 try{
  if(!enabled())return res.status(503).json({error:'Secure media upload is disabled until private R2 and scanning are configured'});
  config();
  const type=String(req.body.contentType||''),kind=MIMES[type],bytes=Number(req.body.sizeBytes),courseId=String(req.body.courseId||'');
  const max=kind==='video'?250*1024*1024:kind==='audio'?70*1024*1024:20*1024*1024;
  if(!kind||!Number.isSafeInteger(bytes)||bytes<1||bytes>max)return res.status(400).json({error:'Unsupported media type or declared size exceeds limit'});
  const course=(await db.query('SELECT id FROM training_courses WHERE id=$1 AND status=$2',[courseId,'draft'])).rows[0];
  if(!course)return res.status(422).json({error:'Upload to an existing draft course, then publish after approving its media'});
  const id=crypto.randomUUID(),filename=safeName(req.body.fileName),
   key='pms/learning/'+courseId.replace(/[^a-zA-Z0-9-]/g,'')+'/'+id;
  const r=await db.query([
   'INSERT INTO training_media_files(id,course_id,storage_key,file_name,media_type,content_type,size_bytes,uploaded_by)',
   'VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status'
  ].join(' '),[id,courseId,key,filename,kind,type,bytes,req.user.id]);
  res.status(201).json({id,status:r.rows[0].status,uploadUrl:presign({method:'PUT',key,expires:600}),
    uploadMethod:'PUT',contentType:type,expiresSeconds:600,
    next:'After direct upload, run Complete upload, malware scan, and administrator approval. Never share this bearer upload URL.'});
 }catch(e){next(e);}
});
router.post('/:id/complete',requireRole('admin'),async(req,res,next)=>{
 try{
  if(!enabled())return res.status(503).json({error:'Secure media uploads disabled'});
  const item=(await db.query('SELECT * FROM training_media_files WHERE id=$1',[req.params.id])).rows[0];
  if(!item)return res.status(404).json({error:'Media not found'});
  if(item.uploaded_by!==req.user.id&& !isAdmin(req.user))return res.status(403).json({error:'Not authorized'});
  if(item.status!=='pending_upload')return res.status(409).json({error:'Media already submitted'});
  const url=presign({method:'HEAD',key:item.storage_key,expires:120});
  const response=await fetch(url,{method:'HEAD',signal:AbortSignal.timeout(10000)});
  if(!response.ok)return res.status(409).json({error:'Object upload is not yet available in private storage'});
  const actual=Number(response.headers.get('content-length')),type=response.headers.get('content-type');
  if(!Number.isSafeInteger(actual)||actual!==Number(item.size_bytes)||type!==item.content_type)
   return res.status(422).json({error:'Object size or MIME differs from approved upload metadata'});
  await db.query("UPDATE training_media_files SET status='pending_review' WHERE id=$1",[item.id]);
  res.json({id:item.id,status:'pending_review',scanStatus:'pending',note:'Malware scan and administrator approval required before learner playback'});
 }catch(e){next(e);}
});
router.get('/course/:courseId',requireRole('admin'),async(req,res,next)=>{
 try{
  const r=await db.query('SELECT id,file_name,media_type,content_type,size_bytes,status,scan_status,created_at FROM training_media_files WHERE course_id=$1 ORDER BY created_at DESC',[req.params.courseId]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/:id/approve',requireRole('admin'),async(req,res,next)=>{
 try{
  const item=(await db.query('SELECT * FROM training_media_files WHERE id=$1',[req.params.id])).rows[0];
  if(!item)return res.status(404).json({error:'Media not found'});
  if(item.status!=='pending_review'||item.scan_status!=='clean')return res.status(409).json({error:'Approval requires completed clean malware scan and pending-review state'});
  const r=await db.query("UPDATE training_media_files SET status='approved',reviewed_by=$1,reviewed_at=now() WHERE id=$2 AND status='pending_review' AND scan_status='clean' RETURNING id",[req.user.id,item.id]);
  if(!r.rowCount)return res.status(409).json({error:'Media already reviewed'});
  res.json({status:'approved',id:item.id});
 }catch(e){next(e);}
});
router.get('/:id/play',async(req,res,next)=>{
 try{
  const item=(await db.query('SELECT * FROM training_media_files WHERE id=$1 AND status=$2',[req.params.id,'approved'])).rows[0];
  if(!item)return res.status(404).json({error:'Approved media not available'});
  if(!isAdmin(req.user)){
   const assigned=(await db.query([
    'SELECT e.employee_id FROM training_assignments e',
    'JOIN training_courses c ON c.id=e.course_id',
    'WHERE e.course_id=$1 AND c.status=$2 AND e.employee_id=$3 LIMIT 1'
   ].join(' '),[item.course_id,'published',req.user.id])).rowCount>0;
   if(!assigned)return res.status(403).json({error:'This private course is not assigned to you'});
  }
  res.setHeader('Cache-Control','no-store');
  res.json({url:presign({method:'GET',key:item.storage_key,expires:900}),
   expiresSeconds:900,contentType:item.content_type});
 }catch(e){next(e);}
});
module.exports=router;
