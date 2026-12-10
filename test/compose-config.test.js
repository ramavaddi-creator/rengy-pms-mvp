const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs');
test('local demo is bound only to loopback',()=>{
 const config=fs.readFileSync('docker-compose.demo.yml','utf8');
 assert.ok(config.includes('127.0.0.1:4000:4000'));
 assert.ok(config.includes('NODE_ENV: development'));
 assert.ok(config.includes('AI_PROVIDER: rules'));
});
