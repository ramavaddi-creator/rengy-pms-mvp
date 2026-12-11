const test=require('node:test'),assert=require('node:assert/strict'),{spawn}=require('node:child_process');
const PORT=String(4300+process.pid%1000), BASE='http://127.0.0.1:'+PORT;
const root=process.cwd();
let server,token,staffToken,employee;
async function http(path,method='GET',data,auth=token){
 const res=await fetch(BASE+'/api'+path,{method,headers:{'content-type':'application/json',...(auth?{authorization:'Bearer '+auth}:{})},body:data===undefined?undefined:JSON.stringify(data)});
 return {status:res.status,data:await res.json()};
}
test.before(async()=>{
 if(!process.env.INTEGRATION_DATABASE_URL)return;
 server=spawn(process.execPath,['src/server.js'],{cwd:root,env:{...process.env,DATABASE_URL:process.env.INTEGRATION_DATABASE_URL,PORT},stdio:'ignore'});
 for(let i=0;i<40;i++){try{const r=await fetch(BASE+'/api/health');if(r.ok)break;}catch(e){}await new Promise(r=>setTimeout(r,250));}
 const r=await http('/auth/login-password','POST',{email:'admin@pms-demo.example',password:process.env.SEED_DEMO_PASSWORD},null);
 assert.equal(r.status,200,JSON.stringify(r.data));token=r.data.token;
 const list=await http('/employees');
 employee=list.data.find(x=>x.role==='employee');
 const empLogin=await http('/auth/login-password','POST',{email:employee.email,password:process.env.SEED_DEMO_PASSWORD},null);
 assert.equal(empLogin.status,200);staffToken=empLogin.data.token;
});
test.after(()=>{if(server)server.kill();});
test('restricts employee record access',async()=>{
 if(!server)return;
 const r=await http('/employees/E0','GET',undefined,staffToken);assert.equal(r.status,403);
 const directory=await http('/employees/directory','GET',undefined,null);assert.equal(directory.status,401);
 const rating=await http('/ratings?employeeId=E0','GET',undefined,staffToken);assert.equal(rating.status,403);
});
test('old fixed OTP cannot log in',async()=>{
 if(!server)return;
 const a=await http('/auth/request-otp','POST',{contact:'admin@pms-demo.example'},null);assert.equal(a.status,503);
 const b=await http('/auth/verify-otp','POST',{contact:'admin@pms-demo.example',employeeId:'E0',code:'1234'},null);assert.equal(b.status,401);
});
test('stages and commits flexible employee import',async()=>{
 if(!server)return;
 const preview=await http('/import/preview','POST',{sourceName:'integration-test',rows:[{'Emp No.':'TEST-301','Staff Name':'Demo Person','Division':'Demo Ops','Mobile':'9000012345'}]});
 assert.equal(preview.status,200,JSON.stringify(preview.data));assert.equal(preview.data.ready,1);
 const committed=await http('/import/'+preview.data.batchId+'/commit','POST',{});
 assert.equal(committed.status,200,JSON.stringify(committed.data));assert.equal(committed.data.created,1);
 const list=await http('/employees');
 assert.ok(list.data.some(x=>x.code==='TEST-301'));
});
test('supports training catalog, assignments, and governance',async()=>{
 if(!server)return;
 const course=await http('/training/courses','POST',{title:'Demo induction',category:'Operations',modality:'classroom',durationMinutes:30});
 assert.equal(course.status,201,JSON.stringify(course.data));
 const published=await http('/training/courses/'+course.data.id,'PATCH',{status:'published'});assert.equal(published.status,200);
 const assigned=await http('/training/assignments','POST',{courseId:course.data.id,employeeId:employee.id});
 assert.equal(assigned.status,201,JSON.stringify(assigned.data));
 const unauthorized=await http('/training/assignments/'+assigned.data.id+'/progress','PATCH',{progress:100});
 assert.equal(unauthorized.status,403);
 const assessment=await http('/training/courses/'+course.data.id+'/assessment','POST',{questions:[{question:'Which option is correct?',options:['Incorrect','Correct'],answerIndex:1}],passingPercentage:70});
 assert.equal(assessment.status,201,JSON.stringify(assessment.data));
 const visible=await http('/training/courses/'+course.data.id+'/assessment','GET',undefined,staffToken);
 assert.equal(visible.status,200);assert.equal(visible.data.questions[0].answerIndex,undefined);
 const answer=await http('/training/assessments/'+assessment.data.id+'/attempt','POST',{answers:[1]},staffToken);
 assert.equal(answer.status,200,JSON.stringify(answer.data));assert.equal(answer.data.passed,true);
 const completed=await http('/training/assignments/'+assigned.data.id+'/progress','PATCH',{progress:100},staffToken);
 assert.equal(completed.status,200);assert.equal(completed.data.status,'submitted');
 const verified=await http('/training/assignments/'+assigned.data.id+'/verify','POST',{});
 assert.equal(verified.status,200,JSON.stringify(verified.data));
 const mine=await http('/training/assignments?employeeId='+employee.id,'GET',undefined,staffToken);
 assert.equal(mine.status,200);assert.equal(mine.data[0].status,'completed');
});
test('governed intelligence is paused by default and requires authorization',async()=>{
 if(!server)return;
 const initial=await http('/intelligence/scan','POST',{});
 assert.equal(initial.status,409);
 const denied=await http('/intelligence/overview','GET',undefined,staffToken);assert.equal(denied.status,403);
 const enable=await http('/intelligence/settings','PUT',{enabled:true,maxActionsPerRun:5});assert.equal(enable.status,200);
 const scan=await http('/intelligence/scan','POST',{});assert.equal(scan.status,200);
 const stop=await http('/intelligence/settings','PUT',{enabled:false,maxActionsPerRun:5});assert.equal(stop.status,200);
});

