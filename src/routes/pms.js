const express = require('express');
const crypto = require('crypto');
const pool = require('../db/pool');
const { requireAuth, requireRole, isAdmin, canAccessEmployee } = require('../middleware/auth');
const router = express.Router();

async function activeCycle() { const r = await pool.query("SELECT name FROM cycles WHERE status='open' ORDER BY start_date DESC LIMIT 1"); return r.rows[0] && r.rows[0].name; }
router.use(requireAuth);

/* ---------------- departments ---------------- */
router.get('/departments', async (req, res) => {
  const r = await pool.query(`SELECT * FROM departments WHERE id<>'EXEC' ORDER BY name`);
  res.json(r.rows);
});

/* ---------------- OKRs ---------------- */
router.get('/okrs', async (req, res) => {
  const org = (await pool.query(`SELECT * FROM org_okrs ORDER BY id`)).rows;
  const dept = (await pool.query(`SELECT * FROM dept_okrs ORDER BY id`)).rows;
  res.json({ org, dept });
});
router.post('/okrs/org', requireRole('admin'), async (req, res) => {
  const { title, weight } = req.body;
  const cycle = await activeCycle();
  if (!cycle) return res.status(409).json({ error: 'Open a performance cycle before creating OKRs' });
  const id = 'O' + Date.now();
  await pool.query(`INSERT INTO org_okrs (id, title, weight, cycle) VALUES ($1,$2,$3,$4)`, [id, title, weight, cycle]);
  res.json({ id, title, weight });
});
router.post('/okrs/dept', requireRole('manager', 'admin'), async (req, res) => {
  const { orgOkrId, title, weight } = req.body;
  const deptId = req.user.dept;
  const cycle = await activeCycle();
  if (!cycle) return res.status(409).json({ error: 'No open performance cycle' });
  const id = 'D-' + deptId + '-' + Date.now();
  await pool.query(`INSERT INTO dept_okrs (id, dept_id, org_okr_id, title, weight, cycle) VALUES ($1,$2,$3,$4,$5,$6)`,
    [id, deptId, orgOkrId, title, weight, cycle]);
  res.json({ id, deptId, title, weight });
});

