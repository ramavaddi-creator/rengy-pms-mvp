const fs=require('fs'),path=require('path'),pool=require('./pool');
async function migrate(){
 const files=[path.join(__dirname,'schema.sql')],dir=path.join(__dirname,'migrations');
 if(fs.existsSync(dir))files.push(...fs.readdirSync(dir).filter(x=>x.endsWith('.sql')).sort().map(x=>path.join(dir,x)));
 for(const file of files){
  for(const stmt of fs.readFileSync(file,'utf8').split(/;\s*\n/).map(s=>s.trim()).filter(Boolean)){
   try{await pool.query(stmt);}
   catch(e){if(['42710','42P07'].includes(e.code))continue;console.error('Migration failed:',path.basename(file),e.message);throw e;}
  }
 }
 console.log('Migration complete.');
}
module.exports=migrate;
if(require.main===module)migrate().then(()=>pool.end()).catch(e=>{console.error(e);process.exit(1);});