test('employee KPI evidence requires manager review before actual changes',async()=>{
 if(!server)return;
 const kpis=await http('/kpis','GET',undefined,staffToken);assert.equal(kpis.status,200);
 const k=kpis.data[0];assert.ok(k&&k.id);
 const proposal=await http('/kpis/'+k.id+'/submissions','POST',{actual:17,evidenceNote:'Demo evidence for completed work'},staffToken);
 assert.equal(proposal.status,201,JSON.stringify(proposal.data));
 const denied=await http('/kpis/'+k.id,'PATCH',{actual:17},staffToken);assert.equal(denied.status,403);
 const reviewed=await http('/kpis/submissions/'+proposal.data.id+'/review','POST',{decision:'approved'});
 assert.equal(reviewed.status,200,JSON.stringify(reviewed.data));
 const observations=await http('/kpis/'+k.id+'/history','GET',undefined,staffToken);
 assert.equal(observations.status,200);assert.equal(Number(observations.data[0].observed_actual),17);
});

test('branding is admin-controlled, persists and can be reset',async()=>{
 if(!server)return;
 const before=await http('/branding');
 assert.equal(before.status,200);
 const denied=await http('/branding','PUT',{brandName:'Sample Factory',primary:'#153C64',accent:'#F2A33A'},staffToken);
 assert.equal(denied.status,403);
 const saved=await http('/branding','PUT',{brandName:'Sample Factory',website:'https://www.example.org',primary:'#153C64',accent:'#F2A33A'});
 assert.equal(saved.status,200,JSON.stringify(saved.data));
 const fetched=await http('/branding');assert.equal(fetched.data.brandName,'Sample Factory');
 assert.equal(fetched.data.primary,'#153C64');
 const unsafe=await http('/branding/inspect','POST',{website:'http://127.0.0.1:4000'});assert.equal(unsafe.status,422);
 const reset=await http('/branding/reset','POST',{});assert.equal(reset.status,200);
 const restored=await http('/branding');assert.equal(restored.data.brandName,'PMS · Performance & Learning');
});

