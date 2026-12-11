const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('embedded admin/learner console script parses successfully',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
 const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,1);
 assert.doesNotThrow(()=>new Function(scripts[0]));
 for(const id of ['login','training','import','intel','verifyTable','myTraining','quizPanel','autoActions'])assert.ok(html.includes('id="'+id+'"'),id);
});

test('responsive UI exposes compact mobile cards, accessible controls and branding tab',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
 assert.match(html,/<meta name="viewport" content="width=device-width,initial-scale=1">/);
 assert.match(html,/@media\(max-width:760px\)/);
 assert.match(html,/td::before\{content:attr\(data-label\)/);
 assert.match(html,/button:focus-visible/);
 assert.match(html,/min-height:44px/);
 assert.match(html,/--primary:/);
 for(const id of ['settings','detectBrand','brandPrimary','brandAccent','saveBrand','resetBrand'])
  assert.ok(html.includes('id="'+id+'"'),id);
});
test('public synthetic demo loads a fully local API shim before the main app',()=>{
 const demo=fs.readFileSync(path.join(__dirname,'..','demo','index.html'),'utf8');
 const shim=fs.readFileSync(path.join(__dirname,'..','demo','demo-api.js'),'utf8');
 assert.match(demo,/src="\.\/demo-api\.js"/);
 assert.match(demo,/INTERACTIVE|interactive/i);
 assert.match(demo,/synthetic employee records/i);
 assert.doesNotThrow(()=>new Function(shim));
});

test('neutral PMS wordmark and unified Settings and recurring training controls',()=>{
 const actual=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
 const demo=fs.readFileSync(path.join(__dirname,'..','demo','index.html'),'utf8');
 for(const s of [actual,demo]){
  assert.match(s,/class="pms-logo"/);
  assert.match(s,/class="brand-name">PMS</);
  assert.doesNotMatch(s,/RENGY|Rengy/i);
  for(const id of ['settings','saveSettings','settingsCompany','customFieldList','wfList','wfCreate','wfRunNow','employeeEditor','saveEmployee'])
   assert.ok(s.includes('id="'+id+'"'),id);
 }
});

test('product help is available on both app and demo and links to each screen',()=>{
 const base=fs.readFileSync('public/index.html','utf8'),demo=fs.readFileSync('demo/index.html','utf8');
 const a=fs.readFileSync('public/help.html','utf8'),b=fs.readFileSync('demo/help.html','utf8');
 for(const html of [base,demo]){
  assert.ok(html.includes('href="./help.html"'));
  for(const section of ['employees','training','performance','insights','settings'])
   assert.ok(html.includes('href="./help.html#'+section+'"'),section);
 }
 for(const help of [a,b]){
  assert.ok(help.includes('id="search"'));
  assert.ok(help.includes('id="printManual"'));
  for(const section of ['settings','employees','training','repeat','completion','faq'])
   assert.ok(help.includes('id="'+section+'"'),section);
 }
});

test('AI coaching, evidence, task impact, private uploads and operator controls have visible mobile UI',()=>{
 for(const path of ['public/index.html','demo/index.html']){
  const html=fs.readFileSync(path,'utf8');
  for(const id of ['goalCreate','proofSubmit','proofFileInput','compareBtn','outcomeCreate','myCheckScore',
   'outcomeReview','coachAnalyze','coachConsent','opsRefresh','opsIncidents','wfEventType','lessonMedia',
   'mediaCourse','mediaList','proofRecords','proofAttachments'])
   assert.ok(html.includes('id="'+id+'"'),id+' missing in '+path);
  assert.match(html,/No appraisal or HR action is made automatically/);
 }
 const shim=fs.readFileSync('demo/demo-api.js','utf8');
 for(const endpoint of ['/agent/consent','/ops/health','/learning-evidence/evidence','/evidence-files/status'])
  assert.ok(shim.includes(endpoint),'Demo path '+endpoint+' missing');
});

test('2027 infographic reports and immediate review MoM work on both responsive surfaces',()=>{
 for(const file of ['public/index.html','demo/index.html']){
  const html=fs.readFileSync(file,'utf8');
  for(const id of ['reports','reportYear','reportBasis','reportRefresh','reportDownload','reportCsv',
   'reportChart','reportMetrics','reportInsights','reportDepartments','reviewMomCard','reviewMomState',
   'reviewMomNotes','reviewMomSave','reviewMomApprove','reviewActionAdd','reviewMomAcknowledge','reviewMomDownload'])
   assert.ok(html.includes('id="'+id+'"'),id+' missing in '+file);
  assert.match(html,/A MoM draft is created automatically|MoM draft is created automatically|Completing a manager appraisal immediately creates/);
 }
 const api=fs.readFileSync('demo/demo-api.js','utf8');
 for(const value of ['/reports/annual','/reports/annual.csv','momEmployee=path.match','momActionSubmit=path.match'])
  assert.ok(api.includes(value),'synthetic API '+value+' missing');
});
