// Separate HMAC-verified antivirus scanner adapter; no optimistic 'clean' results.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {verify}=require('./integrations');
const router=express.Router();
router.post('/:id/scan-result',async(req,res,next)=>{
 try{
  const secret=process.env.MEDIA_SCANNER_WEBHOOK_SECRET;
  if(!secret||secret.length<32)return res.status(503).json({error:'Media scanner connector not configured'});
  if(!verify(req.get('x-pms-timestamp'),req.get('x-pms-signature'),req.rawBody,secret))
   return res.status(401).json({error:'Invalid scanner signature'});
  const item=(await db.query('SELECT id,status FROM training_media_files WHERE id=$1',[req.params.id])).rows[0];
  if(!item||item.status!=='pending_review')return res.status(409).json({error:'Media unavailable for scan result'});
  const verdict=req.body.verdict;
  if(!['clean','blocked'].includes(verdict))return res.status(400).json({error:'Valid scanner verdict required'});
  await db.query("UPDATE training_media_files SET scan_status=$1,status=CASE WHEN $1='blocked' THEN 'rejected' ELSE status END WHERE id=$2",
   [verdict,item.id]);
  res.json({ok:true,scanStatus:verdict});
 }catch(e){next(e);}
});
module.exports=router;
