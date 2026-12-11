// Data-only annual executive insights, with calendar 2027 or organization-defined fiscal 2027.
const db=require('../db/pool');
function iso(d){return new Date(d).toISOString().slice(0,10);}
function period(year,basis='calendar',fiscalStartMonth=4){
 if(!Number.isInteger(year)||year<2020||year>2035||!['calendar','fiscal'].includes(basis))throw Error('Select a supported reporting year and calendar/fiscal basis');
 const month=basis==='fiscal'?fiscalStartMonth:1;
 if(!Number.isInteger(month)||month<1||month>12)throw Error('Invalid fiscal start month');
 const start=new Date(Date.UTC(year,month-1,1)),end=new Date(Date.UTC(year+1,month-1,1)),months=[];
 for(let i=0;i<12;i++)months.push(iso(new Date(Date.UTC(year,month-1+i,1))).slice(0,7));
 return {year,basis,start:iso(start),endExclusive:iso(end),months,label:(basis==='fiscal'?'FY':'CY')+String(year)};
}
const n=v=>v===null||v===undefined?null:Number(v);
async function annual(year=2027,basis='calendar'){
 const client=await db.connect();
 try{
  await client.query('BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY');
  const org=(await client.query('SELECT company_name,industry,fiscal_start_month FROM organization_settings WHERE id=1')).rows[0]||{};
  const p=period(year,basis,org.fiscal_start_month||4),args=[p.start,p.endExclusive];
  const current=(await client.query([
   'SELECT dept_id, count(*) FILTER(WHERE status=$1)::int AS active,',
   'count(*)::int AS total FROM employees GROUP BY dept_id'
  ].join(' '),['active'])).rows;
  const kpis=(await client.query([
   'SELECT COALESCE(k.dept_id,e.dept_id) AS dept_id, count(*)::int AS observed,',
   'round(avg(CASE WHEN k.target>0 THEN',
   'least(200::numeric,100*CASE WHEN k.lower_better THEN k.target/greatest(.01,k.actual) ELSE k.actual/k.target END)',
   'END),1) AS attainment FROM kpis k JOIN employees e ON e.id=k.employee_id',
   'WHERE EXISTS (SELECT 1 FROM cycles c WHERE c.name=k.cycle AND c.start_date < $2::date',
   "AND coalesce(c.end_date,c.start_date) >= $1::date) GROUP BY COALESCE(k.dept_id,e.dept_id)"
  ].join(' '),args)).rows;
  const reviews=(await client.query([
   'SELECT e.dept_id,count(*)::int AS completed,round(avg(r.final_score),2) AS average',
   'FROM ratings r JOIN employees e ON e.id=r.employee_id',
   "WHERE r.status='completed' AND EXISTS(SELECT 1 FROM cycles c WHERE c.name=r.cycle",
   'AND c.start_date < $2::date AND coalesce(c.end_date,c.start_date) >= $1::date)',
   'GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const assigned=(await client.query([
   'SELECT e.dept_id,count(*)::int AS assigned FROM training_assignments a',
   'JOIN employees e ON e.id=a.employee_id',
   'WHERE a.created_at >= $1::date AND a.created_at < $2::date GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const completed=(await client.query([
   'SELECT e.dept_id,count(*)::int AS completed FROM training_assignments a',
   'JOIN employees e ON e.id=a.employee_id',
   'WHERE a.manager_verified_at >= $1::date AND a.manager_verified_at < $2::date',
   'GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const taskOutcomes=(await client.query([
   'SELECT e.dept_id,count(*)::int AS verified,',
   "count(*) FILTER (WHERE t.baseline<>0 AND",
   "(CASE WHEN t.direction='lower' THEN (t.baseline-t.actual)/abs(t.baseline)",
   'ELSE (t.actual-t.baseline)/abs(t.baseline) END)>0)::int AS improved',
   'FROM training_outcome_tasks t JOIN training_assignments a ON a.id=t.assignment_id',
   'JOIN employees e ON e.id=a.employee_id',
   "WHERE t.status='verified' AND t.verified_at >= $1::date AND t.verified_at < $2::date",
   'GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const knowledge=(await client.query([
   'SELECT e.dept_id,count(*)::int AS pairs,round(avg(aft.score-bef.score),1) AS delta',
   'FROM training_learning_checks aft JOIN training_learning_checks bef ON bef.assignment_id=aft.assignment_id',
   "AND bef.phase='before' AND bef.verified_at IS NOT NULL",
   'JOIN training_assignments ta ON ta.id=aft.assignment_id JOIN employees e ON e.id=ta.employee_id',
   "WHERE aft.phase='after' AND aft.verified_at IS NOT NULL AND aft.measured_at >= $1::date",
   'AND aft.measured_at < $2::date GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const evidence=(await client.query([
   'SELECT e.dept_id,count(*)::int AS approved FROM evidence_items i',
   'JOIN employees e ON e.id=i.employee_id',
   "WHERE i.status='approved' AND i.reviewed_at >= $1::date AND i.reviewed_at < $2::date",
   'GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const moments=(await client.query([
   'SELECT e.dept_id,count(*)::int AS approved FROM review_mom m',
   'JOIN employees e ON e.id=m.employee_id',
   'WHERE m.approved_at >= $1::date AND m.approved_at < $2::date GROUP BY e.dept_id'
  ].join(' '),args)).rows;
  const directory=(await client.query('SELECT id,name FROM departments ORDER BY name')).rows;
  const depts=new Map(directory.map(x=>[x.id,{id:x.id,name:x.name,active:0,total:0,
   kpis:0,attainment:null,reviews:0,averageRating:null,assigned:0,completed:0,
   verifiedTasks:0,improvedTasks:0,knowledgePairs:0,knowledgeChange:null,approvedEvidence:0,approvedMom:0}]));
  const ensure=id=>{if(!depts.has(id))depts.set(id,{id,name:id||'Unassigned',active:0,total:0,kpis:0,attainment:null,
   reviews:0,averageRating:null,assigned:0,completed:0,verifiedTasks:0,improvedTasks:0,
   knowledgePairs:0,knowledgeChange:null,approvedEvidence:0,approvedMom:0});return depts.get(id);};
  const mapping=[
   [current,row=>Object.assign(ensure(row.dept_id),{active:row.active,total:row.total})],
   [kpis,row=>Object.assign(ensure(row.dept_id),{kpis:row.observed,attainment:n(row.attainment)})],
   [reviews,row=>Object.assign(ensure(row.dept_id),{reviews:row.completed,averageRating:n(row.average)})],
   [assigned,row=>Object.assign(ensure(row.dept_id),{assigned:row.assigned})],
   [completed,row=>Object.assign(ensure(row.dept_id),{completed:row.completed})],
   [taskOutcomes,row=>Object.assign(ensure(row.dept_id),{verifiedTasks:row.verified,improvedTasks:row.improved})],
   [knowledge,row=>Object.assign(ensure(row.dept_id),{knowledgePairs:row.pairs,knowledgeChange:n(row.delta)})],
   [evidence,row=>Object.assign(ensure(row.dept_id),{approvedEvidence:row.approved})],
   [moments,row=>Object.assign(ensure(row.dept_id),{approvedMom:row.approved})]
  ];
  for(const [arr,fn] of mapping)for(const row of arr)fn(row);
  const summary=(await client.query([
   "SELECT (SELECT count(*)::int FROM evidence_items WHERE status='proposed') AS current_pending_evidence,",
   "(SELECT count(*)::int FROM review_mom WHERE status='draft') AS current_mom_drafts,",
   "(SELECT count(*)::int FROM review_mom_actions a JOIN review_mom m ON m.id=a.mom_id",
   " WHERE m.status<>'draft' AND a.status='open' AND a.due_date<current_date) AS current_overdue_actions,",
   '(SELECT count(*)::int FROM employee_certifications WHERE expires_at>=$1::date',
   'AND expires_at<$2::date) AS expiring_certifications'
  ].join(' '),args)).rows[0];
  const series=await Promise.all([
   client.query("SELECT to_char(created_at,'YYYY-MM') AS month,count(*)::int AS n FROM training_assignments WHERE created_at >= $1::date AND created_at < $2::date GROUP BY 1",args),
   client.query("SELECT to_char(manager_verified_at,'YYYY-MM') AS month,count(*)::int AS n FROM training_assignments WHERE manager_verified_at >= $1::date AND manager_verified_at < $2::date GROUP BY 1",args),
   client.query("SELECT to_char(submitted_manager_at,'YYYY-MM') AS month,count(*)::int AS n FROM ratings WHERE status='completed' AND submitted_manager_at >= $1::date AND submitted_manager_at < $2::date GROUP BY 1",args),
   client.query("SELECT to_char(reviewed_at,'YYYY-MM') AS month,count(*)::int AS n FROM evidence_items WHERE status='approved' AND reviewed_at >= $1::date AND reviewed_at < $2::date GROUP BY 1",args),
   client.query("SELECT to_char(approved_at,'YYYY-MM') AS month,count(*)::int AS n FROM review_mom WHERE approved_at >= $1::date AND approved_at < $2::date GROUP BY 1",args)
  ]);
  const maps=series.map(s=>new Map(s.rows.map(x=>[x.month,x.n])));
  const trend=p.months.map(month=>({month,trainingAssigned:maps[0].get(month)||0,
   trainingCompleted:maps[1].get(month)||0,reviewsCompleted:maps[2].get(month)||0,
   evidenceApproved:maps[3].get(month)||0,momApproved:maps[4].get(month)||0}));
  const total=arr=>arr.reduce((sum,d)=>sum+d,0);
  const items=[...depts.values()].sort((a,b)=>a.name.localeCompare(b.name));
  const all={
   activeEmployees:total(items.map(d=>d.active)),totalEmployees:total(items.map(d=>d.total)),
   measuredKpis:total(items.map(d=>d.kpis)),reviewsCompleted:total(items.map(d=>d.reviews)),
   trainingAssigned:total(items.map(d=>d.assigned)),trainingCompleted:total(items.map(d=>d.completed)),
   verifiedTaskOutcomes:total(items.map(d=>d.verifiedTasks)),improvedTaskOutcomes:total(items.map(d=>d.improvedTasks)),
   verifiedKnowledgePairs:total(items.map(d=>d.knowledgePairs)),approvedEvidence:total(items.map(d=>d.approvedEvidence)),
   approvedMom:total(items.map(d=>d.approvedMom)),currentPendingEvidence:summary.current_pending_evidence,
   currentMomDrafts:summary.current_mom_drafts,currentOverdueMomActions:summary.current_overdue_actions,
   expiringCertifications:summary.expiring_certifications
  };
  const insights=[];
  if(!all.measuredKpis&&!all.trainingAssigned&&!all.reviewsCompleted)
   insights.push({type:'waiting',title:'No historical measurements yet',detail:'Configure 2027 review cycles and record authentic KPIs, learning assignments and outcomes before expecting insights.'});
  if(all.trainingAssigned&&!all.trainingCompleted)insights.push({type:'attention',title:'No verified training completions in selected period',detail:'Check completion dates, independent manager verification and assessment workflows.'});
  if(all.verifiedTaskOutcomes===0&&all.trainingCompleted)
   insights.push({type:'measurement_gap',title:'Training return is not yet evidenced',detail:'Define baseline-to-follow-up workplace tasks and verify actual results rather than relying on completion alone.'});
  if(all.currentPendingEvidence)insights.push({type:'action',title:'Current appraisal evidence awaits review',detail:all.currentPendingEvidence+' pending records need authorized human verification.'});
  if(all.currentMomDrafts)insights.push({type:'action',title:'Review meeting drafts are outstanding',detail:all.currentMomDrafts+' data-derived drafts await actual meeting notes and explicit approval.'});
  if(all.currentOverdueMomActions)insights.push({type:'action',title:'Review action follow-ups overdue',detail:all.currentOverdueMomActions+' approved MoM tasks have passed their due date.'});
  const deptPublic=items.map(d=>({
   ...d,attainment:d.active>=5?d.attainment:null,
   averageRating:d.active>=5?d.averageRating:null,
   knowledgeChange:d.active>=5?d.knowledgeChange:null,
   suppressed:d.active<5
  }));
  await client.query('COMMIT');
  return {period:p,company:{name:org.company_name||'Your organization',industry:org.industry||''},
   asOf:new Date().toISOString(),summary:all,departments:deptPublic,trend,insights,
   caveats:['No synthetic numbers are introduced into live reports.',
    'Department scores for groups smaller than five active employees are withheld to reduce re-identification risk.',
    'Active headcount and pending/overdue queues describe the current database state, not a historical year-end snapshot.',
    'Training assignment and completion counts are independent dated events; do not divide to claim cohort completion rate.',
    'KPI attainment is target-normalized and capped at 200%; review source definitions before comparing periods.',
    '2027 views remain empty until actual 2027 records or legitimately dated cycles are available.',
    'Observed improvement does not prove training causation.']};
 }catch(e){await client.query('ROLLBACK').catch(()=>{});throw e;}finally{client.release();}
}
module.exports={period,annual};
