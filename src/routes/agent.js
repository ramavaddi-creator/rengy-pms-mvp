const express=require('express'),db=require('../db/pool'),agent=require('../services/agent-coach');
const {requireAuth,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
router.get('/consent',async(req,res,next)=>{
 try{const r=(await db.query('SELECT consented,updated_at FROM employee_ai_consents WHERE employee_id=$1',[req.user.id])).rows[0];
  res.json({consented:r?.consented===true,updatedAt:r?.updated_at||null,externalModelEnabled:process.env.AI_COACH_ENABLED==='true'});
 }catch(e){next(e);}
});
router.put('/consent',async(req,res,next)=>{
 try{
  if(typeof req.body.consented!=='boolean')return res.status(400).json({error:'Explicit consented true/false required'});
  const r=await db.query('INSERT INTO employee_ai_consents(employee_id,consented) VALUES($1,$2) ON CONFLICT(employee_id) DO UPDATE SET consented=$2,updated_at=now() RETURNING *',
   [req.user.id,req.body.consented]);
  res.json({consented:r.rows[0].consented,updatedAt:r.rows[0].updated_at});
 }catch(e){next(e);}
});
router.get('/coach/:employeeId',async(req,res,next)=>{
 try{
  const employeeId=req.params.employeeId;
  if(!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const previous=String(req.query.previous||'').slice(0,90),current=String(req.query.current||'').slice(0,90);
  if(!previous||!current||previous===current)return res.status(400).json({error:'Select two distinct review cycles'});
  const consent=(await db.query('SELECT consented FROM employee_ai_consents WHERE employee_id=$1',[employeeId])).rows[0]?.consented===true;
  const r=await agent.advise(employeeId,previous,current,consent);
  res.json({...r,requiresManagerApproval:true,modelUsed:r.source==='optional-ai-anonymous',employeeConsented:consent});
 }catch(e){next(e);}
});
module.exports=router;
