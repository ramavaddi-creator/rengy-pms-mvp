const test=require('node:test'),assert=require('node:assert/strict'),crypto=require('node:crypto');
const {verify}=require('../src/routes/integrations');
test('official-system evidence requires a valid HMAC and fresh timestamp',()=>{
 const raw=Buffer.from('{"sourceSystem":"crm"}'),secret='unique-connector-test-secret-minimum-32-chars';
 const ts='1796940000',clock=1796940000000;
 const sig='sha256='+crypto.createHmac('sha256',secret).update(ts+'.').update(raw).digest('hex');
 assert.equal(verify(ts,sig,raw,secret,clock),true);
 assert.equal(verify(ts,sig,Buffer.from('{}'),secret,clock),false);
 assert.equal(verify(ts,sig,raw,secret,clock+300001),false);
 assert.equal(verify(ts,'sha256='+'0'.repeat(64),raw,secret,clock),false);
});