test('one company settings page controls employee field definitions',async()=>{
 if(!server)return;
 const empty=await http('/settings');assert.equal(empty.status,200,JSON.stringify(empty.data));
 const denied=await http('/settings','GET',undefined,staffToken);assert.equal(denied.status,403);
 const settings={...empty.data,companyName:'Example Manufacturing Co',industry:'Manufacturing',
  employeeFields:[{key:'shift',label:'Shift',type:'select',required:false,options:['Day','Night']}],
  training:{defaultDueDays:10,autoAssignEnabled:false},performance:{cycleFrequency:'quarterly',reviewNoticeDays:14}};
 const saved=await http('/settings','PUT',settings);
 assert.equal(saved.status,200,JSON.stringify(saved.data));
 const opts=await http('/employees/form-options');assert.equal(opts.status,200,JSON.stringify(opts.data));
 assert.equal(opts.data.customFields[0].key,'shift');
 const created=await http('/employees','POST',{code:'PMS-DEMO-341',name:'Example Team Member',phone:'9000012388',
  role:'employee',attributes:{shift:'Day'},deptId:opts.data.departments[0].id});
 assert.equal(created.status,201,JSON.stringify(created.data));
 assert.equal(created.data.attributes.shift,'Day');
 const edited=await http('/employees/'+created.data.id,'PATCH',{designation:'Engineer',attributes:{shift:'Night'}});
 assert.equal(edited.status,200,JSON.stringify(edited.data));
 assert.equal(edited.data.attributes.shift,'Night');
 const invalid=await http('/employees','POST',{name:'Other Team Member',code:'PMS-DEMO-342',attributes:{shift:'Morning'}});
 assert.equal(invalid.status,400);
});
test('repeating training does not duplicate employee assignments',async()=>{
 if(!server)return;
 const c=await http('/training/courses','POST',{title:'Routine Safety Refresher',category:'Manufacturing',modality:'classroom'});
 assert.equal(c.status,201,JSON.stringify(c.data));
 const published=await http('/training/courses/'+c.data.id,'PATCH',{status:'published'});
 assert.equal(published.status,200);
 const w=await http('/training-workflows','POST',{name:'Monthly safety refresher',courseId:c.data.id,
  audienceType:'employee',audienceValue:employee.id,frequency:'monthly',startDate:'2026-01-15',dueDays:10,enabled:true});
 assert.equal(w.status,201,JSON.stringify(w.data));
 const p=await http('/training-workflows/'+w.data.id+'/preview');
 assert.equal(p.status,200,JSON.stringify(p.data));
 assert.equal(p.data.eligible,1);assert.equal(p.data.pending,1);
 const first=await http('/training-workflows/run-now','POST',{confirm:true});
 assert.equal(first.status,200,JSON.stringify(first.data));assert.ok(first.data.created>=1);
 const second=await http('/training-workflows/run-now','POST',{confirm:true});
 assert.equal(second.status,200,JSON.stringify(second.data));assert.equal(second.data.created,0);
 const later=await http('/training-workflows/'+w.data.id+'/preview');
 assert.equal(later.data.pending,0);
 const pause=await http('/training-workflows/'+w.data.id,'PATCH',{enabled:false});
 assert.equal(pause.status,200);assert.equal(pause.data.enabled,false);
});

test('manager sees only direct reports in training review queue',async()=>{
 if(!server)return;
 const all=(await http('/employees')).data;
 const target=all.find(x=>x.role==='employee'&&x.managerId);
 assert.ok(target,'Sample employee has a manager');
 const manager=all.find(x=>x.id===target.managerId);
 assert.ok(manager);
 const login=await http('/auth/login-password','POST',{email:manager.email,password:process.env.SEED_DEMO_PASSWORD},null);
 assert.equal(login.status,200,JSON.stringify(login.data));
 const scoped=await http('/training/team-assignments','GET',undefined,login.data.token);
 assert.equal(scoped.status,200,JSON.stringify(scoped.data));
 assert.ok(scoped.data.every(a=>all.some(e=>e.id===a.employee_id&&e.managerId===manager.id)));
 const denied=await http('/training/team-assignments','GET',undefined,staffToken);
 assert.equal(denied.status,403);
 const company=await http('/settings/company','GET',undefined,staffToken);
 assert.equal(company.status,200);
 assert.equal(company.data.companyName,'Example Manufacturing Co');
});