/* ---------------- KPIs ---------------- */
router.get('/kpis', async (req, res) => {
  const { employeeId } = req.query;
  const u = req.user;
  let targetId = employeeId || u.id;
  // employees may only read their own KPIs unless they are manager/admin
  if (!await canAccessEmployee(u, targetId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM kpis WHERE employee_id=$1 ORDER BY id`, [targetId]);
  res.json(r.rows);
});
router.patch('/kpis/:id', async (req, res) => {
  const { actual } = req.body;
  if (actual === null || actual === '' || !Number.isFinite(Number(actual))) return res.status(400).json({ error: 'Numeric KPI actual required' });
  const kpiRes = await pool.query(`SELECT * FROM kpis WHERE id=$1`, [req.params.id]);
  const kpi = kpiRes.rows[0];
  if (!kpi) return res.status(404).json({ error: 'Not found' });
  const u = req.user;
  const isOwner = kpi.employee_id === u.id;
  const isManagerOfDept = u.role === 'manager' && await canAccessEmployee(u, kpi.employee_id);
  const admin=isAdmin(u);
  if (!isManagerOfDept && !admin) return res.status(403).json({ error: 'KPI actuals require manager validation' });
  const client=await pool.connect();
  try{
    await client.query('BEGIN');
    await client.query('UPDATE kpis SET actual=$1 WHERE id=$2',[Number(actual),req.params.id]);
    await client.query('INSERT INTO kpi_observations(kpi_id,employee_id,observed_actual,recorded_by,note) VALUES($1,$2,$3,$4,$5)',
      [kpi.id,kpi.employee_id,Number(actual),req.user.id,String(req.body.note||'').slice(0,1000)]);
    await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
      [req.user.id,'kpi.actual.updated','kpi',String(kpi.id),JSON.stringify({newActual:Number(actual),oldActual:kpi.actual})]);
    await client.query('COMMIT');
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
  res.json({ok:true});
});

// Employees can submit evidence; only an authorized manager/administrator can commit actuals.
router.post('/kpis/:id/submissions',async(req,res)=>{
  const k=(await pool.query('SELECT * FROM kpis WHERE id=$1',[req.params.id])).rows[0];
  if(!k)return res.status(404).json({error:'KPI not found'});
  if(k.employee_id!==req.user.id)return res.status(403).json({error:'Only KPI owner can submit'});
  const actual=Number(req.body.actual),note=String(req.body.evidenceNote||'').trim();
  if(!Number.isFinite(actual)||actual<0||actual>1e9||note.length<5)return res.status(400).json({error:'Valid actual and evidence note (5+ characters) required'});
  const id=crypto.randomUUID();
  await pool.query('INSERT INTO kpi_submissions(id,kpi_id,employee_id,proposed_actual,evidence_note) VALUES($1,$2,$3,$4,$5)',
   [id,k.id,req.user.id,actual,note.slice(0,3000)]);
  await pool.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [req.user.id,'kpi.proposed','kpi_submission',id,JSON.stringify({kpiId:k.id})]);
  res.status(201).json({id,status:'proposed'});
});
router.get('/kpis/submissions',requireRole('manager','admin'),async(req,res)=>{
  const employeeId=String(req.query.employeeId||'');
  if(employeeId&&!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not authorized'});
  const isPrivileged=isAdmin(req.user);
  const q=isPrivileged?'SELECT s.*,k.title FROM kpi_submissions s JOIN kpis k ON k.id=s.kpi_id WHERE s.status=$1 ORDER BY s.created_at DESC LIMIT 300':
    [
     'SELECT s.*,k.title FROM kpi_submissions s JOIN kpis k ON k.id=s.kpi_id JOIN employees e ON e.id=s.employee_id',
     'WHERE s.status=$1 AND EXISTS(WITH RECURSIVE chain AS(',
     'SELECT id,manager_id,ARRAY[id]::text[] seen,0 depth FROM employees WHERE id=e.id',
     'UNION ALL SELECT x.id,x.manager_id,c.seen||x.id,c.depth+1 FROM employees x JOIN chain c ON x.id=c.manager_id',
     'WHERE c.depth<24 AND NOT x.id=ANY(c.seen)) SELECT 1 FROM chain WHERE manager_id=$2)',
     'ORDER BY s.created_at DESC LIMIT 300'
    ].join(' ');
  const r=await pool.query(q,isPrivileged?['proposed']:['proposed',req.user.id]);
  res.json(employeeId?r.rows.filter(x=>x.employee_id===employeeId):r.rows);
});
router.post('/kpis/submissions/:id/review',requireRole('manager','admin'),async(req,res)=>{
  const decision=req.body.decision;
  if(!['approved','rejected'].includes(decision))return res.status(400).json({error:'Invalid decision'});
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const row=(await client.query('SELECT s.*,k.actual AS old_actual FROM kpi_submissions s JOIN kpis k ON k.id=s.kpi_id WHERE s.id=$1 FOR UPDATE',[req.params.id])).rows[0];
   if(!row||row.status!=='proposed'){await client.query('ROLLBACK');return res.status(409).json({error:'Submission unavailable'});}
   if(!await canAccessEmployee(req.user,row.employee_id)||row.employee_id===req.user.id){await client.query('ROLLBACK');return res.status(403).json({error:'Not authorized'});}
   if(decision==='approved'){
    await client.query('UPDATE kpis SET actual=$1 WHERE id=$2',[row.proposed_actual,row.kpi_id]);
    await client.query('INSERT INTO kpi_observations(kpi_id,employee_id,observed_actual,recorded_by,note,source) VALUES($1,$2,$3,$4,$5,$6)',
     [row.kpi_id,row.employee_id,row.proposed_actual,req.user.id,row.evidence_note,'approved-submission']);
   }
   await client.query('UPDATE kpi_submissions SET status=$1,reviewed_by=$2,reviewed_at=now() WHERE id=$3',[decision,req.user.id,row.id]);
   await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [req.user.id,'kpi.submission.review','kpi_submission',row.id,JSON.stringify({decision,kpiId:row.kpi_id})]);
   await client.query('COMMIT');res.json({status:decision,updatedKpi:decision==='approved'});
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
});
router.get('/kpis/:id/history',async(req,res)=>{
  const k=(await pool.query('SELECT employee_id FROM kpis WHERE id=$1',[req.params.id])).rows[0];
  if(!k)return res.status(404).json({error:'KPI not found'});
  if(!await canAccessEmployee(req.user,k.employee_id))return res.status(403).json({error:'Not authorized'});
  const r=await pool.query('SELECT observed_actual,recorded_at,source,note FROM kpi_observations WHERE kpi_id=$1 ORDER BY recorded_at DESC LIMIT 100',[req.params.id]);
  res.json(r.rows);
});

/* ---------------- Ratings ---------------- */
router.get('/ratings', async (req, res) => {
  const { employeeId, cycle } = req.query;
  const targetId = employeeId || req.user.id;
  if (!await canAccessEmployee(req.user, targetId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM ratings WHERE employee_id=$1 AND ($2::text IS NULL OR cycle=$2)`, [targetId, cycle || null]);
  res.json(r.rows);
});
router.post('/ratings/self', async (req, res) => {
  const { cycle, selfScore, selfNotes } = req.body;
  if (!cycle || !Number.isFinite(Number(selfScore)) || Number(selfScore) < 1 || Number(selfScore) > 5) return res.status(400).json({ error: 'Valid cycle and self-score (1..5) required' });
  if(!await activeCycle() || await activeCycle()!==cycle)return res.status(409).json({error:'Self-reviews require the active open cycle'});
  const prior=(await pool.query('SELECT status FROM ratings WHERE employee_id=$1 AND cycle=$2',[req.user.id,cycle])).rows[0];
  if(prior&&prior.status==='completed')return res.status(409).json({error:'Completed reviews are locked'});
  const rows = (await pool.query('SELECT target,actual,weight,lower_better FROM kpis WHERE employee_id=$1 AND cycle=$2', [req.user.id, cycle])).rows;
  const totalWeight=rows.reduce((sum,k)=>sum+Math.max(0,Number(k.weight)||0),0);
  const kpiAchievement=totalWeight>0?Math.round(100*rows.reduce((sum,k)=>{
   const target=Number(k.target),actual=Number(k.actual);
   if(target<=0||!Number.isFinite(actual))return sum;
   return sum+(Number(k.weight)||0)*Math.min(1.5,k.lower_better?target/Math.max(.01,actual):actual/target);
  },0)/totalWeight):null;
  await pool.query(
    `INSERT INTO ratings (employee_id, cycle, kpi_achievement, self_score, self_notes, status, submitted_self_at)
     VALUES ($1,$2,$3,$4,$5,'awaiting-manager', now())
     ON CONFLICT (employee_id, cycle) DO UPDATE SET self_score=$4, self_notes=$5, kpi_achievement=$3, status='awaiting-manager', submitted_self_at=now()`,
    [req.user.id, cycle, kpiAchievement, selfScore, selfNotes]
  );
  res.json({ ok: true });
});
router.post('/ratings/manager/:employeeId', requireRole('manager', 'admin'), async (req, res) => {
  const { cycle, managerScore, managerNotes } = req.body;
  if (!await canAccessEmployee(req.user, req.params.employeeId) || req.params.employeeId === req.user.id) return res.status(403).json({ error: 'Not a direct report' });
  if (!Number.isFinite(Number(managerScore)) || Number(managerScore)<1 || Number(managerScore)>5) return res.status(400).json({ error: 'Manager score must be 1..5' });
  if(!cycle||await activeCycle()!==cycle)return res.status(409).json({error:'Manager review requires the active open cycle'});
  // Save the signed rating and its data-derived MoM draft in the same transaction.
  // An unheld meeting is never recorded as having occurred.
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   const existing=(await client.query('SELECT * FROM ratings WHERE employee_id=$1 AND cycle=$2 FOR UPDATE',[req.params.employeeId,cycle])).rows[0];
   if(!existing){await client.query('ROLLBACK');return res.status(404).json({error:'No self-assessment on file yet'});}
   if(existing.status!=='awaiting-manager'){await client.query('ROLLBACK');return res.status(409).json({error:'Review is already completed or not awaiting manager'});}
   const final=Math.round((Number(existing.self_score)*.4+Number(managerScore)*.6)*10)/10;
   const result=await client.query(
    "UPDATE ratings SET manager_score=$1,manager_notes=$2,final_score=$3,status='completed',submitted_manager_at=now() WHERE id=$4 RETURNING id",
    [managerScore,String(managerNotes||'').slice(0,8000),final,existing.id]);
   const mom=await require('../services/review-mom').buildDraft(client,result.rows[0].id,req.user.id);
   await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
    [req.user.id,'performance.manager.complete','rating',String(existing.id),JSON.stringify({cycle,employeeId:req.params.employeeId,momId:mom.id})]);
   await client.query('COMMIT');
   res.json({ok:true,finalScore:final,mom:{id:mom.id,status:mom.status,autoGenerated:mom.autoGenerated},
    note:'An editable evidence-grounded MoM draft was saved automatically. An actual meeting is not assumed.'});
  }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
});
router.post('/ratings/calibrate/:employeeId', requireRole('admin'), async (req, res) => {
  const { cycle, calibratedScore } = req.body;
  if(!Number.isFinite(Number(calibratedScore))||Number(calibratedScore)<1||Number(calibratedScore)>5)return res.status(400).json({error:'Calibration score must be 1–5'});
  const existing=(await pool.query('SELECT status FROM ratings WHERE employee_id=$1 AND cycle=$2',[req.params.employeeId,cycle])).rows[0];
  if(!existing||existing.status!=='completed')return res.status(409).json({error:'Only completed reviews can be calibrated'});
  await pool.query(
    `UPDATE ratings SET calibrated_score=$1, calibrated_by=$2 WHERE employee_id=$3 AND cycle=$4`,
    [calibratedScore, req.user.name, req.params.employeeId, cycle]
  );
  res.json({ ok: true });
});

