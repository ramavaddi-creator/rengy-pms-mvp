const crypto=require('node:crypto'),db=require('../db/pool');
const FREQ={once:0,daily:-1,weekly:-7,fortnightly:-14,monthly:1,quarterly:3,semiannual:6,annual:12};
function isoDate(value){
 const str=value instanceof Date?value.toISOString().slice(0,10):String(value||'').slice(0,10);
 const date=new Date(str+'T00:00:00.000Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(str)||Number.isNaN(date.getTime())||date.toISOString().slice(0,10)!==str)throw Error('Invalid start date');
 return str;
}
function nextMonth(start,step){
 const base=new Date(isoDate(start)+'T00:00:00Z'),month=base.getUTCMonth()+step;
 const year=base.getUTCFullYear()+Math.floor(month/12),m=((month%12)+12)%12;
 const maxDay=new Date(Date.UTC(year,m+1,0)).getUTCDate();
 const day=Math.min(base.getUTCDate(),maxDay);
 return new Date(Date.UTC(year,m,day)).toISOString().slice(0,10);
}
function cycleDate(start,frequency,today=new Date().toISOString().slice(0,10)){
 const base=isoDate(start),now=isoDate(today);
 if(now<base)return null;
 if(frequency==='once')return base;
 const step=FREQ[frequency];if(!step)throw Error('Unsupported schedule');
 if(step<0){
  const period=Math.abs(step),days=Math.floor((new Date(now+'T00:00:00Z')-new Date(base+'T00:00:00Z'))/86400000);
  return withDays(base,Math.floor(days/period)*period);
 }
 const startYear=Number(base.slice(0,4)),startMonth=Number(base.slice(5,7));
 const nowYear=Number(now.slice(0,4)),nowMonth=Number(now.slice(5,7));
 let index=Math.floor(((nowYear-startYear)*12+(nowMonth-startMonth))/step);
 if(index<0)return null;
 let slot=nextMonth(base,index*step);
 if(slot>now)slot=nextMonth(base,(--index)*step);
 return index<0?null:slot;
}
function dateAtZone(timeZone='UTC',now=new Date()){
 const parts=Object.fromEntries(new Intl.DateTimeFormat('en-GB',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'})
  .formatToParts(now).filter(p=>['year','month','day'].includes(p.type)).map(p=>[p.type,p.value]));
 return parts.year+'-'+parts.month+'-'+parts.day;
}
function withDays(day,n){
 const d=new Date(isoDate(day)+'T00:00:00Z');d.setUTCDate(d.getUTCDate()+n);
 return d.toISOString().slice(0,10);
}
async function audience(client,workflow){
 let sql="SELECT id FROM employees WHERE status='active'",args=[];
 if(workflow.audience_type==='department'){sql+=' AND dept_id=$1';args=[workflow.audience_value];}
 else if(workflow.audience_type==='employee'){sql+=' AND id=$1';args=[workflow.audience_value];}
 else if(workflow.audience_type!=='all')throw Error('Unsupported audience');
 sql+=' ORDER BY id LIMIT 10000';
 return (await client.query(sql,args)).rows;
}
async function eligibleEvents(client,w,today){
 const restrictions=[],args=[w.event_type,isoDate(w.start_date),today];
 if(w.audience_type==='department'){restrictions.push('e.dept_id=$4');args.push(w.audience_value);}
 if(w.audience_type==='employee'){restrictions.push('e.id=$4');args.push(w.audience_value);}
 const sql=[
  'SELECT ev.id,ev.employee_id,ev.occurred_on FROM employee_events ev',
  'JOIN employees e ON e.id=ev.employee_id',
  "WHERE e.status='active' AND ev.event_type=$1 AND ev.occurred_on>=$2::date AND ev.occurred_on<=$3::date",
  ...restrictions.map(s=>'AND '+s),
  'ORDER BY ev.occurred_on,ev.id LIMIT 10000'
 ].join(' ');
 return (await client.query(sql,args)).rows;
}
async function dispatchEvents(client,w,today,actorId,remaining){
 const events=await eligibleEvents(client,w,today);
 const limited=events.slice(0,remaining);
 if(!limited.length)return {created:0,eligible:events.length,periodKey:'event',dueDate:null};
 const uuids=limited.map(()=>crypto.randomUUID()),eids=limited.map(e=>e.employee_id),
  keys=limited.map(e=>'event:'+e.id),dates=limited.map(e=>withDays(e.occurred_on,w.due_days));
 const query=[
  'INSERT INTO training_assignments(id,course_id,employee_id,assigned_by,due_date,status,progress,period_key,workflow_id)',
  "SELECT b.uid,$1,b.employee,$6,b.due,'assigned',0,b.period,$7",
  'FROM unnest($2::text[],$3::text[],$4::text[],$5::date[]) AS b(uid,employee,period,due)',
  'ON CONFLICT(course_id,employee_id,period_key) DO NOTHING RETURNING id'
 ].join(' ');
 const r=await client.query(query,[w.course_id,uuids,eids,keys,dates,actorId||w.created_by,w.id]);
 return {created:r.rowCount,eligible:events.length,periodKey:'event',dueDate:null};
}

async function preview(workflow,today=null){
 if(!today){const row=(await db.query('SELECT timezone FROM organization_settings WHERE id=1')).rows[0];today=dateAtZone(row?.timezone||'UTC');}
 if(workflow.frequency==='event'){
  const events=await eligibleEvents(db,workflow,today);
  const keys=events.map(e=>'event:'+e.id);
  if(!keys.length)return {workflowId:workflow.id,periodKey:'event',dueDate:null,eligible:0,pending:0};
  const existing=(await db.query('SELECT employee_id,period_key FROM training_assignments WHERE course_id=$1 AND period_key=ANY($2::text[])',[workflow.course_id,keys])).rows;
  const done=new Set(existing.map(x=>x.employee_id+'|'+x.period_key));
  return {workflowId:workflow.id,periodKey:'event',dueDate:null,eligible:events.length,
   pending:events.filter(e=>!done.has(e.employee_id+'|event:'+e.id)).length};
 }
 const slot=cycleDate(workflow.start_date,workflow.frequency,today);
 if(!slot)return {workflowId:workflow.id,periodKey:null,dueDate:null,eligible:0,pending:0,reason:'Not yet scheduled'};
 const rows=await audience(db,workflow),periodKey='cycle:'+slot;
 const existing=(await db.query('SELECT employee_id FROM training_assignments WHERE course_id=$1 AND period_key=$2',[workflow.course_id,periodKey])).rows;
 const assigned=new Set(existing.map(x=>x.employee_id));
 return {workflowId:workflow.id,periodKey,dueDate:withDays(slot,workflow.due_days),
  eligible:rows.length,pending:rows.filter(x=>!assigned.has(x.id)).length};
}
async function run({today=null,actorId=null,manual=false,max=4000}={}){
 const client=await db.connect();
 let locked=false;
 try{
  const lock=(await client.query('SELECT pg_try_advisory_lock($1) AS acquired',[8726410])).rows[0];
  if(!lock.acquired)return {status:'busy',created:0,workflows:0};
  locked=true;
  const configRow=(await client.query('SELECT training,timezone FROM organization_settings WHERE id=1')).rows[0]||{};
  const config=configRow.training||{};
  today=today||dateAtZone(configRow.timezone||'UTC');
  if(!manual&&!config.autoAssignEnabled)return {status:'paused',created:0,workflows:0};
  await require('./employee-events').populateUpcomingCertifications(client,today);
  const workflows=(await client.query("SELECT w.* FROM training_workflows w JOIN training_courses c ON c.id=w.course_id WHERE w.enabled=true AND c.status='published' ORDER BY w.created_at LIMIT 1000")).rows;
  let created=0;const details=[];
  for(const w of workflows){
   if(w.frequency==='event'){
    const r=await dispatchEvents(client,w,today,actorId,Math.max(0,max-created));
    created+=r.created;details.push({workflowId:w.id,name:w.name,...r});
    if(created>=max)break;
    continue;
   }
   const slot=cycleDate(w.start_date,w.frequency,today);
   if(!slot)continue;
   const people=await audience(client,w),periodKey='cycle:'+slot,dueDate=withDays(slot,w.due_days);
   let count=0;
   const limited=people.slice(0,Math.max(0,max-created));
   if(limited.length){
    const ids=limited.map(p=>p.id),assignedIds=ids.map(()=>crypto.randomUUID());
    const insert=await client.query([
     'INSERT INTO training_assignments(id,course_id,employee_id,assigned_by,due_date,status,progress,period_key,workflow_id)',
     "SELECT u.uid,$1,u.eid,$4,$5,'assigned',0,$6,$7",
     'FROM unnest($2::text[],$3::text[]) AS u(eid,uid)',
     'ON CONFLICT(course_id,employee_id,period_key) DO NOTHING RETURNING id'
    ].join(' '),[w.course_id,ids,assignedIds,actorId||w.created_by,dueDate,periodKey,w.id]);
    count=insert.rowCount;created+=count;
   }
   details.push({workflowId:w.id,name:w.name,eligible:people.length,created:count,periodKey,dueDate});
   if(created>=max)break;
  }
  await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',
   [actorId,'training.workflow.run','training_workflow','all',JSON.stringify({created,details,manual})]);
  return {status:created>=max?'limit-reached':'ok',created,workflows:details.length,details};
 }finally{
  if(locked)await client.query('SELECT pg_advisory_unlock($1)',[8726410]).catch(()=>{});
  client.release();
 }
}
let timer;
function start(){
 if(process.env.TRAINING_WORKER_ENABLED!=='true')return;
 const minutes=Number(process.env.TRAINING_WORKER_INTERVAL_MINUTES||60);
 if(!Number.isInteger(minutes)||minutes<15||minutes>1440)throw Error('Invalid training worker interval');
 timer=setInterval(()=>run().catch(e=>{
  console.error('Training workflow run failed:',e.message);
  require('./incident-engine').report('training_worker',e.code||'schedule_error','Training recurrence worker failed; no training completion changed').catch(()=>{});
 }),minutes*60000);
 timer.unref();
 console.log('Training recurrence monitor ready (config pause is respected)');
}
module.exports={cycleDate,isoDate,nextMonth,withDays,dateAtZone,preview,run,start};
