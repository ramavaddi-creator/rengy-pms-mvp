const crypto=require('node:crypto'),db=require('../db/pool');
const fingerprint=(category,code)=>crypto.createHash('sha256').update(category+'|'+code).digest('hex');
const known={
 db_connection:'Database connection unavailable. Inspect database status, connection limits and credentials; restart the worker only after infrastructure is healthy.',
 training_worker:'Check course/workflow configuration and worker logs. Only retry an idempotent assignment scan.',
 app_error:'Inspect application logs and the failing endpoint. Apply reviewed code changes through CI and deployment.',
 health_check:'Check database connectivity and dependent services.'
};
async function report(category,errorCode,description,override){
 const code=String(errorCode||'unknown').slice(0,120),f=fingerprint(category,code);
 const short=String(description||'Service health issue').slice(0,320);
 const fix=String(override||known[category]||'Review diagnostic evidence and route to engineering.').slice(0,1000);
 try{
  const r=await db.query([
   'INSERT INTO system_incidents(id,fingerprint,category,severity,description,last_error,suggested_fix)',
   'VALUES($1,$2,$3,$4,$5,$6,$7)',
   "ON CONFLICT(fingerprint) DO UPDATE SET event_count=system_incidents.event_count+1,last_seen=now(),",
   "status='open',last_error=EXCLUDED.last_error RETURNING id"
  ].join(' '),[crypto.randomUUID(),f,category,category==='db_connection'?'critical':'warning',short,code,fix]);
  return r.rows[0].id;
 }catch(e){console.error('Incident recorder unavailable:',String(e.code||e.name).slice(0,25));return null;}
}
async function health(){
 try{await db.query('SELECT 1');return {database:'healthy',checkedAt:new Date().toISOString()};}
 catch(e){await report('db_connection',e.code||'unavailable','Database health check failed');return {database:'unavailable',checkedAt:new Date().toISOString()};}
}
async function safeRepair(id,actorId){
 const r=(await db.query('SELECT * FROM system_incidents WHERE id=$1',[id])).rows[0];
 if(!r)return {status:404,message:'Incident not found'};
 if(!['db_connection','health_check'].includes(r.category))return {status:422,message:'No safe automatic repair exists. Engineer must review.'};
 const h=await health();
 if(h.database!=='healthy')return {status:409,message:'Database remains unhealthy. No changes made.'};
 await db.query("UPDATE system_incidents SET status='resolved',resolved_at=now(),approved_by=$1 WHERE id=$2",[actorId,id]);
 await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
  [actorId,'incident.safe-recheck','system_incident',id,JSON.stringify({result:'healthy'})]);
 return {status:200,message:'Database rechecked successfully; incident marked resolved. No code or employee data changed.'};
}
module.exports={report,health,safeRepair};
