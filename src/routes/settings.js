const express=require('express'),db=require('../db/pool');
const {requireAuth,requireRole}=require('../middleware/auth');
const {DEFAULT,validate,dbToApi}=require('../services/organization-config');
const router=express.Router();router.use(requireAuth);
router.get('/company',async(req,res,next)=>{
 try{
  const r=await db.query('SELECT company_name,industry,timezone FROM organization_settings WHERE id=1');
  const x=r.rows[0]||{};
  res.json({companyName:x.company_name||'Your organization',industry:x.industry||'',timezone:x.timezone||'Asia/Kolkata'});
 }catch(e){next(e);}
});
router.use(requireRole('admin'));
router.get('/',async(req,res,next)=>{
 try{const r=await db.query('SELECT * FROM organization_settings WHERE id=1');res.json(dbToApi(r.rows[0]));}catch(e){next(e);}
});
router.put('/',async(req,res,next)=>{
 try{
  const c=validate(req.body),sql=[
   'UPDATE organization_settings SET company_name=$1,website=$2,industry=$3,',
   'contact_email=$4,contact_phone=$5,address=$6,timezone=$7,fiscal_start_month=$8,',
   'employee_fields=$9,performance=$10,training=$11,updated_by=$12,updated_at=now()',
   'WHERE id=1 RETURNING *'
  ].join(' ');
  const r=await db.query(sql,
   [c.companyName,c.website,c.industry,c.contactEmail,c.contactPhone,c.address,c.timezone,c.fiscalStartMonth,
    JSON.stringify(c.employeeFields),JSON.stringify(c.performance),JSON.stringify(c.training),req.user.id]);
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'organization.settings.update','organization_settings','1',
   JSON.stringify({changedFields:Object.keys(c),autoAssignEnabled:c.training.autoAssignEnabled})]);
  res.json(dbToApi(r.rows[0]));
 }catch(e){if(/Invalid|Enter|Website|Fiscal|field|Training due|Review notice|at most|Duplicate|Select field/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.get('/template',async(req,res)=>res.json({...DEFAULT,help:'Edit values and import JSON through Company Settings. Do not include credentials.'}));
module.exports=router;
