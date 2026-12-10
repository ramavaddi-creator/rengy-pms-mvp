const express=require('express'),db=require('../db/pool'),ops=require('../services/incident-engine');
const {requireAuth,requireRole}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth,requireRole('admin'));
router.get('/health',async(req,res)=>res.json(await ops.health()));
router.get('/incidents',async(req,res,next)=>{
 try{
  const status=String(req.query.status||'open');
  if(!['open','acknowledged','resolved'].includes(status))return res.status(400).json({error:'Invalid incident state'});
  const r=await db.query('SELECT id,category,severity,description,event_count,first_seen,last_seen,status,suggested_fix FROM system_incidents WHERE status=$1 ORDER BY last_seen DESC LIMIT 150',[status]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/incidents/:id/acknowledge',async(req,res,next)=>{
 try{
  const r=await db.query("UPDATE system_incidents SET status='acknowledged',approved_by=$1 WHERE id=$2 AND status='open' RETURNING id",[req.user.id,req.params.id]);
  if(!r.rowCount)return res.status(409).json({error:'Incident unavailable'});
  res.json({ok:true});
 }catch(e){next(e);}
});
router.post('/incidents/:id/recheck',async(req,res,next)=>{
 try{
  if(req.body.confirm!==true)return res.status(400).json({error:'Explicit approval required'});
  const result=await ops.safeRepair(req.params.id,req.user.id);
  res.status(result.status).json({message:result.message});
 }catch(e){next(e);}
});
module.exports=router;
