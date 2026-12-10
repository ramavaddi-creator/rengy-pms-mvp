const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, canAccessEmployee,isAdmin } = require('../middleware/auth');
const reporting=require('../services/reporting');
const events=require('../services/employee-events');
const router = express.Router();

// Public-ish directory for the login screen — trimmed fields only.
router.get('/directory', requireAuth, requireRole('admin'), async (req, res) => {
  const search = `%${(req.query.search || '').toLowerCase()}%`;
  const r = await pool.query(
    `SELECT id, code, name, dept_id AS dept, role, is_hr_admin AS "isHRAdmin"
     FROM employees
     WHERE lower(name) LIKE $1 OR lower(dept_id) LIKE $1 OR lower(code) LIKE $1
     ORDER BY name LIMIT 60`,
    [search]
  );
  res.json(r.rows);
});

router.use(requireAuth);

router.get('/org-chart',async(req,res,next)=>{
 try{
  if(isAdmin(req.user)){
   const q=await pool.query("SELECT id,code,name,manager_id,dept_id,role FROM employees WHERE status='active' ORDER BY dept_id,name LIMIT 5000");
   return res.json({nodes:q.rows,scope:'organization'});
  }
  if(req.user.role==='manager'){
   const nodes=await reporting.descendants(req.user.id);
   return res.json({nodes:[{id:req.user.id,name:req.user.name,role:req.user.role,manager_id:req.user.managerId,dept_id:req.user.dept},...nodes],scope:'reporting-team'});
  }
  res.json({nodes:[{id:req.user.id,name:req.user.name,role:req.user.role,manager_id:req.user.managerId,dept_id:req.user.dept}],scope:'self'});
 }catch(e){next(e);}
});
router.get('/reporting-tree',requireRole('manager','admin'),async(req,res,next)=>{
 try{const result=await reporting.descendants(req.user.id);res.json({managerId:req.user.id,reports:result});}
 catch(e){next(e);}
});
router.get('/me', async (req, res) => {
  const r = await pool.query(`SELECT * FROM employees WHERE id=$1`, [req.user.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(toPublic(r.rows[0]));
});

// List employees — CEO/HR admin see everyone, managers see their department, employees see only themselves.
router.get('/', async (req, res) => {
  const u = req.user;
  let rows;
  if (isAdmin(u)) {
    rows = (await pool.query(`SELECT * FROM employees ORDER BY dept_id, name`)).rows;
  } else if (u.role === 'manager') {
    const team=await reporting.descendants(u.id);
    rows=team.length?(await pool.query('SELECT * FROM employees WHERE id=ANY($1::text[]) ORDER BY dept_id,name',[team.map(x=>x.id)])).rows:[];
  } else {
    rows = (await pool.query(`SELECT * FROM employees WHERE id=$1`, [u.id])).rows;
  }
  res.json(rows.map(toPublic));
});

router.get('/form-options',requireRole('admin'),async(req,res,next)=>{
 try{
  const [fields,depts]=await Promise.all([definitions(),pool.query('SELECT id,name FROM departments ORDER BY name')]);
  res.json({customFields:fields,departments:depts.rows});
 }catch(e){next(e);}
});
router.get('/:id', async (req, res) => {
  if (!await canAccessEmployee(req.user, req.params.id)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM employees WHERE id=$1`, [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(toPublic(r.rows[0]));
});

const crypto=require('node:crypto');
const {employeeInput,fieldValues}=require('../services/employee-fields');
async function definitions(){
 const r=await pool.query('SELECT employee_fields FROM organization_settings WHERE id=1');
 return r.rows[0]?.employee_fields||[];
}

router.post('/',requireRole('admin'),async(req,res,next)=>{
 try{
  const v=employeeInput(req.body),attrs=fieldValues(req.body.attributes||{},await definitions(),true);
  if(v.managerId)await reporting.checkManager(null,v.managerId);
  const id='E-'+crypto.randomUUID();
  const r=await pool.query(
   'INSERT INTO employees(id,code,name,email,phone,dept_id,manager_id,role,designation,location,join_date,employment_type,status,attributes) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14) RETURNING *',
   [id,v.code,v.name,v.email,v.phone,v.deptId,v.managerId,v.role,v.designation,v.location,v.joinDate,v.employmentType,v.status,JSON.stringify(attrs)]);
  if(v.status==='active')await events.emit(pool,id,'onboarding','employee:'+id,v.joinDate||null);
  await pool.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'employee.create','employee',id,JSON.stringify({code:v.code})]);
  res.status(201).json(toPublic(r.rows[0]));
 }catch(e){if(e.code==='23505')return res.status(409).json({error:'Employee code or email already exists'});
 if(e.code==='23503')return res.status(400).json({error:'Unknown department or reporting manager'});
 if(/Employee|employee|field|Custom|Required|Select|Unsupported|Provide|Invalid|Unknown|Circular|Manager|report/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.patch('/:id',requireRole('admin'),async(req,res,next)=>{
 try{
  const current=(await pool.query('SELECT * FROM employees WHERE id=$1',[req.params.id])).rows[0];
  if(!current)return res.status(404).json({error:'Employee not found'});
  const merged={
   name:req.body.name??current.name,code:req.body.code??current.code,email:req.body.email??current.email,
   phone:req.body.phone??current.phone,deptId:req.body.deptId??current.dept_id,
   managerId:req.body.managerId===undefined?current.manager_id:req.body.managerId,
   role:req.body.role??current.role,designation:req.body.designation??current.designation,
   location:req.body.location??current.location,joinDate:req.body.joinDate??(current.join_date instanceof Date?current.join_date.toISOString().slice(0,10):current.join_date),
   employmentType:req.body.employmentType??current.employment_type,status:req.body.status??current.status
  };
  // Disallow role elevation through an employee-profile edit.
  if(!['employee','manager'].includes(current.role)||current.is_hr_admin)return res.status(403).json({error:'Privileged account changes require a separate identity workflow'});
  if(merged.managerId===current.id)return res.status(400).json({error:'Employee cannot report to themselves'});
  const v=employeeInput(merged);
  await reporting.checkManager(current.id,v.managerId);
  const attrs={...current.attributes,...fieldValues(req.body.attributes,await definitions())};
  const r=await pool.query(
   'UPDATE employees SET code=$1,name=$2,email=$3,phone=$4,dept_id=$5,manager_id=$6,role=$7,designation=$8,location=$9,join_date=$10,employment_type=$11,status=$12,attributes=$13 WHERE id=$14 RETURNING *',
   [v.code,v.name,v.email,v.phone,v.deptId,v.managerId,v.role,v.designation,v.location,v.joinDate,v.employmentType,v.status,JSON.stringify(attrs),current.id]);
  if(v.status==='active'&&v.deptId!==current.dept_id)
   await events.emit(pool,current.id,'department_transfer','transfer:'+crypto.randomUUID());
  if(v.status==='active'&&v.role==='manager'&&current.role!=='manager')
   await events.emit(pool,current.id,'promotion','promotion:'+crypto.randomUUID());
  await pool.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'employee.update','employee',current.id,JSON.stringify({changedFields:Object.keys(req.body)})]);
  res.json(toPublic(r.rows[0]));
 }catch(e){if(e.code==='23505')return res.status(409).json({error:'Employee code or email already exists'});
 if(e.code==='23503')return res.status(400).json({error:'Invalid department or manager'});
 if(/Employee|employee|field|Custom|Required|Select|Unsupported|Provide|Invalid|Unknown|Circular|Manager|report/i.test(e.message))return res.status(400).json({error:e.message});next(e);}
});

function toPublic(e) {
  return {
    id: e.id, code: e.code, name: e.name, email: e.email, phone: e.phone,
    dept: e.dept_id, managerId: e.manager_id, role: e.role, isHRAdmin: e.is_hr_admin,
    designation: e.designation, location: e.location, joinDate: e.join_date,
    employmentType: e.employment_type, status: e.status, attributes: e.attributes||{}
  };
}

module.exports = router;
