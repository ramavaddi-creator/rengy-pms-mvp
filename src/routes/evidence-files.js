// Secure appraisal attachments: signed private storage, external scan, scoped access and review.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {requireAuth,canAccessEmployee}=require('../middleware/auth');
const {config,presign}=require('../services/r2-signing');
const router=express.Router();router.use(requireAuth);
const ALLOWED=new Set(['application/pdf','message/rfc822','text/plain','image/jpeg','image/png','image/webp']);
const enabled=()=>process.env.EVIDENCE_UPLOAD_ENABLED==='true';
router.get('/status',async(req,res)=>{
 try{config();res.json({enabled:enabled(),privateStorageReady:true,scanningRequired:true});}
 catch(e){res.json({enabled:false,privateStorageReady:false,scanningRequired:true});}
});
router.post('/initiate',async(req,res,next)=>{
 try{
  if(!enabled())return res.status(503).json({error:'Private appraisal evidence upload is disabled until storage and scanning are configured'});
  const evidenceId=String(req.body.evidenceId||''),item=(await db.query('SELECT * FROM evidence_items WHERE id=$1',[evidenceId])).rows[0];
  if(!item||item.status!=='proposed'||item.submitted_by!==req.user.id)
   return res.status(403).json({error:'Only the evidence submitter can attach a file to pending evidence'});
  const contentType=String(req.body.contentType||''),size=Number(req.body.sizeBytes);
  if(!ALLOWED.has(contentType)||!Number.isSafeInteger(size)||size<1||size>20*1024*1024)
   return res.status(400).json({error:'PDF, email, text or image file under 20 MB required'});
  const id=crypto.randomUUID(),name=String(req.body.fileName||'evidence').replace(/[^a-zA-Z0-9._ -]/g,'').slice(0,140)||'evidence',
   key='pms/private-evidence/'+id;
  const row=await db.query([
   'INSERT INTO appraisal_evidence_files(id,evidence_id,employee_id,storage_key,file_name,content_type,declared_bytes,uploaded_by)',
   'VALUES($1,$2,$3,$4,$5,$6,$7,$8) RETURNING id,status'
  ].join(' '),[id,item.id,item.employee_id,key,name,contentType,size,req.user.id]);
  res.status(201).json({id,status:row.rows[0].status,uploadUrl:presign({method:'PUT',key,expires:600}),expiresSeconds:600,
   warning:'The document remains quarantined until an independent antivirus scanner marks it clean. Uploaded email is not verified sender evidence.'});
 }catch(e){next(e);}
});
router.post('/:id/complete',async(req,res,next)=>{
 try{
  if(!enabled())return res.status(503).json({error:'Private evidence upload disabled'});
  const f=(await db.query('SELECT * FROM appraisal_evidence_files WHERE id=$1',[req.params.id])).rows[0];
  if(!f||f.uploaded_by!==req.user.id)return res.status(404).json({error:'Evidence attachment unavailable'});
  if(f.status!=='pending_upload')return res.status(409).json({error:'Upload already submitted'});
  const head=await fetch(presign({method:'HEAD',key:f.storage_key,expires:120}),{method:'HEAD',signal:AbortSignal.timeout(10000)});
  if(!head.ok)return res.status(409).json({error:'Private attachment upload has not completed'});
  const actual=Number(head.headers.get('content-length')),kind=head.headers.get('content-type');
  if(actual!==Number(f.declared_bytes)||kind!==f.content_type)return res.status(422).json({error:'Object size or MIME differs from approved upload'});
  const r=await db.query("UPDATE appraisal_evidence_files SET status='pending_scan' WHERE id=$1 AND status='pending_upload' RETURNING id",[f.id]);
  res.status(r.rowCount?200:409).json({status:'pending_scan',antivirusReviewRequired:true});
 }catch(e){next(e);}
});
router.get('/evidence/:evidenceId',async(req,res,next)=>{
 try{
  const item=(await db.query('SELECT employee_id FROM evidence_items WHERE id=$1',[req.params.evidenceId])).rows[0];
  if(!item||!await canAccessEmployee(req.user,item.employee_id))return res.status(403).json({error:'Not authorized'});
  const r=await db.query('SELECT id,file_name,content_type,declared_bytes,status,created_at FROM appraisal_evidence_files WHERE evidence_id=$1 ORDER BY created_at DESC',[req.params.evidenceId]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.get('/:id/view',async(req,res,next)=>{
 try{
  const f=(await db.query('SELECT * FROM appraisal_evidence_files WHERE id=$1',[req.params.id])).rows[0];
  if(!f||f.status!=='scanned')return res.status(404).json({error:'Scanned attachment unavailable'});
  if(!await canAccessEmployee(req.user,f.employee_id))return res.status(403).json({error:'Not authorized'});
  res.setHeader('Cache-Control','no-store');
  res.json({url:presign({method:'GET',key:f.storage_key,expires:300}),expiresSeconds:300,
   note:'Scanned for malware only; origin and factual truth must still be reviewed'});
 }catch(e){next(e);}
});
module.exports=router;
