const test=require('node:test'),assert=require('node:assert/strict');
const {inferMapping}=require('../src/services/model-mapping');
test('rule-only mode requires no credentials and makes no external calls',async()=>{
 const old=process.env.AI_PROVIDER;process.env.AI_PROVIDER='rules';
 const actual=await inferMapping(['Staff Name'],['name']);
 assert.equal(actual.source,'rules');assert.deepEqual(actual.mapping,{});
 if(old===undefined)delete process.env.AI_PROVIDER;else process.env.AI_PROVIDER=old;
});
test('optional mapping provider receives column names but no employee record values',async()=>{
 const original=global.fetch,oldProvider=process.env.AI_PROVIDER,oldToken=process.env.AI_MAPPING_TOKEN,oldEndpoint=process.env.AI_MAPPING_ENDPOINT;
 try{
  process.env.AI_PROVIDER='external';process.env.AI_MAPPING_ENDPOINT='https://mock.test/mapping';process.env.AI_MAPPING_TOKEN='test-key';
  global.fetch=async(url,options)=>{
   const sent=JSON.parse(options.body);
   assert.deepEqual(sent.headers,['Staff Name','Mobile']);
   assert.equal(JSON.stringify(sent).includes('Actual Person'),false);
   return {ok:true,json:async()=>({mapping:{name:'Staff Name',phone:'Mobile'}})};
  };
  const r=await inferMapping(['Staff Name','Mobile'],['name','phone']);
  assert.equal(r.mapping.name,'Staff Name');
 }finally{
  global.fetch=original;
  if(oldProvider===undefined)delete process.env.AI_PROVIDER;else process.env.AI_PROVIDER=oldProvider;
  if(oldToken===undefined)delete process.env.AI_MAPPING_TOKEN;else process.env.AI_MAPPING_TOKEN=oldToken;
  if(oldEndpoint===undefined)delete process.env.AI_MAPPING_ENDPOINT;else process.env.AI_MAPPING_ENDPOINT=oldEndpoint;
 }
});
