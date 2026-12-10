const test=require('node:test'),assert=require('node:assert/strict');
const {problems}=require('../src/services/self-heal');
test('health watchdog warns about unprotected video and AI configurations',()=>{
 const warnings=problems({JWT_SECRET:'x'.repeat(40),NODE_ENV:'production',CORS_ORIGINS:'https://example.org',
  MEDIA_UPLOAD_ENABLED:'true',AI_COACH_ENABLED:'true',AI_PROVIDER:'rules'});
 assert.ok(warnings.some(x=>x.code==='r2-config'));
 assert.ok(warnings.some(x=>x.code==='scanner-config'));
 assert.ok(warnings.some(x=>x.code==='coach-config'));
});
test('health watchdog does not flag a fully disabled optional module',()=>{
 const warnings=problems({JWT_SECRET:'x'.repeat(40),NODE_ENV:'development',MEDIA_UPLOAD_ENABLED:'false',
  EVIDENCE_UPLOAD_ENABLED:'false',AI_COACH_ENABLED:'false'});
 assert.deepEqual(warnings,[]);
});
