const express=require('express'),db=require('../db/pool');
const {verify}=require('./integrations');
const router=express.Router();
router.post('/:id/scan-result',async(req,res,next)=>{
 try{
  const secret=process.env.MEDIA_SCANNER_WEBHOOK_SECRET;
  if(!secret||secret.length<32)return res.status(503).json({error:'Scanning integration not configured'});
  if(!verify(req.get('x-pms-timestamp'),req.get('x-pms-signature'),req.rawBody,secret))
   return res.status(401).json({error:'Invalid scanning service signature'});
  if(!['clean','blocked'].includes(req.body.verdict))return res.status(400).json({error:'Valid scanning verdict required'});
  const status=req.body.verdict==='clean'?'scanned':'blocked';
  const r=await db.query("UPDATE appraisal_evidence_files SET status=$1,scanned_at=now() WHERE id=$2 AND status='pending_scan' RETURNING id",[status,req.params.id]);
  res.status(r.rowCount?200:409).json({status,accepted:!!r.rowCount});
 }catch(e){next(e);}
});
module.exports=router;
