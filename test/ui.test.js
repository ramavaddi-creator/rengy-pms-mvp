const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
test('embedded admin/learner console script parses successfully',()=>{
 const html=fs.readFileSync(path.join(__dirname,'..','public','index.html'),'utf8');
 const scripts=[...html.matchAll(/<script\b[^>]*>([\s\S]*?)<\/script>/g)].map(m=>m[1]);
 assert.equal(scripts.length,1);
 assert.doesNotThrow(()=>new Function(scripts[0]));
 for(const id of ['login','training','import','intel','verifyTable','myTraining','quizPanel','autoActions'])assert.ok(html.includes('id="'+id+'"'),id);
});
