const fs=require('node:fs'),path=require('node:path'),db=require('./pool');
// Transactional per-file migrations with an advisory lock and version ledger.
async function migrate(){
 const files=[path.join(__dirname,'schema.sql')],dir=path.join(__dirname,'migrations');
 if(fs.existsSync(dir))files.push(...fs.readdirSync(dir).filter(f=>f.endsWith('.sql')).sort().map(f=>path.join(dir,f)));
 const client=await db.connect();
 try{
  await client.query('SELECT pg_advisory_lock($1)',[6423981]);
  await client.query('CREATE TABLE IF NOT EXISTS schema_migrations(filename TEXT PRIMARY KEY,applied_at TIMESTAMPTZ NOT NULL DEFAULT now())');
  for(const file of files){
   const name=path.basename(file),exists=(await client.query('SELECT 1 FROM schema_migrations WHERE filename=$1',[name])).rowCount;
   if(exists)continue;
   await client.query('BEGIN');
   try{
    let index=0;
    for(const stmt of fs.readFileSync(file,'utf8').split(/;\s*\n/).map(s=>s.trim()).filter(Boolean)){
     index++;
     await client.query('SAVEPOINT migration_statement');
     try{await client.query(stmt);await client.query('RELEASE SAVEPOINT migration_statement');}
     catch(e){
      await client.query('ROLLBACK TO SAVEPOINT migration_statement');
      await client.query('RELEASE SAVEPOINT migration_statement');
      if(!['42710','42P07'].includes(e.code))throw Error('Migration '+name+' statement '+index+' failed: '+e.message);
     }
    }
    await client.query('INSERT INTO schema_migrations(filename) VALUES($1)',[name]);
    await client.query('COMMIT');
   }catch(e){await client.query('ROLLBACK');throw e;}
  }
  console.log('Versioned migrations completed.');
 }finally{
  await client.query('SELECT pg_advisory_unlock($1)',[6423981]).catch(()=>{});
  client.release();
 }
}
module.exports=migrate;
if(require.main===module)migrate().then(()=>db.end()).catch(e=>{console.error(e);process.exit(1);});