test('explicit HR administrator rights are not inferred from executive department',()=>{
 const {isAdmin}=require('../src/middleware/auth');
 assert.equal(isAdmin({dept:'EXEC',role:'employee',isHRAdmin:false}),false);
 assert.equal(isAdmin({dept:'OPS',role:'manager',isHRAdmin:true}),true);
});
test('organization reporting supports indirect managers and rejects cycles',async()=>{
 if(!server)return;
 const list=(await http('/employees')).data;
 const manager=list.find(x=>x.role==='manager'&&x.email&&!x.isHRAdmin);
 assert.ok(manager,'Sample manager expected');
 const mid=await http('/employees','POST',{name:'Intermediate Manager',code:'PMS-MID-2026',email:'mid-manager@example.invalid',
  role:'manager',deptId:manager.dept,managerId:manager.id});
 assert.equal(mid.status,201,JSON.stringify(mid.data));
 const child=await http('/employees','POST',{name:'Field Team Member',code:'PMS-FIELD-2026',email:'field-member@example.invalid',
  role:'employee',deptId:manager.dept,managerId:mid.data.id});
 assert.equal(child.status,201,JSON.stringify(child.data));
 const login=await http('/auth/login-password','POST',{email:manager.email,password:process.env.SEED_DEMO_PASSWORD},null);
 assert.equal(login.status,200,JSON.stringify(login.data));
 const access=await http('/employees/'+child.data.id,'GET',undefined,login.data.token);
 assert.equal(access.status,200,JSON.stringify(access.data));
 const tree=await http('/employees/org-chart','GET',undefined,login.data.token);
 assert.equal(tree.status,200);assert.ok(tree.data.nodes.some(n=>n.id===child.data.id));
 const cycle=await http('/employees/'+mid.data.id,'PATCH',{managerId:child.data.id});
 assert.equal(cycle.status,400,JSON.stringify(cycle.data));
});
test('approved cascading employee goal is linked to measurable KPI',async()=>{
 if(!server)return;
 const company=await http('/goals','POST',{title:'Increase operational quality',level:'organization',
  cycle:'Q3 FY26',weight:100,target:100,unit:'%'});
 assert.equal(company.status,201,JSON.stringify(company.data));
 const approved=await http('/goals/'+company.data.id+'/approve','POST',{});
 assert.equal(approved.status,200);
 const employee=(await http('/employees')).data.find(e=>e.code==='PMS-FIELD-2026');
 assert.ok(employee);
 const individual=await http('/goals','POST',{title:'Inspect before dispatch',level:'employee',cycle:'Q3 FY26',
  parentId:company.data.id,employeeId:employee.id,departmentId:employee.dept,target:95,weight:30,unit:'%'});
 assert.equal(individual.status,201,JSON.stringify(individual.data));
 const approve=await http('/goals/'+individual.data.id+'/approve','POST',{});
 assert.equal(approve.status,200);
 const kpi=await http('/goals/'+individual.data.id+'/kpis','POST',{title:'Daily inspection compliance',target:95,weight:30,unit:'%'});
 assert.equal(kpi.status,201,JSON.stringify(kpi.data));
 const list=await http('/goals?cycle=Q3%20FY26');
 assert.equal(list.status,200,JSON.stringify(list.data));
 assert.ok(list.data.some(g=>g.id===individual.data.id));
 const comparison=await http('/goals/comparison/'+employee.id+'?previous=Q2%20FY26&current=Q3%20FY26');
 assert.equal(comparison.status,200,JSON.stringify(comparison.data));
 assert.equal(comparison.data.unmatched,1);
});
test('continuous appraisal evidence can update a KPI only after independent approval',async()=>{
 if(!server)return;
 const kpi=(await http('/kpis','GET',undefined,staffToken)).data[0];
 const staged=await http('/learning-evidence/evidence','POST',{
  title:'Verified service ticket outcome',employeeId:employee.id,sourceType:'email_upload',
  description:'Forwarded corporate email reference, pending independent checking',
  metricValue:21,kpiId:kpi.id,sourceReference:'https://example.org/private-example'},staffToken);
 assert.equal(staged.status,201,JSON.stringify(staged.data));
 assert.equal(staged.data.authenticity,'unverified');
 const declined=await http('/learning-evidence/evidence/'+staged.data.id+'/review','POST',{decision:'approved',updateKpi:true},staffToken);
 assert.equal(declined.status,403);
 const reviewed=await http('/learning-evidence/evidence/'+staged.data.id+'/review','POST',{decision:'approved',updateKpi:true});
 assert.equal(reviewed.status,200,JSON.stringify(reviewed.data));assert.equal(reviewed.data.updatedKpi,true);
 const history=await http('/kpis/'+kpi.id+'/history','GET',undefined,staffToken);
 assert.equal(history.status,200);assert.equal(Number(history.data[0].observed_actual),21);
});
test('training outcomes measure baseline to reviewed task results and pre/post checks',async()=>{
 if(!server)return;
 const assignments=(await http('/training/assignments','GET',undefined,staffToken)).data;
 const a=assignments.find(x=>x.title==='Demo induction');assert.ok(a,'Previously assigned sample training is expected');
 const task=await http('/learning-evidence/assignments/'+a.id+'/tasks','POST',{
  title:'Apply new safety checklist',metricName:'Process deviations per shift',metricUnit:'count',
  baseline:20,target:10,direction:'lower'});
 assert.equal(task.status,201,JSON.stringify(task.data));
 const submitted=await http('/learning-evidence/tasks/'+task.data.id+'/submit','POST',{
  actual:12,evidenceNote:'Observed deviations from sampled shift audit'},staffToken);
 assert.equal(submitted.status,200);assert.equal(submitted.data.status,'submitted');
 const approved=await http('/learning-evidence/tasks/'+task.data.id+'/review','POST',{decision:'verified'});
 assert.equal(approved.status,200);assert.equal(approved.data.improvementPercent,40);
 const before=await http('/learning-evidence/assignments/'+a.id+'/learning-checks','POST',{phase:'before',score:54,evidenceNote:'Initial knowledge check'},staffToken);
 const after=await http('/learning-evidence/assignments/'+a.id+'/learning-checks','POST',{phase:'after',score:82,evidenceNote:'Knowledge check after practice'},staffToken);
 assert.equal(before.status,201);assert.equal(after.status,201);
 const verified=await http('/learning-evidence/learning-checks/'+after.data.id+'/verify','POST',{reviewNote:'Reviewed evidence and assessment results'});
 assert.equal(verified.status,200,JSON.stringify(verified.data));
 const impact=await http('/learning-evidence/impact/'+employee.id);
 assert.equal(impact.status,200,JSON.stringify(impact.data));assert.ok(impact.data.verifiedTaskOutcomes.some(t=>t.id===task.data.id));
 const agent=await http('/agent/coach/'+employee.id+'?previous=Q2%20FY26&current=Q3%20FY26');
 assert.equal(agent.status,200,JSON.stringify(agent.data));assert.equal(agent.data.modelUsed,false);
});
test('operator tools expose only safe diagnostic checks',async()=>{
 if(!server)return;
 const denied=await http('/ops/incidents','GET',undefined,staffToken);assert.equal(denied.status,403);
 const health=await http('/ops/health');assert.equal(health.status,200);assert.equal(health.data.database,'healthy');
 const list=await http('/ops/incidents');assert.equal(list.status,200);
 const media=await http('/training-media/status');assert.equal(media.status,200);assert.equal(media.data.enabled,false);
 const upload=await http('/training-media/initiate','POST',{courseId:'C1',fileName:'training.mp4',contentType:'video/mp4',sizeBytes:500});
 assert.equal(upload.status,503);
});