/* ---------------- Recognition ---------------- */
router.get('/recognition', async (req, res) => {
  const { employeeId } = req.query;
  const target = employeeId || (isAdmin(req.user) ? null : req.user.id);
  if (target && !await canAccessEmployee(req.user, target)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(
    `SELECT id, employee_id AS "employeeId", type, title, message, issued_by AS "issuedBy", file_name AS "fileName", created_at AS "createdAt"
     FROM recognition WHERE ($1::text IS NULL OR employee_id=$1) ORDER BY created_at DESC`,
    [target]
  );
  res.json(r.rows);
});
router.post('/recognition', requireRole('manager','admin'), async (req, res) => {
  const { employeeId, type, title, message, fileName, fileData } = req.body;
  if(fileData&&String(fileData).length>250000)return res.status(413).json({error:'Legacy recognition attachment limit is 180 KB. Use a private document store.'});
  if(!['kudos','appreciation','certification','badge'].includes(type)||String(title||'').trim().length<3)return res.status(400).json({error:'Invalid recognition entry'});
  if (!await canAccessEmployee(req.user, employeeId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(
    `INSERT INTO recognition (employee_id, type, title, message, issued_by, file_name, file_data)
     VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
    [employeeId, type, title, message || '', req.user.name, fileName || null, fileData || null]
  );
  res.json({ id: r.rows[0].id });
});

/* ---------------- Check-ins ---------------- */
router.get('/checkins', async (req, res) => {
  const employeeId = req.query.employeeId || req.user.id;
  if (!await canAccessEmployee(req.user, employeeId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM checkins WHERE employee_id=$1 ORDER BY created_at DESC`, [employeeId]);
  res.json(r.rows);
});
router.post('/checkins', async (req, res) => {
  const { month, text, kpiId } = req.body;
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(String(month||'')))return res.status(400).json({error:'Use YYYY-MM month'});
  if(kpiId){
   const owns=(await pool.query('SELECT 1 FROM kpis WHERE id=$1 AND employee_id=$2',[kpiId,req.user.id])).rowCount;
   if(!owns)return res.status(403).json({error:'KPI does not belong to employee'});
  }
  await pool.query(`INSERT INTO checkins (employee_id, kpi_id, month, text) VALUES ($1,$2,$3,$4)`, [req.user.id, kpiId || null, month, text]);
  res.json({ ok: true });
});

/* ---------------- Growth plans ---------------- */
router.get('/growth-plans/:employeeId', async (req, res) => {
  if (!await canAccessEmployee(req.user, req.params.employeeId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query('SELECT * FROM growth_plans WHERE employee_id=$1',[req.params.employeeId]);
  const data=r.rows[0]||{employee_id:req.params.employeeId,goals:'',skills:'',mentor_notes:''};
  if(req.user.id===req.params.employeeId&&!isAdmin(req.user))delete data.mentor_notes;
  res.json(data);
});
router.put('/growth-plans/:employeeId', async (req, res) => {
  if (req.params.employeeId !== req.user.id && !isAdmin(req.user)) return res.status(403).json({ error: 'Not authorized' });
  const { goals, skills } = req.body;
  await pool.query(
    `INSERT INTO growth_plans (employee_id, goals, skills, updated_at) VALUES ($1,$2,$3, now())
     ON CONFLICT (employee_id) DO UPDATE SET goals=$2, skills=$3, updated_at=now()`,
    [req.params.employeeId, goals, skills]
  );
  res.json({ ok: true });
});
router.put('/growth-plans/:employeeId/mentor-notes', requireRole('manager', 'admin'), async (req, res) => {
  if (!await canAccessEmployee(req.user, req.params.employeeId)) return res.status(403).json({ error: 'Not authorized' });
  const { mentorNotes } = req.body;
  await pool.query(
    `INSERT INTO growth_plans (employee_id, mentor_notes, updated_at) VALUES ($1,$2, now())
     ON CONFLICT (employee_id) DO UPDATE SET mentor_notes=$2, updated_at=now()`,
    [req.params.employeeId, mentorNotes]
  );
  res.json({ ok: true });
});

/* ---------------- 1:1 notes ---------------- */
router.get('/one-on-ones/:employeeId', requireRole('manager', 'admin'), async (req, res) => {
  if (!await canAccessEmployee(req.user, req.params.employeeId)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM one_on_ones WHERE employee_id=$1 ORDER BY created_at DESC`, [req.params.employeeId]);
  res.json(r.rows);
});
router.post('/one-on-ones', requireRole('manager', 'admin'), async (req, res) => {
  const { employeeId, note } = req.body;
  if (!await canAccessEmployee(req.user, employeeId)) return res.status(403).json({ error: 'Not authorized' });
  await pool.query(`INSERT INTO one_on_ones (manager_id, employee_id, note) VALUES ($1,$2,$3)`, [req.user.id, employeeId, note]);
  res.json({ ok: true });
});

/* ---------------- Cycles ---------------- */
router.get('/cycles', async (req, res) => {
  const r = await pool.query(`SELECT * FROM cycles ORDER BY start_date`);
  res.json(r.rows);
});
router.post('/cycles', requireRole('admin'), async (req, res) => {
  const { name, start, end } = req.body;
  if(!name||String(name).trim().length<4||!/^\d{4}-\d{2}-\d{2}$/.test(String(start||''))||!/^\d{4}-\d{2}-\d{2}$/.test(String(end||''))||start>end)return res.status(400).json({error:'Valid cycle name and ordered ISO dates required'});
  const id = 'C' + Date.now();
  await pool.query(`INSERT INTO cycles (id, name, status, start_date, end_date) VALUES ($1,$2,'planned',$3,$4)`, [id, name, start || null, end || null]);
  res.json({ id, name });
});

router.patch('/cycles/:id/status', requireRole('admin'), async (req,res) => {
  const status = req.body.status;
  if (!['planned','open','closed'].includes(status)) return res.status(400).json({error:'Invalid cycle status'});
  const client=await pool.connect();
  try{
   await client.query('BEGIN');
   if(status==='open')await client.query("UPDATE cycles SET status='closed' WHERE status='open' AND id<>$1",[req.params.id]);
   const r=await client.query('UPDATE cycles SET status=$1 WHERE id=$2 RETURNING *',[status,req.params.id]);
   if(!r.rowCount){await client.query('ROLLBACK');return res.status(404).json({error:'Cycle not found'});}
   await client.query('COMMIT');res.json(r.rows[0]);
  }catch(err){await client.query('ROLLBACK');throw err;}finally{client.release();}
});

/* ---------------- Reports (CSV export) ---------------- */
router.get('/reports/employees.csv', requireRole('admin'), async (req, res) => {
  const rows = (await pool.query(`SELECT code, name, dept_id, designation, role, email, phone, location, to_char(join_date,'YYYY-MM-DD') AS join_date, employment_type FROM employees ORDER BY dept_id, name`)).rows;
  sendCsv(res, 'employee-directory.csv',
    ['Code', 'Name', 'Department', 'Designation', 'Role', 'Email', 'Phone', 'Location', 'Join Date', 'Employment Type'],
    rows.map(r => [r.code, r.name, r.dept_id, r.designation, r.role, r.email, r.phone, r.location, r.join_date, r.employment_type]));
});
router.get('/reports/ratings.csv', requireRole('admin'), async (req, res) => {
  const cycle = req.query.cycle || 'Q2 FY26';
  const rows = (await pool.query(
    `SELECT e.name, e.dept_id, r.cycle, r.self_score, r.manager_score, r.final_score
     FROM ratings r JOIN employees e ON e.id=r.employee_id WHERE r.cycle=$1 ORDER BY e.dept_id, e.name`, [cycle]
  )).rows;
  sendCsv(res, `ratings-${cycle.replace(/\s+/g, '-')}.csv`,
    ['Employee', 'Department', 'Cycle', 'Self Score', 'Manager Score', 'Final Score'],
    rows.map(r => [r.name, r.dept_id, r.cycle, r.self_score, r.manager_score, r.final_score]));
});
router.get('/reports/recognition.csv', requireRole('admin'), async (req, res) => {
  const rows = (await pool.query(
    `SELECT r.type, r.title, e.name, r.issued_by, r.created_at, r.message
     FROM recognition r JOIN employees e ON e.id=r.employee_id ORDER BY r.created_at DESC`
  )).rows;
  sendCsv(res, 'recognition-log.csv',
    ['Type', 'Title', 'Employee', 'Issued By', 'Date', 'Message'],
    rows.map(r => [r.type, r.title, r.name, r.issued_by, r.created_at, r.message]));
});

function sendCsv(res, filename, header, dataRows) {
  const esc=v=>{
    let value=String(v??'');
    if(/^[=+\-@\t\r]/.test(value))value="'"+value;
    return '"'+value.replace(/"/g,'""')+'"';
  };
  const csv = [header, ...dataRows].map(r => r.map(esc).join(',')).join('\n');
  res.setHeader('Content-Type', 'text/csv');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  res.send(csv);
}

module.exports = router;
