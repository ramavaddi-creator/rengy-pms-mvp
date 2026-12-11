const test=require('node:test'),assert=require('node:assert/strict');
const {period}=require('../src/services/report-insights');
const {summarizeReview,attainment}=require('../src/services/review-mom');
test('2027 reporting supports calendar and configurable fiscal windows',()=>{
 const cal=period(2027,'calendar',4),fiscal=period(2027,'fiscal',4);
 assert.equal(cal.start,'2027-01-01');assert.equal(cal.endExclusive,'2028-01-01');
 assert.equal(fiscal.start,'2027-04-01');assert.equal(fiscal.endExclusive,'2028-04-01');
 assert.equal(fiscal.months[11],'2028-03');
 assert.throws(()=>period(1999));assert.throws(()=>period(2027,'unknown'));
});
test('review MoM draft draws only recorded facts and never fabricates a meeting',()=>{
 const r=summarizeReview({
 rating:{cycle:'Q3 FY26',self_score:3,manager_score:4,final_score:3.6},
 kpis:[{title:'Quality pass rate',target:100,actual:95,unit:'%',lower_better:false},
  {title:'Faults per day',target:5,actual:3,unit:'count',lower_better:true}],
 evidence:[{title:'Verified audit record',source_type:'metric',reviewed_at:'2026-11-10'}],
 tasks:[{title:'Line check',baseline:20,target:10,actual:14,metric_unit:'defects'}]
 });
 assert.equal(attainment({target:5,actual:3,lower_better:true}),166.7);
 assert.equal(r.recordedScores.final,3.6);
 assert.equal(r.achievements.length,1);
 assert.equal(r.improvementAreas.length,1);
 assert.equal(r.approvedEvidence.length,1);
 assert.match(r.notice,/DRAFT ONLY/);
 assert.ok(!('meetingHeldAt' in r));
 assert.ok(!('decisions' in r));
});
