// Structured, auditable OKR -> department -> team -> employee goal alignment.
const express=require('express'),crypto=require('node:crypto'),db=require('../db/pool');
const {requireAuth,requireRole,isAdmin,canAccessEmployee}=require('../middleware/auth');
const router=express.Router();router.use(requireAuth);
const LEVELS=['organization','department','team','employee'];
const txt=(v,max=250)=>String(v??'').trim().slice(0,max);
const num=(v)=>v===null||v===undefined||v===''?null:Number(v);
async function cycleOpen(name){
 return (await db.query("SELECT 1 FROM cycles WHERE name=$1 AND status='open'",[name])).rowCount>0;
}
async function authorizeGoal(user,g){
 if(isAdmin(user))return true;
 if(g.level==='organization')return true; // Only parent visibility; approval separately requires HR admin.
 if(g.employee_id)return canAccessEmployee(user,g.employee_id);
 if(g.department_id)return user.dept===g.department_id;
 return false;
}
router.get('/',async(req,res,next)=>{
 try{
  const cycle=txt(req.query.cycle,80),employeeId=txt(req.query.employeeId,100),manager=req.user.role==='manager';
  if(employeeId&&!await canAccessEmployee(req.user,employeeId))return res.status(403).json({error:'Not in your reporting hierarchy'});
  const sql=[
   'SELECT g.* FROM performance_goals g',
   'WHERE ($1::text IS NULL OR g.cycle=$1)',
   'AND ($2::text IS NULL OR g.employee_id=$2)',
   'AND ($3::boolean=true OR g.level=\'organization\' OR g.employee_id=$4',
   ' OR (g.level=\'department\' AND g.department_id=$5)',
   ' OR (g.employee_id IS NOT NULL AND EXISTS(',
   ' WITH RECURSIVE chain AS (SELECT id,manager_id,ARRAY[id]::text[] seen,0 depth FROM employees WHERE id=g.employee_id',
   ' UNION ALL SELECT e.id,e.manager_id,c.seen||e.id,c.depth+1 FROM employees e JOIN chain c ON e.id=c.manager_id',
   ' WHERE c.depth<24 AND NOT e.id=ANY(c.seen))',
   ' SELECT 1 FROM chain WHERE manager_id=$4)))',
   'ORDER BY g.created_at DESC LIMIT 400'
  ].join(' ');
  const r=await db.query(sql,[cycle||null,employeeId||null,isAdmin(req.user),req.user.id,req.user.dept]);
  res.json(r.rows);
 }catch(e){next(e);}
});
router.post('/',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const b=req.body||{},title=txt(b.title,200),cycle=txt(b.cycle,80),level=txt(b.level,20),parentId=txt(b.parentId,80)||null;
  const owner=txt(b.employeeId,100)||null,department=txt(b.departmentId,100)||null;
  const weight=num(b.weight??1),target=num(b.target),unit=txt(b.unit,40)||'count';
  if(title.length<4||!LEVELS.includes(level)||!cycle||!Number.isFinite(weight)||weight<=0||weight>100)
   return res.status(400).json({error:'Valid title, level, cycle, and weight (0..100) required'});
  if(target!==null&&(!Number.isFinite(target)||target<=0))return res.status(400).json({error:'Target must be positive'});
  if(!await cycleOpen(cycle))return res.status(409).json({error:'Goals can be assigned only in an open cycle'});
  if(['organization','department'].includes(level)&&!isAdmin(req.user))return res.status(403).json({error:'Administrator required for company and department goals'});
  if(level==='employee'&&!owner)return res.status(400).json({error:'Individual goals need an employee'});
  if(['department','team'].includes(level)&&!department)return res.status(400).json({error:'Department and team goals require a department'});
  if(!isAdmin(req.user)&&department&&department!==req.user.dept)
   return res.status(403).json({error:'Managers can only manage goals for their own department'});
  if(level==='organization'&&(owner||department))return res.status(400).json({error:'Organization goals cannot be assigned to an individual department'});
  if(level==='employee'&&department){
   const emp=(await db.query('SELECT dept_id FROM employees WHERE id=$1',[owner])).rows[0];
   if(!emp||emp.dept_id!==department)return res.status(422).json({error:'Employee goal must match their department'});
  }
  if(owner&&(!await canAccessEmployee(req.user,owner)||req.user.id===owner&&!isAdmin(req.user)))
   return res.status(403).json({error:'You may only assign goals to authorized reports'});
  if(parentId){
   const parent=(await db.query('SELECT * FROM performance_goals WHERE id=$1',[parentId])).rows[0];
   if(!parent||parent.cycle!==cycle||LEVELS.indexOf(parent.level)>=LEVELS.indexOf(level)||parent.status!=='approved')
    return res.status(422).json({error:'Choose an approved higher-level parent goal from the same cycle'});
   if(parent.department_id&&department&&parent.department_id!==department)
    return res.status(422).json({error:'Parent goal belongs to another department'});
   if(!await authorizeGoal(req.user,parent))return res.status(403).json({error:'Parent goal is outside your scope'});
  }
  const id=crypto.randomUUID();
  const r=await db.query([
   'INSERT INTO performance_goals(id,parent_id,level,department_id,employee_id,cycle,title,description,target,unit,weight,direction,created_by)',
   'VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) RETURNING *'
  ].join(' '),[id,parentId,level,department,owner,cycle,title,txt(b.description,3000),target,unit,weight,b.direction==='lower'?'lower':'higher',req.user.id]);
  res.status(201).json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/:id/approve',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const g=(await db.query('SELECT * FROM performance_goals WHERE id=$1',[req.params.id])).rows[0];
  if(!g)return res.status(404).json({error:'Goal not found'});
  if((g.level==='organization'||g.level==='department')&&!isAdmin(req.user))
   return res.status(403).json({error:'Company or department goal approval requires an HR administrator'});
  if(g.created_by===req.user.id&&!isAdmin(req.user))
   return res.status(403).json({error:'A different authorized reviewer must approve manager-created goals'});
  if(!await authorizeGoal(req.user,g)||g.employee_id===req.user.id&&!isAdmin(req.user))
   return res.status(403).json({error:'Independent authorized approval required'});
  if(g.status!=='proposed')return res.status(409).json({error:'Goal is not awaiting approval'});
  if(!await cycleOpen(g.cycle))return res.status(409).json({error:'Cycle already closed'});
  const r=await db.query("UPDATE performance_goals SET status='approved',approved_by=$1,updated_at=now() WHERE id=$2 RETURNING *",[req.user.id,g.id]);
  await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'goal.approve','performance_goal',g.id,JSON.stringify({cycle:g.cycle})]);
  res.json(r.rows[0]);
 }catch(e){next(e);}
});
router.post('/:id/kpis',requireRole('manager','admin'),async(req,res,next)=>{
 try{
  const g=(await db.query('SELECT * FROM performance_goals WHERE id=$1',[req.params.id])).rows[0];
  if(!g||g.level!=='employee'||g.status!=='approved')return res.status(422).json({error:'An approved individual goal is required'});
  if(!await canAccessEmployee(req.user,g.employee_id)||req.user.id===g.employee_id&&!isAdmin(req.user))return res.status(403).json({error:'Not authorized'});
  if(!await cycleOpen(g.cycle))return res.status(409).json({error:'Cycle closed'});
  const b=req.body||{},title=txt(b.title,200),target=num(b.target),weight=num(b.weight??g.weight);
  if(title.length<3||!Number.isFinite(target)||target<=0||!Number.isFinite(weight)||weight<=0||weight>100)
   return res.status(400).json({error:'Provide title, positive target and weight'});
  const sum=(await db.query('SELECT COALESCE(sum(weight),0)::numeric AS total FROM kpis WHERE employee_id=$1 AND cycle=$2',[g.employee_id,g.cycle])).rows[0];
  if(Number(sum.total)+weight>100.001)return res.status(422).json({error:'Employee KPI weights would exceed 100 for this cycle'});
  const r=await db.query('INSERT INTO kpis(employee_id,dept_id,title,unit,target,weight,lower_better,cycle,goal_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9) RETURNING *',
   [g.employee_id,g.department_id||null,title,txt(b.unit,40)||g.unit,target,weight,b.lowerBetter===true,g.cycle,g.id]);
  res.status(201).json(r.rows[0]);
 }catch(e){if(e.code==='23505')return res.status(409).json({error:'KPI already exists for employee/cycle'});next(e);}
});
router.get('/comparison/:employeeId',async(req,res,next)=>{
 try{
  if(!await canAccessEmployee(req.user,req.params.employeeId))return res.status(403).json({error:'Not in your reporting hierarchy'});
  const oldCycle=txt(req.query.previous,80),newCycle=txt(req.query.current,80);
  if(!oldCycle||!newCycle||oldCycle===newCycle)return res.status(400).json({error:'Select two distinct performance cycles'});
  const q=(await db.query("SELECT title,unit,target,actual,weight,cycle,lower_better FROM kpis WHERE employee_id=$1 AND cycle=ANY($2::text[]) ORDER BY title",
   [req.params.employeeId,[oldCycle,newCycle]])).rows;
  const old=new Map(q.filter(k=>k.cycle===oldCycle).map(k=>[k.title.toLowerCase().trim()+'|'+k.unit,k]));
  const changes=q.filter(k=>k.cycle===newCycle).map(k=>{
   const p=old.get(k.title.toLowerCase().trim()+'|'+k.unit);
   const score=x=>{const t=Number(x.target),a=Number(x.actual);return t>0&&Number.isFinite(a)?
     Math.min(150,Math.round(100*(x.lower_better?t/Math.max(.01,a):a/t))):null};
   const previous=p?score(p):null,current=score(k);
   return {title:k.title,unit:k.unit,previousCycle:oldCycle,currentCycle:newCycle,
    previousTarget:p?Number(p.target):null,previousActual:p?Number(p.actual):null,
    currentTarget:Number(k.target),currentActual:Number(k.actual),
    previousAchievementPercent:previous,currentAchievementPercent:current,
    changePercentagePoints:previous!==null&&current!==null?current-previous:null,
    evidenceStatus:'Measured KPI values only; training impact is not causally proven',
    comparable:Boolean(p)};
  });
  const recent=(await db.query([
   'SELECT t.title,t.metric_name,t.baseline,t.target,t.actual,t.status,t.verified_at',
   'FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id',
   'WHERE a.employee_id=$1 ORDER BY t.created_at DESC LIMIT 30'
  ].join(' '),[req.params.employeeId])).rows;
  res.json({employeeId:req.params.employeeId,previousCycle:oldCycle,currentCycle:newCycle,
   compared:changes.filter(x=>x.comparable).length,unmatched:changes.filter(x=>!x.comparable).length,
   metrics:changes,verifiedTrainingTasks:recent.filter(t=>t.status==='verified'),
   warnings:['Quarter-over-quarter changes are associations, not proof of training causation.',
    'Metrics require consistent definitions and independently approved source evidence.']});
 }catch(e){next(e);}
});
module.exports=router;