test('native audio, video and text lessons require valid HTTPS media metadata',async()=>{
 if(!server)return;
 const course=await http('/training/courses','POST',{title:'Multimedia workplace procedure',category:'Manufacturing',modality:'blended',certificateValidDays:365});
 assert.equal(course.status,201,JSON.stringify(course.data));
 const audio=await http('/training/courses/'+course.data.id+'/modules','POST',{
  title:'Listen to safety instructions',mediaType:'audio',content:'Review the operating procedure',
  resourceUrl:'https://example.com/training/safety.mp3',transcript:'Report risks immediately.',durationSeconds:90
 });
 assert.equal(audio.status,201,JSON.stringify(audio.data));assert.equal(audio.data.media_type,'audio');
 const video=await http('/training/courses/'+course.data.id+'/modules','POST',{
  title:'Video demonstration',mediaType:'video',content:'Observe the checklist',
  resourceUrl:'https://example.com/training/checklist.mp4',captionUrl:'https://example.com/captions.vtt',
  durationSeconds:120
 });
 assert.equal(video.status,201,JSON.stringify(video.data));assert.equal(video.data.media_type,'video');
 const forbidden=await http('/training/courses/'+course.data.id+'/modules','POST',{
  title:'Unsafe external lesson',mediaType:'video',resourceUrl:'http://example.org/sample.mp4'
 });
 assert.equal(forbidden.status,400);
 const published=await http('/training/courses/'+course.data.id,'PATCH',{status:'published'});
 assert.equal(published.status,200);
 const loaded=await http('/training/courses/'+course.data.id);assert.equal(loaded.status,200);
 assert.deepEqual(loaded.data.modules.map(m=>m.media_type).sort(),['audio','video']);
});
test('event-based induction training assigns once per join event, preserving audit history',async()=>{
 if(!server)return;
 const course=await http('/training/courses','POST',{title:'Example onboarding induction',category:'Induction',modality:'self-paced'});
 assert.equal(course.status,201,JSON.stringify(course.data));
 const published=await http('/training/courses/'+course.data.id,'PATCH',{status:'published'});
 assert.equal(published.status,200);
 const person=await http('/employees','POST',{name:'New Induction Colleague',code:'EVENT-EMP-2026-01',
  email:'new-induction-colleague@example.invalid',role:'employee',deptId:'TEC'});
 assert.equal(person.status,201,JSON.stringify(person.data));
 const rule=await http('/training-workflows','POST',{name:'Automatic induction on joining',courseId:course.data.id,
  audienceType:'employee',audienceValue:person.data.id,frequency:'event',eventType:'onboarding',
  startDate:'2026-01-01',dueDays:7,enabled:true});
 assert.equal(rule.status,201,JSON.stringify(rule.data));
 const prev=await http('/training-workflows/'+rule.data.id+'/preview');
 assert.equal(prev.status,200,JSON.stringify(prev.data));assert.equal(prev.data.eligible,1);
 const first=await http('/training-workflows/run-now','POST',{confirm:true});
 assert.equal(first.status,200,JSON.stringify(first.data));assert.ok(first.data.created>=1);
 const assigned=await http('/training/assignments?employeeId='+person.data.id);
 assert.equal(assigned.status,200);assert.ok(assigned.data.some(a=>a.course_id===course.data.id));
 const again=await http('/training-workflows/run-now','POST',{confirm:true});
 assert.equal(again.status,200,JSON.stringify(again.data));assert.equal(again.data.created,0);
 const paused=await http('/training-workflows/'+rule.data.id,'PATCH',{enabled:false});
 assert.equal(paused.status,200);
});
test('appraisal file upload is refused until private storage and scanning exist',async()=>{
 if(!server)return;
 const status=await http('/evidence-files/status');assert.equal(status.status,200);
 assert.equal(status.data.enabled,false);
 const denied=await http('/evidence-files/initiate','POST',{evidenceId:'demo-unconfigured',fileName:'proof.pdf',
  contentType:'application/pdf',sizeBytes:1000});
 assert.equal(denied.status,503);
});

