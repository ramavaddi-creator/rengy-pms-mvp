const crypto=require('node:crypto'),db=require('../db/pool');
const TYPES=['onboarding','department_transfer','promotion','certification_expiring'];
async function emit(client,employeeId,type,reference,day=null){
 if(!TYPES.includes(type))throw Error('Invalid employee event type');
 const id=crypto.randomUUID(),date=day||new Date().toISOString().slice(0,10);
 const result=await client.query([
  'INSERT INTO employee_events(id,employee_id,event_type,occurred_on,reference_id) VALUES($1,$2,$3,$4,$5)',
  'ON CONFLICT(employee_id,event_type,reference_id) DO NOTHING RETURNING id'
 ].join(' '),[id,employeeId,type,date,String(reference||id).slice(0,160)]);
 return result.rowCount===1;
}
async function populateUpcomingCertifications(client,today){
 await client.query([
  'INSERT INTO employee_events(id,employee_id,event_type,occurred_on,reference_id)',
  "SELECT ('cert-'||c.id),c.employee_id,'certification_expiring',",
  "(c.expires_at::date - INTERVAL '30 days')::date,c.id",
  'FROM employee_certifications c JOIN employees e ON e.id=c.employee_id',
  "WHERE e.status='active' AND c.expires_at IS NOT NULL",
  "AND c.expires_at::date - INTERVAL '30 days' <= $1::date",
  'ON CONFLICT(employee_id,event_type,reference_id) DO NOTHING'
 ].join(' '),[today]);
}
module.exports={emit,populateUpcomingCertifications,TYPES};
