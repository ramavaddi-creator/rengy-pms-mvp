/* PMS static interactive demo API. Synthetic memory-only data; no remote HR system. */
(()=>{'use strict';
const data={
 employees:[
 {id:'E0',code:'DEMO-100',name:'Demo Administrator',email:'admin@demo.invalid',dept:'EXEC',role:'ceo',isHRAdmin:true,designation:'Administrator',status:'active'},
 {id:'E1',code:'DEMO-101',name:'Anita Rao',email:'anita@demo.invalid',dept:'MKT',role:'employee',designation:'Marketing Executive',status:'active',managerId:'E5'},
 {id:'E2',code:'DEMO-102',name:'Arun Mehta',email:'arun@demo.invalid',dept:'MFG',role:'employee',designation:'Quality Engineer',status:'active',managerId:'E6'},
 {id:'E3',code:'DEMO-103',name:'Meera Patel',email:'meera@demo.invalid',dept:'OPS',role:'employee',designation:'Operations Associate',status:'active',managerId:'E7'},
 {id:'E4',code:'DEMO-104',name:'Neha Das',email:'neha@demo.invalid',dept:'MKT',role:'employee',designation:'Digital Marketing',status:'active',managerId:'E5'},
 {id:'E5',code:'DEMO-105',name:'Vikram Shah',email:'vikram@demo.invalid',dept:'MKT',role:'manager',designation:'Marketing Lead',status:'active'},
 {id:'E6',code:'DEMO-106',name:'Prakash Verma',email:'prakash@demo.invalid',dept:'MFG',role:'manager',designation:'Production Lead',status:'active'},
 {id:'E7',code:'DEMO-107',name:'Kavya Singh',email:'kavya@demo.invalid',dept:'OPS',role:'manager',designation:'Operations Lead',status:'active'}
 ],
 departments:[{id:'MKT',name:'Marketing'},{id:'MFG',name:'Manufacturing'},{id:'OPS',name:'Operations'}],
 cycles:[{id:'C2',name:'Q3 FY26',status:'closed'},{id:'C3',name:'Q4 FY26',status:'open'}],
 kpis:[
 {id:101,employee_id:'E1',title:'Campaign conversion',target:25,actual:16,unit:'%',cycle:'Q3 FY26'},
 {id:102,employee_id:'E2',title:'Quality inspection compliance',target:96,actual:80,unit:'%',cycle:'Q3 FY26'},
 {id:103,employee_id:'E2',title:'Safety checks completed',target:100,actual:76,unit:'%',cycle:'Q3 FY26'},
 {id:1,employee_id:'E1',title:'Campaign conversion',target:25,actual:22,unit:'%',cycle:'Q4 FY26'},
 {id:2,employee_id:'E1',title:'Client satisfaction',target:90,actual:93,unit:'%',cycle:'Q4 FY26'},
 {id:3,employee_id:'E2',title:'Quality inspection compliance',target:96,actual:89,unit:'%',cycle:'Q4 FY26'},
 {id:4,employee_id:'E2',title:'Safety checks completed',target:100,actual:91,unit:'%',cycle:'Q4 FY26'},
 {id:5,employee_id:'E3',title:'Dispatch on-time',target:90,actual:72,unit:'%',cycle:'Q4 FY26'},
 {id:6,employee_id:'E4',title:'Qualified leads',target:50,actual:41,unit:'count',cycle:'Q4 FY26'},
 {id:7,employee_id:'E5',title:'Campaign delivery',target:95,actual:86,unit:'%',cycle:'Q4 FY26'},
 {id:8,employee_id:'E6',title:'Production SLA',target:92,actual:83,unit:'%',cycle:'Q4 FY26'},
 {id:9,employee_id:'E7',title:'Operational readiness',target:95,actual:88,unit:'%',cycle:'Q4 FY26'}],
 courses:[
 {id:'C1',title:'Manufacturing: Workplace Safety',category:'Manufacturing',modality:'classroom',duration_minutes:60,status:'published',description:'Synthetic training example: hazard recognition and incident reporting.',created_at:'2026-12-05'},
 {id:'C2',title:'Marketing: Campaign Measurement',category:'Marketing',modality:'self-paced',duration_minutes:45,status:'published',description:'Synthetic course illustrating performance reporting.',created_at:'2026-12-06'},
 {id:'C3',title:'Management: Coaching & One-to-Ones',category:'Leadership',modality:'virtual',duration_minutes:40,status:'draft',description:'Synthetic coaching course.',created_at:'2026-12-07'}],
 lessons:[{id:'L1',course_id:'C1',title:'Safety reporting basics',content:'Identify hazards, follow workplace procedures, and report incidents promptly. Replace with organization-reviewed training materials.',position:1},
 {id:'L2',course_id:'C2',title:'Marketing measurement fundamentals',content:'Define objectives, measure campaign outcomes and document assumptions.',position:1}],
 assignments:[{id:'A1',course_id:'C1',employee_id:'E2',assigned_by:'E0',due_date:'2026-12-05',status:'submitted',progress:100,created_at:'2026-12-01'},
 {id:'A2',course_id:'C2',employee_id:'E1',assigned_by:'E0',due_date:'2026-12-20',status:'in_progress',progress:50,created_at:'2026-12-01'},
 {id:'A3',course_id:'C1',employee_id:'E6',assigned_by:'E0',due_date:'2026-12-05',status:'assigned',progress:0,created_at:'2026-12-01'}],
 assessments:[],ratings:[
  {id:301,employee_id:'E2',cycle:'Q4 FY26',self_score:4,self_notes:'Improved inspection evidence reporting; more practice needed.',status:'awaiting-manager'}
 ],moms:[],growth:{},checkins:[],actions:[],imports:new Map(),
 settings:{enabled:false,max_actions_per_run:50,mode:'recommendations-only'},
 aiConsented:false,incidents:[{id:'I1',category:'training_worker',severity:'warning',description:'Example: Recurrence monitor paused in a fictional environment',event_count:1,status:'open',suggested_fix:'Verify worker configuration and review application logs. No changes are made in this demo.'}],
 organizationSettings:{companyName:'Your organization',industry:'',website:'',contactEmail:'',contactPhone:'',address:'',timezone:'Asia/Kolkata',fiscalStartMonth:4,employeeFields:[],performance:{cycleFrequency:'quarterly',reviewNoticeDays:14},training:{defaultDueDays:14,autoAssignEnabled:false}},
 trainingWorkflows:[],
 goals:[{id:'G1',title:'Improve factory quality',level:'organization',cycle:'Q4 FY26',status:'approved',department_id:null,employee_id:null,weight:100},
 {id:'G2',title:'Reduce defects',level:'department',cycle:'Q4 FY26',status:'approved',department_id:'MFG',employee_id:null,parent_id:'G1',weight:50},
 {id:'G3',title:'Quality inspection compliance',level:'employee',cycle:'Q4 FY26',status:'approved',department_id:'MFG',employee_id:'E2',parent_id:'G2',weight:30}],
 evidence:[],outcomeTasks:[{id:'T1',assignment_id:'A1',employee_id:'E2',title:'Apply safety process on production line',
  metric_name:'Unsafe conditions observed per week',metric_unit:'count',direction:'lower',baseline:10,target:5,actual:6,status:'verified',
  course_title:'Manufacturing: Workplace Safety',verified_at:'2026-12-08',created_at:'2026-12-01'}],
 learningChecks:[{id:'LC1',assignment_id:'A1',employee_id:'E2',phase:'before',score:60,verified_at:'2026-12-05'},
  {id:'LC2',assignment_id:'A1',employee_id:'E2',phase:'after',score:85,verified_at:'2026-12-09'}],
 branding:{brandName:'PMS · Performance & Learning',primary:'#087B81',accent:'#66C6AE',website:''}
};
let uid=800;
function id(prefix){return prefix+(++uid);}
function json(body,status=200){return Promise.resolve(new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json'}}));}
const fail=(msg,status=400)=>json({error:msg},status);
function headers(rows){return [...new Set(rows.flatMap(x=>Object.keys(x)))];}
const names={
 code:['empno','empcode','employeecode','employeeid','staffcode','staffid'],
 name:['name','fullname','staffname','employeename'],
 email:['email','emailid','emailaddress','workemail'],
 phone:['mobile','mobilenumber','phone','contactnumber'],
 department:['division','department','dept','team'],
 managerName:['reportinghead','manager','managername','supervisor'],
 joinDate:['doj','dateofjoining','joiningdate'],
 designation:['designation','title','jobtitle']
};
const normalize=s=>String(s||'').toLowerCase().replace(/[^a-z0-9]/g,'');
function mapping(rows){const h=headers(rows),map={};for(const [f,words] of Object.entries(names)){const found=h.find(x=>words.includes(normalize(x)));if(found)map[f]=found;}return map;}
function parseCSV(text){
 const lines=String(text||'').split(/\r?\n/).filter(x=>x.trim());if(lines.length<2)return [];
 const h=lines[0].split(/,|\t/).map(x=>x.trim());return lines.slice(1).map(line=>{const cols=line.split(/,|\t/);return Object.fromEntries(h.map((k,i)=>[k,(cols[i]||'').trim()]));});
}
function parseRows(payload){
 if(Array.isArray(payload.rows))return payload.rows;
 if(payload.inputText)return parseCSV(payload.inputText);
 if(payload.contentBase64){let raw='';try{raw=atob(payload.contentBase64);}catch(e){throw Error('Cannot decode file');}
 if(raw.slice(0,2)==='PK')throw Error('The public demo accepts CSV only. Full Excel import is available in the private application.');
 return parseCSV(raw);}
 throw Error('Please supply employee records');
}
function preview(rows,map){const issues=[],sample=[];rows.forEach((row,i)=>{
 const r={};for(const [f,h] of Object.entries(map))r[f]=row[h]||'';
 if(!r.name)issues.push({row:i+1,field:'name',message:'Name is required'});
 if(!r.code&&!r.email&&!r.phone)issues.push({row:i+1,field:'code',message:'Employee code or contact required'});
 sample.push(r);
});return {issues,sample,ready:rows.length-new Set(issues.map(x=>x.row)).size};}
function urlPath(url){const u=new URL(String(url),location.href);return u.pathname.slice(u.pathname.indexOf('/api/')+4).replace(/\/$/,'')||'/';}
function synthetic2027Report(year,basis){
 const start=basis==='fiscal'?data.organizationSettings.fiscalStartMonth||4:1;
 const months=Array.from({length:12},(_,i)=>new Date(Date.UTC(year,start-1+i,1)).toISOString().slice(0,7));
 const demo2027=year===2027;
 const train=demo2027?[2,3,3,4,5,2,4,4,3,5,3,4]:Array(12).fill(0);
 const review=demo2027?[0,0,2,0,0,1,0,0,2,0,0,1]:Array(12).fill(0);
 const trend=months.map((month,i)=>({month,trainingAssigned:train[i]+(demo2027?1:0),
  trainingCompleted:train[i],reviewsCompleted:review[i],evidenceApproved:review[i]*2,momApproved:review[i]}));
 const sum=(arr)=>arr.reduce((a,b)=>a+b,0);
 const departments=[
  {id:'MFG',name:'Manufacturing',active:2,total:2,kpis:demo2027?10:0,attainment:null,reviews:demo2027?2:0,
   averageRating:null,assigned:demo2027?18:0,completed:demo2027?16:0,verifiedTasks:demo2027?5:0,
   improvedTasks:demo2027?4:0,knowledgePairs:demo2027?2:0,knowledgeChange:null,approvedEvidence:demo2027?5:0,approvedMom:demo2027?2:0,suppressed:true},
  {id:'MKT',name:'Marketing',active:3,total:3,kpis:demo2027?12:0,attainment:null,reviews:demo2027?3:0,
   averageRating:null,assigned:demo2027?16:0,completed:demo2027?13:0,verifiedTasks:demo2027?4:0,
   improvedTasks:demo2027?3:0,knowledgePairs:demo2027?2:0,knowledgeChange:null,approvedEvidence:demo2027?5:0,approvedMom:demo2027?3:0,suppressed:true},
  {id:'OPS',name:'Operations & Admin',active:3,total:3,kpis:demo2027?10:0,attainment:null,reviews:demo2027?1:0,
   averageRating:null,assigned:demo2027?10:0,completed:demo2027?9:0,verifiedTasks:demo2027?3:0,
   improvedTasks:demo2027?2:0,knowledgePairs:demo2027?1:0,knowledgeChange:null,approvedEvidence:demo2027?3:0,approvedMom:demo2027?1:0,suppressed:true}
 ];
 const summary={activeEmployees:8,totalEmployees:8,measuredKpis:demo2027?32:0,
  reviewsCompleted:sum(review),trainingAssigned:demo2027?44:0,trainingCompleted:sum(train),
  verifiedTaskOutcomes:demo2027?12:0,improvedTaskOutcomes:demo2027?9:0,
  verifiedKnowledgePairs:demo2027?5:0,approvedEvidence:demo2027?13:0,approvedMom:sum(review),
  currentPendingEvidence:data.evidence.filter(e=>e.status==='proposed').length,
  currentMomDrafts:data.moms.filter(m=>m.status==='draft').length,currentOverdueMomActions:0,expiringCertifications:0};
 const insights=[demo2027?
  {type:'demo',title:'Illustrative 2027 performance signals',detail:'All figures are fictional examples for discussion. No live employer data or verified forecast is shown.'}:
  {type:'waiting',title:'No sample measurements in this year',detail:'A customer deployment will populate reports from real dated review, training and evidence records.'}];
 return {demo:true,period:{year,basis,label:(basis==='fiscal'?'FY':'CY')+year,months},
  asOf:new Date().toISOString(),company:{name:'Sample PMS Organization',industry:'Synthetic demonstration'},
  summary,departments,trend,insights,caveats:[
   'PUBLIC SYNTHETIC DEMO – example data only, not live or forecast records.',
   'Private department scores are suppressed when fewer than five active employees are present.',
   'Workplace outcome associations do not prove training causation.',
   'Current headcount describes the demo snapshot; historical values are not inferred.',
   'A real customer deployment generates reports from PostgreSQL after migration and configuration.'
  ]};
}
function sampleMom(r){
 return {id:id('MOM'),employeeId:r.employee_id,cycle:r.cycle,status:'draft',meetingHeldAt:null,
  meetingNotes:'',decisions:[],actions:[],generated:{
   heading:'Performance review – '+r.cycle,summary:'Automatically generated from the recorded review. Not a record of a meeting.',
   recordedScores:{self:r.self_score,manager:r.manager_score,final:r.final_score},
   achievements:['Recorded work and KPI observations are available for review.'],
   improvementAreas:['Discuss consistent baseline measurement and next-quarter priorities.'],
   trainingOutcomes:[],approvedEvidence:[],discussionPrompts:['Validate results and agreed success measures.','Confirm required support and follow-up dates.'],
   notice:'DRAFT ONLY. No discussion, decision or meeting is assumed.'
  }};
}

window.fetch=(original=>async(url,opts={})=>{
 const uri=String(url);if(!new URL(uri,location.href).pathname.startsWith('/api/'))return original(url,opts);
 const path=urlPath(uri),method=(opts.method||'GET').toUpperCase(),p=opts.body?JSON.parse(opts.body):{};
 try{
 if(path==='/auth/login-password'&&method==='POST')return json({token:'SYNTHETIC-DEMO-ONLY',employee:{id:'E0',name:'Demo Administrator',role:'ceo',isHRAdmin:true,dept:'EXEC'}});
 if(path==='/health')return json({ok:true,mode:'synthetic-public-demo'});
 if(path==='/employees'&&method==='GET')return json(data.employees);
 if(path==='/employees/form-options')return json({customFields:data.organizationSettings.employeeFields,departments:data.departments});
 if(path==='/departments')return json(data.departments);
 if(path==='/employees'&&method==='POST'){
  if(!p.name||p.name.trim().length<2)return fail('Employee name is required');
  const e={id:id('E'),code:p.code||id('DEMO-'),name:p.name,email:p.email||'',phone:p.phone||'',dept:p.deptId||'OPS',managerId:p.managerId||null,
   role:p.role||'employee',designation:p.designation||'',location:p.location||'',joinDate:p.joinDate||null,employmentType:p.employmentType||'Full-time',status:p.status||'active',attributes:p.attributes||{}};
  data.employees.push(e);return json(e,201);
 }
 const updatePerson=path.match(/^\/employees\/([^/]+)$/);
 if(updatePerson&&method==='PATCH'){
  const e=data.employees.find(x=>x.id===updatePerson[1]);if(!e)return fail('Employee not found',404);
  Object.assign(e,p,{dept:p.deptId||e.dept});return json(e);
 }
 if(path==='/settings/company'&&method==='GET')return json({companyName:data.organizationSettings.companyName,industry:data.organizationSettings.industry,timezone:data.organizationSettings.timezone});
 if(path==='/settings'&&method==='GET')return json(data.organizationSettings);
 if(path==='/settings'&&method==='PUT'){data.organizationSettings={...p};return json(data.organizationSettings);}
 if(path==='/settings/template')return json(data.organizationSettings);
 if(path==='/training-workflows'&&method==='GET')return json(data.trainingWorkflows.map(w=>({...w,course_title:data.courses.find(c=>c.id===w.course_id)?.title||'Unknown course'})));
 if(path==='/training-workflows'&&method==='POST'){
  const w={id:id('W'),name:p.name,course_id:p.courseId,audience_type:p.audienceType,audience_value:p.audienceValue,
   frequency:p.frequency,event_type:p.eventType||null,start_date:p.startDate,due_days:p.dueDays,enabled:p.enabled===true,created_at:'2026-12-11'};
  data.trainingWorkflows.push(w);return json(w,201);
 }
 if(path==='/training-workflows/run-now'&&method==='POST'){
  if(p.confirm!==true)return fail('Confirm this training run');
  let created=0;
  for(const w of data.trainingWorkflows.filter(x=>x.enabled)){
   const group=data.employees.filter(e=>e.status==='active'&&(w.audience_type==='all'||w.audience_type==='department'&&e.dept===w.audience_value||w.audience_type==='employee'&&e.id===w.audience_value));
   for(const e of group){
    const key=w.start_date;
    if(data.assignments.some(x=>x.course_id===w.course_id&&x.employee_id===e.id&&x.period_key===key))continue;
    data.assignments.push({id:id('A'),course_id:w.course_id,employee_id:e.id,progress:0,status:'assigned',period_key:key,workflow_id:w.id,due_date:w.start_date,created_at:'2026-12-11'});
    created++;
   }
  }
  return json({created,workflows:data.trainingWorkflows.filter(x=>x.enabled).length,status:'ok'});
 }
 const workflow=path.match(/^\/training-workflows\/([^/]+)$/);
 if(workflow&&method==='PATCH'){
  const w=data.trainingWorkflows.find(x=>x.id===workflow[1]);if(!w)return fail('Workflow not found',404);
  w.enabled=p.enabled===true;return json(w);
 }
 const workflowPreview=path.match(/^\/training-workflows\/([^/]+)\/preview$/);
 if(workflowPreview){
  const w=data.trainingWorkflows.find(x=>x.id===workflowPreview[1]);if(!w)return fail('Workflow not found',404);
  const group=data.employees.filter(e=>e.status==='active'&&(w.audience_type==='all'||w.audience_type==='department'&&e.dept===w.audience_value||w.audience_type==='employee'&&e.id===w.audience_value));
  return json({workflowId:w.id,periodKey:w.start_date,dueDate:w.start_date,eligible:group.length,pending:group.filter(e=>!data.assignments.some(a=>a.course_id===w.course_id&&a.employee_id===e.id&&a.period_key===w.start_date)).length});
 }

 if(path==='/learning-evidence/tasks'&&method==='GET'){
  const employeeId=new URL(uri,location.href).searchParams.get('employeeId')||'E0';
  return json(data.outcomeTasks.filter(t=>t.employee_id===employeeId).map(t=>({...t,
   improvementPercent:t.actual==null?null:Math.round(100*(t.direction==='lower'?(t.baseline-t.actual)/t.baseline:(t.actual-t.baseline)/t.baseline))})));
 }
 const taskCreate=path.match(/^\/learning-evidence\/assignments\/([^/]+)\/tasks$/);
 if(taskCreate&&method==='POST'){
  const a=data.assignments.find(x=>x.id===taskCreate[1]);if(!a)return fail('Assignment not found',404);
  const t={id:id('TASK'),employee_id:a.employee_id,assignment_id:a.id,title:p.title,metric_name:p.metricName,
   baseline:p.baseline,target:p.target,direction:p.direction,actual:null,status:'assigned'};
  data.outcomeTasks.push(t);return json(t,201);
 }
 const taskSubmit=path.match(/^\/learning-evidence\/tasks\/([^/]+)\/submit$/);
 if(taskSubmit&&method==='POST'){
  const t=data.outcomeTasks.find(x=>x.id===taskSubmit[1]);if(!t)return fail('Task not found',404);
  t.actual=p.actual;t.evidence_note=p.evidenceNote;t.status='submitted';return json(t);
 }
 const taskReview=path.match(/^\/learning-evidence\/tasks\/([^/]+)\/review$/);
 if(taskReview&&method==='POST'){
  const t=data.outcomeTasks.find(x=>x.id===taskReview[1]);if(!t)return fail('Task not found',404);
  t.status=p.decision;return json({status:p.decision});
 }
 const learningCheck=path.match(/^\/learning-evidence\/assignments\/([^/]+)\/learning-checks$/);
 if(learningCheck&&method==='POST'){
  const c={id:id('LC'),assignment_id:learningCheck[1],phase:p.phase,score:p.score,evidence_note:p.evidenceNote,selfReported:true};
  data.learningChecks.push(c);return json(c,201);
 }
if(path==='/agent/consent'&&method==='GET')return json({consented:data.aiConsented,externalModelEnabled:false,updatedAt:null});
 if(path==='/agent/consent'&&method==='PUT'){data.aiConsented=p.consented===true;return json({consented:data.aiConsented,externalModelEnabled:false});}
 const coach=path.match(/^\/agent\/coach\/([^/]+)$/);
 if(coach){
  const query=new URL(uri,location.href).searchParams,previous=query.get('previous'),current=query.get('current');
  if(!previous||!current||previous===current)return fail('Select different periods');
  const old=data.kpis.filter(k=>k.employee_id===coach[1]&&k.cycle===previous);
  const next=data.kpis.filter(k=>k.employee_id===coach[1]&&k.cycle===current);
  const deltas=next.map(k=>{const o=old.find(x=>x.title===k.title&&x.unit===k.unit);return o&&o.target&&k.target?Math.round(100*k.actual/k.target)-Math.round(100*o.actual/o.target):null;}).filter(v=>v!==null);
  const tasks=data.outcomeTasks.filter(t=>t.employee_id===coach[1]&&t.status==='verified');
  const declines=deltas.filter(v=>v<=-10).length;
  return json({source:'deterministic-rules',confidence:deltas.length>=2&&tasks.length?'moderate':'thin',
   modelUsed:false,employeeConsented:data.aiConsented,requiresManagerApproval:true,
   summary:{matchedKpis:deltas.length,decliningKpis:declines,improvingKpis:deltas.filter(v=>v>=10).length,
    verifiedTaskCount:tasks.length,outstandingEvidence:data.evidence.filter(e=>e.employee_id===coach[1]&&e.status==='proposed').length},
   recommendations:declines?[{type:'review_measurements',action:'Validate KPI measurement definitions and review the changing results with the reporting manager.'}]:
     [{type:'verified_task_measurement',action:'Compare workplace task baseline and follow-up results; repeat the measurement next quarter.'}],
   policy:'Synthetic rules only. This public demo does not call a model or read official company emails.'});
 }
 if(path==='/ops/health')return json({database:'healthy',checkedAt:'2026-12-11',mode:'synthetic-public-demo'});
 if(path==='/ops/incidents'&&method==='GET')return json(data.incidents.filter(x=>x.status==='open'));
 const incidentAck=path.match(/^\/ops\/incidents\/([^/]+)\/acknowledge$/);
 if(incidentAck&&method==='POST'){
  const entry=data.incidents.find(i=>i.id===incidentAck[1]);if(!entry)return fail('Incident not found',404);
  entry.status='acknowledged';return json({ok:true});
 }
 const incidentRecheck=path.match(/^\/ops\/incidents\/([^/]+)\/recheck$/);
 if(incidentRecheck&&method==='POST')return fail('Safe infrastructure repair cannot run in a static demo. Inspect the private PMS deployment.',422);
if(path==='/evidence-files/status')return json({enabled:false,privateStorageReady:false,scanningRequired:true});
 const evidenceFileList=path.match(/^\/evidence-files\/evidence\/([^/]+)$/);
 if(evidenceFileList&&method==='GET')return json([]);
 const privateFile=path.match(/^\/evidence-files\/([^/]+)\/view$/);
 if(privateFile)return fail('Private attachments are intentionally unavailable in the public synthetic demo.',404);
if(path==='/reports/annual'&&method==='GET'){
  const q=new URL(uri,location.href).searchParams,year=Number(q.get('year')||2027),basis=q.get('basis')||'calendar';
  if(!Number.isInteger(year)||year<2020||year>2035||!['calendar','fiscal'].includes(basis))return fail('Invalid year or basis');
  return json(synthetic2027Report(year,basis));
 }
 if(path==='/reports/annual.csv'&&method==='GET'){
  const q=new URL(uri,location.href).searchParams,year=Number(q.get('year')||2027),basis=q.get('basis')||'calendar';
  if(!Number.isInteger(year)||year<2020||year>2035||!['calendar','fiscal'].includes(basis))return fail('Invalid year or basis');
  const d=synthetic2027Report(year,basis);
  const rows=['Department,Active staff now,KPIs,Reviews,Training completed,Verified tasks',
   ...d.departments.map(x=>[x.name,x.active,x.kpis,x.reviews,x.completed,x.verifiedTasks].join(','))];
  return Promise.resolve(new Response(rows.join('\r\n'),{status:200,headers:{'content-type':'text/csv'}}));
 }
 const momEmployee=path.match(/^\/review-mom\/employee\/([^/]+)$/);
 if(momEmployee&&method==='GET'){
  const cycle=new URL(uri,location.href).searchParams.get('cycle');
  const m=data.moms.find(x=>x.employeeId===momEmployee[1]&&x.cycle===cycle);
  return m?json(m):fail('No review meeting draft for this cycle',404);
 }
 const momActionSubmit=path.match(/^\/review-mom\/actions\/([^/]+)\/submit$/);
 if(momActionSubmit&&method==='POST'){
  const m=data.moms.find(x=>x.actions.some(a=>a.id===momActionSubmit[1]));if(!m)return fail('Missing action',404);
  const a=m.actions.find(x=>x.id===momActionSubmit[1]);a.status='submitted';a.evidence_note=p.evidenceNote;return json(a);
 }
 const momActionVerify=path.match(/^\/review-mom\/actions\/([^/]+)\/verify$/);
 if(momActionVerify&&method==='POST'){
  const m=data.moms.find(x=>x.actions.some(a=>a.id===momActionVerify[1]));if(!m)return fail('Missing action',404);
  const a=m.actions.find(x=>x.id===momActionVerify[1]);a.status='verified';return json(a);
 }
 const momEdit=path.match(/^\/review-mom\/([^/]+)$/);
 if(momEdit&&method==='PATCH'){
  const m=data.moms.find(x=>x.id===momEdit[1]);if(!m||m.status!=='draft')return fail('Draft unavailable',409);
  m.meetingNotes=p.meetingNotes;m.decisions=p.decisions||[];return json({ok:true,status:m.status});
 }
 const momAction=path.match(/^\/review-mom\/([^/]+)\/actions$/);
 if(momAction&&method==='POST'){
  const m=data.moms.find(x=>x.id===momAction[1]);if(!m||m.status!=='draft')return fail('Draft required',409);
  const a={id:id('MOMA'),owner_id:m.employeeId,title:p.title,success_measure:p.successMeasure,due_date:p.dueDate,status:'open'};
  m.actions.push(a);return json(a,201);
 }
 const momApprove=path.match(/^\/review-mom\/([^/]+)\/approve$/);
 if(momApprove&&method==='POST'){
  const m=data.moms.find(x=>x.id===momApprove[1]);if(!m||m.status!=='draft')return fail('Draft unavailable',409);
  if(!m.meetingNotes||!p.confirmMeetingHeld)return fail('Actual meeting confirmation and notes required',422);
  m.status='approved';m.meetingHeldAt=p.meetingHeldAt;return json({id:m.id,status:m.status});
 }
 const momAck=path.match(/^\/review-mom\/([^/]+)\/acknowledge$/);
 if(momAck&&method==='POST'){
  const m=data.moms.find(x=>x.id===momAck[1]);if(!m||m.status!=='approved')return fail('Approved MoM required',409);
  m.status='acknowledged';m.employeeResponse=p.response||'';return json({status:m.status,receiptOnly:true});
 }
if(path==='/training-media/status')return json({enabled:false,storageConfigured:false,requiresMalwareScan:true});
 if(path==='/employees/org-chart')return json({nodes:data.employees.map(e=>({id:e.id,name:e.name,manager_id:e.managerId||null,dept_id:e.dept,role:e.role})),scope:'organization'});
 if(path==='/goals'&&method==='GET'){
  const cycle=new URL(uri,location.href).searchParams.get('cycle');
  return json(data.goals.filter(g=>!cycle||g.cycle===cycle));
 }
 if(path==='/goals'&&method==='POST'){
  const g={id:id('G'),title:p.title,level:p.level,cycle:p.cycle,status:'proposed',parent_id:p.parentId||null,
   department_id:p.departmentId||null,employee_id:p.employeeId||null,target:p.target,weight:p.weight};
  data.goals.push(g);return json(g,201);
 }
 const approveGoal=path.match(/^\/goals\/([^/]+)\/approve$/);
 if(approveGoal&&method==='POST'){
  const g=data.goals.find(x=>x.id===approveGoal[1]);if(!g)return fail('Goal not found',404);
  g.status='approved';return json(g);
 }
 const goalKpi=path.match(/^\/goals\/([^/]+)\/kpis$/);
 if(goalKpi&&method==='POST'){
  const g=data.goals.find(x=>x.id===goalKpi[1]);if(!g||g.status!=='approved')return fail('Approved goal required',422);
  const k={id:++uid,employee_id:g.employee_id,title:p.title,target:p.target,actual:0,weight:p.weight,
   cycle:g.cycle,unit:p.unit||'count',goal_id:g.id};data.kpis.push(k);return json(k,201);
 }
 const goalCompare=path.match(/^\/goals\/comparison\/([^/]+)$/);
 if(goalCompare){
  const query=new URL(uri,location.href).searchParams,previous=query.searchParams?.get('previous')||query.get('previous'),current=query.get('current');
  if(!previous||!current||previous===current)return fail('Select two different cycles');
  const older=data.kpis.filter(k=>k.employee_id===goalCompare[1]&&k.cycle===previous),
   newest=data.kpis.filter(k=>k.employee_id===goalCompare[1]&&k.cycle===current);
  const metrics=newest.map(k=>{
   const old=older.find(o=>o.title===k.title&&o.unit===k.unit),
    oldPct=old&&old.target>0?Math.round(100*old.actual/old.target):null,
    currentPct=k.target>0?Math.round(100*k.actual/k.target):null;
   return {title:k.title,previousAchievementPercent:oldPct,currentAchievementPercent:currentPct,
    changePercentagePoints:oldPct===null||currentPct===null?null:currentPct-oldPct,comparable:Boolean(old)};
  });
  return json({employeeId:goalCompare[1],compared:metrics.filter(m=>m.comparable).length,
   unmatched:metrics.filter(m=>!m.comparable).length,metrics});
 }
 if(path==='/learning-evidence/evidence'&&method==='GET'){
  const id=new URL(uri,location.href).searchParams.get('employeeId');
  return json(data.evidence.filter(e=>e.employee_id===id));
 }
 if(path==='/learning-evidence/evidence'&&method==='POST'){
  if(!p.title)return fail('Title required');
  const e={id:id('EV'),employee_id:p.employeeId,title:p.title,source_type:p.sourceType,status:'proposed',
   authenticity:'unverified',source_reference:p.sourceReference,description:p.description,
   metric_value:p.metricValue,kpi_id:p.kpiId,occurred_at:'2026-12-11'};
  data.evidence.push(e);return json(e,201);
 }
 const impact=path.match(/^\/learning-evidence\/impact\/([^/]+)$/);
 if(impact){
  const tasks=data.outcomeTasks.filter(t=>t.employee_id===impact[1]&&t.status==='verified');
  const checks=data.learningChecks.filter(x=>x.employee_id===impact[1]);
  return json({employeeId:impact[1],verifiedTaskOutcomes:tasks,unverifiedTaskCount:0,learningChecks:[
   {assignmentId:'A1',before:{score:60,verified:true},after:{score:85,verified:true},beforeAfterDelta:25,provenLearning:true}
  ].filter(()=>checks.length>0)});
 }
 const moduleEvent=path.match(/^\/training\/assignments\/([^/]+)\/modules\/([^/]+)\/event$/);
 if(moduleEvent&&method==='POST')return json({ok:true,selfReported:true});
if(path==='/branding'&&method==='GET')return json(data.branding);
 if(path==='/branding'&&method==='PUT'){data.branding={...p};return json(data.branding);}
 if(path==='/branding/reset'&&method==='POST'){data.branding={brandName:'PMS · Performance & Learning',primary:'#087B81',accent:'#66C6AE',website:''};return json(data.branding);}
 if(path==='/branding/inspect')return fail('Public static demo cannot inspect websites. Use manual colors here; website analysis works in the private PMS deployment.',422);
 if(path==='/intelligence/overview')return json({employees:{total:data.employees.length,active:data.employees.length},training:{
 assigned:data.assignments.length,completed:data.assignments.filter(a=>a.status==='completed').length,overdue:data.assignments.filter(a=>a.status!=='completed'&&a.due_date<'2026-12-11').length},
 departments:data.departments.map(x=>({department:x.name,employees:data.employees.filter(e=>e.dept===x.id).length})),asOf:'2026-12-11',source:'fictional sample dataset'});
 if(path==='/import/preview'&&method==='POST'){
  const rows=parseRows(p),map={...mapping(rows),...(p.mapping||{})},report=preview(rows,map),batchId=id('B');
  data.imports.set(batchId,{rows,map,sourceName:p.sourceName||'demo'});
  return json({batchId,rows:rows.length,headers:headers(rows),mapping:map,source:'demo-rules',ready:report.ready,errors:report.issues,warnings:[],sample:report.sample.slice(0,8)});
 }
 const com=path.match(/^\/import\/([^/]+)\/commit$/);if(com&&method==='POST'){
  const batch=data.imports.get(com[1]);if(!batch)return fail('Batch not found',404);
  const rows=batch.rows.map(r=>({...r}));for(const fix of p.corrections||[])Object.assign(rows[fix.index],fix.values);
  const map={...batch.map,...(p.mapping||{})},review=preview(rows,map);if(review.issues.length)return fail('Resolve missing employee data first',422);
  let created=0,updated=0;for(const r of review.sample){let e=data.employees.find(x=>x.code===r.code&&r.code);if(e){Object.assign(e,{name:r.name});updated++;}else{data.employees.push({id:id('E'),code:r.code||id('DEMO-'),name:r.name,dept:r.department||'OPS',role:'employee',isHRAdmin:false,email:r.email||'',status:'active'});created++;}}
  data.imports.delete(com[1]);return json({ok:true,created,updated,unresolvedManagers:[],importBatchId:com[1]});}
 if(path==='/training/courses'&&method==='GET')return json(data.courses);
 if(path==='/training/courses'&&method==='POST'){const c={...p,id:id('C'),status:'draft',created_at:'2026-12-11'};data.courses.unshift(c);return json(c,201);}
 if(path==='/training/demo-templates')return json([{title:'Manufacturing: Quality & Safety',category:'Manufacturing',modality:'classroom',durationMinutes:60},{title:'Marketing: Client Communication',category:'Marketing',modality:'self-paced',durationMinutes:45}]);
 const course=path.match(/^\/training\/courses\/([^/]+)$/);
 if(course){const c=data.courses.find(x=>x.id===course[1]);if(!c)return fail('Course unavailable',404);
  if(method==='GET')return json({...c,modules:data.lessons.filter(x=>x.course_id===c.id)});
  if(method==='PATCH'){Object.assign(c,p);return json(c);}
 }
 const lesson=path.match(/^\/training\/courses\/([^/]+)\/modules$/);
 if(lesson&&method==='POST'){const m={...p,id:id('L'),course_id:lesson[1]};data.lessons.push(m);return json(m,201);}
 if(path==='/training/analytics'){return json({total:data.assignments.length,completed:data.assignments.filter(a=>a.status==='completed').length,overdue:data.assignments.filter(a=>a.status!=='completed'&&a.due_date<'2026-12-11').length,pending_verification:data.assignments.filter(a=>a.status==='submitted').length});}
 if(path==='/training/team-assignments')return json(data.assignments.map(a=>({...a,employee_name:data.employees.find(e=>e.id===a.employee_id)?.name,course_title:data.courses.find(c=>c.id===a.course_id)?.title})));
 if(path==='/training/all-assignments')return json(data.assignments.map(a=>({...a,employee_name:data.employees.find(e=>e.id===a.employee_id)?.name,course_title:data.courses.find(c=>c.id===a.course_id)?.title})));
 if(path.startsWith('/training/assignments')&&method==='GET')return json(data.assignments.filter(x=>x.employee_id==='E0').map(a=>({...a,title:data.courses.find(c=>c.id===a.course_id)?.title})));
 if(path==='/training/assignments'&&method==='POST'){const a={id:id('A'),course_id:p.courseId,employee_id:p.employeeId,assigned_by:'E0',due_date:p.dueDate,status:'assigned',progress:0};data.assignments.push(a);return json(a,201);}
 const verify=path.match(/^\/training\/assignments\/([^/]+)\/verify$/);
 if(verify&&method==='POST'){const a=data.assignments.find(x=>x.id===verify[1]);if(!a)return fail('Not found',404);if(a.status!=='submitted')return fail('Employee must submit first',409);a.status='completed';return json({ok:true,status:'completed'});}
 if(path==='/kpis'){const eid=new URL(uri,location.href).searchParams.get('employeeId')||'E0';return json(data.kpis.filter(k=>k.employee_id===eid));}
 if(path==='/cycles')return json(data.cycles);
 if(path==='/ratings'){const eid=new URL(uri,location.href).searchParams.get('employeeId');return json(data.ratings.filter(x=>x.employee_id===eid));}
 if(path.startsWith('/growth-plans/')){const id=path.split('/')[2];if(method==='GET')return json(data.growth[id]||{goals:'',skills:''});if(method==='PUT'){data.growth[id]=p;return json({ok:true});}}
 if(path==='/checkins'&&method==='POST'){data.checkins.push(p);return json({ok:true});}
 if(path==='/ratings/self'&&method==='POST'){data.ratings.push({...p,employee_id:'E0',status:'awaiting-manager'});return json({ok:true});}
 const manager=path.match(/^\/ratings\/manager\/([^/]+)$/);
 if(manager&&method==='POST'){const e=data.ratings.find(x=>x.employee_id===manager[1]&&x.cycle===p.cycle);if(!e)return fail('Self-review is required first',404);if(e.status!=='awaiting-manager')return fail('Review already completed',409);Object.assign(e,{manager_score:p.managerScore,manager_notes:p.managerNotes,final_score:Math.round((Number(e.self_score)*.4+Number(p.managerScore)*.6)*10)/10,status:'completed'});const m=sampleMom(e);data.moms.push(m);return json({ok:true,finalScore:e.final_score,mom:{id:m.id,status:'draft',autoGenerated:true}});}
 if(path==='/kpis/submissions')return json([]);
 if(path==='/intelligence/settings'&&method==='GET')return json(data.settings);
 if(path==='/intelligence/settings'&&method==='PUT'){data.settings={...data.settings,enabled:p.enabled};return json(data.settings);}
 if(path==='/intelligence/actions')return json(data.actions.filter(x=>x.status==='proposed'));
 if(path==='/intelligence/scan'&&method==='POST'){
  if(!data.settings.enabled)return fail('Automation paused',409);
  const n=data.actions.length;data.actions=[...data.actions,{id:id('ACTION'),action_type:'followup_training',employee_id:'E2',evidence:{course:'Workplace Safety',status:'submitted'},status:'proposed'}];
  return json({found:1,inserted:data.actions.length-n});}
 const action=path.match(/^\/intelligence\/actions\/([^/]+)\/review$/);
 if(action&&method==='POST'){const a=data.actions.find(x=>x.id===action[1]);if(a)a.status=p.decision;return json({id:action[1],status:p.decision});}
 const brief=path.match(/^\/intelligence\/manager-brief\/([^/]+)$/);
 if(brief){const e=data.employees.find(x=>x.id===brief[1]);if(!e)return fail('Employee not found',404);
  const k=data.kpis.filter(x=>x.employee_id===e.id),risks=k.filter(x=>x.actual/x.target<.8).map(x=>({type:'kpi_below_target',kpi:x.title,achievementPercent:Math.round(x.actual/x.target*100)}));
  return json({employee:e,metrics:k,training:[],checkins:[],risks,suggestions:risks.map(x=>'Discuss obstacles affecting '+x.kpi)});}
 return fail('Feature not simulated in public demo. Available in the connected PMS application.',404);
 }catch(e){return fail(e.message||'Demo action could not be completed',422);}
})(window.fetch.bind(window));
})();