test('2027 calendar and organization fiscal reports use real-date boundaries and role permissions',async()=>{
 if(!server)return;
 const admin=await http('/reports/annual?year=2027&basis=calendar');
 assert.equal(admin.status,200,JSON.stringify(admin.data));
 assert.equal(admin.data.period.label,'CY2027');
 assert.equal(admin.data.period.start,'2027-01-01');
 assert.equal(admin.data.period.endExclusive,'2028-01-01');
 assert.equal(admin.data.trend.length,12);
 assert.equal(admin.data.summary.trainingAssigned,0,'No fictitious future assignments may appear');
 assert.equal(admin.data.summary.measuredKpis,0,'No fictitious future KPIs may appear');
 assert.equal(admin.data.demo,undefined,'Private API must not return a synthetic demo');
 const fiscal=await http('/reports/annual?year=2027&basis=fiscal');
 assert.equal(fiscal.status,200,JSON.stringify(fiscal.data));
 assert.equal(fiscal.data.period.start,'2027-04-01');
 assert.equal(fiscal.data.period.endExclusive,'2028-04-01');
 const earlier=await http('/reports/annual?year=2026&basis=calendar');
 assert.equal(earlier.status,200,JSON.stringify(earlier.data));
 assert.ok(earlier.data.summary.measuredKpis>0,'Seeded 2026 KPI observations should be reported');
 const denied=await http('/reports/annual?year=2027','GET',undefined,staffToken);
 assert.equal(denied.status,403);
 const invalid=await http('/reports/annual?year=1800');
 assert.equal(invalid.status,400);
 const csv=await fetch(BASE+'/api/reports/annual.csv?year=2027',{headers:{authorization:'Bearer '+token}});
 assert.equal(csv.status,200);
 assert.match(csv.headers.get('content-type'),/text\/csv/);
 const body=await csv.text();assert.match(body,/Department/);
});
test('manager review instantly stores editable MoM but cannot claim an unheld meeting',async()=>{
 if(!server)return;
 const self=await http('/ratings/self','POST',{cycle:'Q3 FY26',selfScore:4,selfNotes:'Working toward defined KPI target'},staffToken);
 assert.equal(self.status,200,JSON.stringify(self.data));
 const completed=await http('/ratings/manager/'+employee.id,'POST',{cycle:'Q3 FY26',managerScore:4,
  managerNotes:'Reviewed documented quality checks and improvement opportunities'});
 assert.equal(completed.status,200,JSON.stringify(completed.data));
 assert.equal(completed.data.mom.autoGenerated,true);
 assert.equal(completed.data.mom.status,'draft');
 const mo=await http('/review-mom/employee/'+employee.id+'?cycle=Q3%20FY26');
 assert.equal(mo.status,200,JSON.stringify(mo.data));
 assert.equal(mo.data.ratingId>0,true);
 assert.equal(mo.data.meetingHeldAt,null,'Rating submission does not prove a meeting');
 assert.equal(mo.data.generated.recordedScores.self,4);
 assert.ok(Array.isArray(mo.data.generated.achievements));
 const employeeHidden=await http('/review-mom/employee/'+employee.id+'?cycle=Q3%20FY26','GET',undefined,staffToken);
 assert.equal(employeeHidden.status,404,'Employee should not view an unapproved manager draft');
 const forbiddenEdit=await http('/review-mom/'+mo.data.id,'PATCH',{meetingNotes:'Fake notes',decisions:[]},staffToken);
 assert.equal(forbiddenEdit.status,403);
 const early=await http('/review-mom/'+mo.data.id+'/approve','POST',{meetingHeldAt:'2026-08-03T10:00:00Z'});
 assert.equal(early.status,400);
 const notes=await http('/review-mom/'+mo.data.id,'PATCH',{meetingNotes:'Manager and employee discussed delivery targets, strengths and areas needing support.',
  decisions:['Validate output again next month']});
 assert.equal(notes.status,200,JSON.stringify(notes.data));
 const task=await http('/review-mom/'+mo.data.id+'/actions','POST',{title:'Verify process compliance next month',
  successMeasure:'At least 90% passed checklist',dueDate:'2027-02-15'});
 assert.equal(task.status,201,JSON.stringify(task.data));
 const approved=await http('/review-mom/'+mo.data.id+'/approve','POST',
  {meetingHeldAt:'2026-09-03T10:00:00Z',confirmMeetingHeld:true});
 assert.equal(approved.status,200,JSON.stringify(approved.data));
 const employeeVisible=await http('/review-mom/'+mo.data.id,'GET',undefined,staffToken);
 assert.equal(employeeVisible.status,200);
 assert.equal(employeeVisible.data.status,'approved');
 assert.equal(employeeVisible.data.actions.length,1);
 const submitted=await http('/review-mom/actions/'+task.data.id+'/submit','POST',
  {evidenceNote:'Monthly inspection result attached in approved company evidence'},staffToken);
 assert.equal(submitted.status,200,JSON.stringify(submitted.data));
 const verified=await http('/review-mom/actions/'+task.data.id+'/verify','POST',{});
 assert.equal(verified.status,200,JSON.stringify(verified.data));
 const ack=await http('/review-mom/'+mo.data.id+'/acknowledge','POST',{response:'Received for review. I have follow-up questions.'},staffToken);
 assert.equal(ack.status,200);assert.equal(ack.data.receiptOnly,true);
 const locked=await http('/review-mom/'+mo.data.id,'PATCH',{meetingNotes:'Change after approval',decisions:[]});
 assert.equal(locked.status,409);
});
