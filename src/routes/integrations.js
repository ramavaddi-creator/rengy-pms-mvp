// Signed evidence ingress for customer-approved official systems.
// Signature authenticates the connector, not the truth of an email or employee appraisal.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const router=express.Router();
function verify(timestamp,signature,raw,secret,clock=Date.now()){
 if(!/^\d{10,13}$/.test(String(timestamp||''))||!/^sha256=[a-f0-9]{64}$/i.test(String(signature||''))||!secret||secret.length<32||!Buffer.isBuffer(raw))return false;
 const time=Number(timestamp)* (String(timestamp).length===10?1000:1);
 if(Math.abs(clock-time)>300000)return false;
 const h=crypto.createHmac('sha256',secret).update(String(timestamp)+'.').update(raw).digest('hex');
 return crypto.timingSafeEqual(Buffer.from('sha256='+h),Buffer.from(signature.toLowerCase()));
}
router.post('/evidence',async(req,res,next)=>{
 try{
  const secret=process.env.PMS_EVIDENCE_WEBHOOK_SECRET;
  if(!secret)return res.status(503).json({error:'Evidence connector is not configured'});
  if(!verify(req.get('x-pms-timestamp'),req.get('x-pms-signature'),req.rawBody,secret))return res.status(401).json({error:'Invalid signed connector request'});
  const b=req.body||{},system=String(b.sourceSystem||'').trim().slice(0,70),
   event=String(b.sourceEventId||'').trim().slice(0,180),code=String(b.employeeCode||'').trim().slice(0,100),
   title=String(b.title||'').trim().slice(0,200);
  if(!/^[a-z0-9._-]{2,70}$/i.test(system)||!event||!code||title.length<4)return res.status(400).json({error:'sourceSystem, sourceEventId, employeeCode, title required'});
  const person=(await db.query("SELECT id FROM employees WHERE code=$1 AND status='active'",[code])).rows[0];
  if(!person)return res.status(422).json({error:'No active employee matches the connector identifier'});
  const v=b.metricValue===undefined||b.metricValue===null?null:Number(b.metricValue);
  if(v!==null&&(!Number.isFinite(v)||Math.abs(v)>1e12))return res.status(400).json({error:'Invalid metric'});
  const kpi=b.kpiId===undefined||b.kpiId===null?null:Number(b.kpiId);
  if(kpi!==null){
   const row=(await db.query('SELECT employee_id FROM kpis WHERE id=$1',[kpi])).rows[0];
   if(!row||row.employee_id!==person.id)return res.status(422).json({error:'KPI does not belong to employee'});
  }
  const actor=(await db.query('SELECT id FROM employees WHERE is_hr_admin=true AND status=$1 ORDER BY id LIMIT 1',['active'])).rows[0];
  if(!actor)return res.status(503).json({error:'An authorized HR custodian must be configured'});
  const fp=crypto.createHash('sha256').update(system+':'+event).digest('hex'),id=crypto.randomUUID();
  const occurred=b.occurredAt?new Date(b.occurredAt):new Date();
  if(Number.isNaN(occurred.getTime())||occurred>Date.now()+86400000)return res.status(400).json({error:'Invalid evidence timestamp'});
  const r=await db.query([
   'INSERT INTO evidence_items(id,employee_id,kpi_id,source_type,source_reference,title,description,occurred_at,metric_value,fingerprint,authenticity,submitted_by)',
   "VALUES($1,$2,$3,'integration',$4,$5,$6,$7,$8,$9,'integration_verified',$10)",
   'ON CONFLICT(fingerprint) DO NOTHING RETURNING id'
  ].join(' '),[id,person.id,kpi,system+':'+event,title,String(b.description||'').slice(0,4000),occurred.toISOString(),v,fp,actor.id]);
  res.status(r.rowCount?202:200).json({accepted:true,newItem:!!r.rowCount,
   requiresHumanApproval:true,authenticityNote:'Integration signature verified; email sender/content is not independently authenticated'});
 }catch(e){next(e);}
});
module.exports={router,verify};
