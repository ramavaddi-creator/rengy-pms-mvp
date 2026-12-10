const test=require('node:test'),assert=require('node:assert/strict');
const {presign,config}=require('../src/services/r2-signing');
const env={R2_ACCOUNT_ID:'a'.repeat(32),R2_MEDIA_BUCKET:'pms-training-private',
 R2_ACCESS_KEY_ID:'FAKE_ACCESS_KEY_TEST',R2_SECRET_ACCESS_KEY:'FAKE_SECRET_NOT_FOR_LIVE_USE'};
test('private R2 media PUT and GET presign use scoped credentials and short validity',()=>{
 const options={key:'company/learning/audio/abc123.wav',expires:300,now:new Date('2026-12-11T05:10:00Z'),env};
 const put=presign({...options,method:'PUT'}),url=new URL(put),get=presign({...options,method:'GET'});
 assert.equal(url.hostname,'a'.repeat(32)+'.r2.cloudflarestorage.com');
 assert.equal(url.pathname,'/pms-training-private/company/learning/audio/abc123.wav');
 assert.equal(url.searchParams.get('X-Amz-Expires'),'300');
 assert.match(put,/X-Amz-Signature=[a-f0-9]{64}/);assert.notEqual(put,get);
 assert.doesNotMatch(put,/FAKE_SECRET_NOT_FOR_LIVE_USE/);
 assert.equal(presign({...options,method:'PUT'}),put);
});
test('R2 signer refuses missing credentials, malformed keys, excessive expiry',()=>{
 assert.throws(()=>config({}));
 assert.throws(()=>presign({key:'../secrets',env}));
 assert.throws(()=>presign({key:'valid/file.wav',expires:86400,env}));
});
