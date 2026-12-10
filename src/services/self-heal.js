// Read-only health watchdog with safe incident state recovery. NO code edits, deployments or data rewrites.
const db=require('../db/pool'),incidents=require('./incident-engine');
function problems(env){
 const result=[];
 if(!env.JWT_SECRET||env.JWT_SECRET.length<32)result.push({code:'jwt-secret',category:'app_error',description:'JWT signing configuration invalid',suggested:'Set a strong private JWT_SECRET and restart through an approved deployment.'});
 if(env.NODE_ENV==='production'&&!env.CORS_ORIGINS)result.push({code:'cors',category:'app_error',description:'Approved origin list missing',suggested:'Define explicit company front-end origins.'});
 if(env.AI_COACH_ENABLED==='true'&&(!env.AI_MODEL||!['gemini','openai'].includes(env.AI_PROVIDER)))
  result.push({code:'coach-config',category:'app_error',description:'AI coaching enabled without a supported configured model',suggested:'Disable AI coaching until a reviewed provider and budget are configured.'});
 if(env.MEDIA_UPLOAD_ENABLED==='true'||env.EVIDENCE_UPLOAD_ENABLED==='true'){
  if(!env.R2_ACCOUNT_ID||!env.R2_ACCESS_KEY_ID||!env.R2_SECRET_ACCESS_KEY||!env.R2_MEDIA_BUCKET)
   result.push({code:'r2-config',category:'app_error',description:'Private media storage is enabled without credentials',suggested:'Keep media upload disabled until private storage credentials are configured.'});
  if(!env.MEDIA_SCANNER_WEBHOOK_SECRET||env.MEDIA_SCANNER_WEBHOOK_SECRET.length<32)
   result.push({code:'scanner-config',category:'app_error',description:'Private upload enabled without independent antivirus callback secret',suggested:'Disable private uploads and configure a signed antivirus scanner.'});
 }
 return result;
}
async function scan(env=process.env){
 const warnings=problems(env);
 for(const issue of warnings)await incidents.report(issue.category,issue.code,issue.description,issue.suggested);
 let healthy=false;
 try{
  await db.query('SELECT 1');
  healthy=true;
  // Safe automatic "self repair": only close an infrastructure alarm AFTER a genuine successful DB recheck.
  const r=await db.query("UPDATE system_incidents SET status='resolved',resolved_at=now() WHERE category='db_connection' AND status='open' RETURNING id");
  if(r.rowCount)await db.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [null,'incident.auto-recovered','system_incident','database',JSON.stringify({resolved:r.rowCount,operation:'read-only health recheck'})]);
 }catch(e){await incidents.report('db_connection',e.code||'unavailable','Database connectivity is interrupted');}
 return {database:healthy?'healthy':'unavailable',configurationWarnings:warnings.length,automatedChanges:'incident status only'};
}
let timer;
function start(){
 if(process.env.OPS_MONITOR_ENABLED!=='true')return;
 const minutes=Number(process.env.OPS_MONITOR_INTERVAL_MINUTES||15);
 if(!Number.isInteger(minutes)||minutes<5||minutes>1440)throw Error('OPS_MONITOR_INTERVAL_MINUTES must be 5–1440');
 timer=setInterval(()=>scan().catch(e=>console.error('Ops health watchdog failed:',e.code||e.name)),minutes*60000);
 timer.unref();
 scan().catch(e=>console.error('Ops initial health check failed:',e.code||e.name));
 console.log('PMS health watchdog configured; safe automatic recoveries only');
}
module.exports={start,scan,problems};
