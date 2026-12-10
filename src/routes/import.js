const express=require('express'),crypto=require('crypto'),db=require('../db/pool');
const {requireAuth,requireRole}=require('../middleware/auth');
const {FIELDS,parseInput,check,suggest}=require('../services/import-engine');
const {checkManager}=require('../services/reporting');
const {emit}=require('../services/employee-events');
const router=express.Router();
router.use(requireAuth,requireRole('admin'));
function goodMapping(m,rows){
 const keys=[...new Set(rows.flatMap(x=>Object.keys(x)))];
 const out={};for(const f of FIELDS)if(typeof m[f]==='string'&&keys.includes(m[f]))out[f]=m[f];
 return out;
}
router.post('/preview',async(req,res,next)=>{
 try{
  const rows=parseInput(req.body),headers=[...new Set(rows.flatMap(x=>Object.keys(x)))];
  if(!rows.length)return res.status(400).json({error:'No employee records found'});
  const sourceName=String(req.body.sourceName||req.body.fileName||'adhoc').slice(0,160);
  const saved=(await db.query('SELECT mapping FROM import_mappings WHERE source_name=$1',[sourceName])).rows[0];
  const suggestion=await suggest(headers,saved&&saved.mapping);
  const mapping=goodMapping({...suggestion.mapping,...(req.body.mapping||{})},rows);
  const report=check(rows,mapping);
  const id=crypto.randomUUID();
  await db.query('INSERT INTO import_batches(id,created_by,source_name,source_rows,field_mapping,report) VALUES($1,$2,$3,$4,$5,$6)',[id,req.user.id,sourceName,JSON.stringify(rows),JSON.stringify(mapping),JSON.stringify({errors:report.errors,warnings:report.warnings})]);
  res.json({batchId:id,rows:rows.length,headers,mapping,source:suggestion.source,ready:report.ready,errors:report.errors,warnings:report.warnings,sample:report.mapped.slice(0,8).map(x=>({...x,_extras:undefined}))});
 }catch(e){if(/Maximum|Supply|File exceeds|Unknown sheet|No employee|Rows must/.test(e.message))return res.status(400).json({error:e.message});next(e);}
});
router.post('/:id/commit',async(req,res,next)=>{
 const client=await db.connect();
 try{
  await client.query('BEGIN');
  const b=(await client.query('SELECT * FROM import_batches WHERE id=$1 FOR UPDATE',[req.params.id])).rows[0];
  if(!b||b.created_by!==req.user.id){await client.query('ROLLBACK');return res.status(404).json({error:'Import batch not found'});}
  if(b.status!=='preview'){await client.query('ROLLBACK');return res.status(409).json({error:'Batch already processed'});}
  const rows=b.source_rows.map(x=>({...x})),patches=Array.isArray(req.body.corrections)?req.body.corrections:[];
  for(const patch of patches){
   if(!Number.isInteger(patch.index)||patch.index<0||patch.index>=rows.length||!patch.values||typeof patch.values!=='object')throw Error('Invalid correction index');
   for(const [key,v] of Object.entries(patch.values))if(Object.prototype.hasOwnProperty.call(rows[patch.index],key)&&typeof v!=='object')rows[patch.index][key]=String(v??'');
  }
  const mapping=goodMapping({...b.field_mapping,...(req.body.mapping||{})},rows);
  const data=check(rows,mapping);
  if(data.errors.length){await client.query('ROLLBACK');return res.status(422).json({error:'Resolve import issues before committing',issues:data.errors,ready:data.ready});}
  const configuredFields=(await client.query('SELECT employee_fields FROM organization_settings WHERE id=1')).rows[0]?.employee_fields||[];
  const cleanKey=v=>String(v||'').toLowerCase().replace(/[^a-z0-9]/g,'');
  const deptRows=(await client.query('SELECT id,name FROM departments')).rows;
  const departments=new Map(deptRows.map(d=>[d.name.toLowerCase(),d.id]));
  let created=0,updated=0;
  const managers=[];
  for(const e of data.mapped){
   let deptId=null;
   if(e.department){
    const label=e.department.toLowerCase();
    deptId=departments.get(label);
    if(!deptId){
     deptId='D'+crypto.randomUUID().replace(/-/g,'').slice(0,12);
     await client.query('INSERT INTO departments(id,name) VALUES($1,$2)',[deptId,e.department]);
     departments.set(label,deptId);
    }
   }
   const matches=(await client.query("SELECT id FROM employees WHERE ($1::text IS NOT NULL AND code=$1) OR ($2::text IS NOT NULL AND lower(email)=$2) OR ($3::text IS NOT NULL AND regexp_replace(coalesce(phone,''),'[^0-9]','','g')=$3) FOR UPDATE",
    [e.code||null,e.email||null,e.phone?e.phone.replace(/\D/g,''):null])).rows;
   if(matches.length>1)throw Error('Conflicting existing employees for '+e.name+'; resolve identity before import');
   let id;
   const attributes={...e._extras};
   for(const f of configuredFields){
    const raw=Object.entries(e._extras).find(([key])=>cleanKey(key)===cleanKey(f.label)||cleanKey(key)===cleanKey(f.key));
    if(!raw||!String(raw[1]||'').trim())continue;
    const value=String(raw[1]).trim();
    if(f.type==='select'&&!(f.options||[]).includes(value))throw Error('Custom field "'+f.label+'" has an invalid option');
    if(f.type==='number'&&!Number.isFinite(Number(value)))throw Error('Custom field "'+f.label+'" needs a number');
    if(f.type==='date'&&!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Custom field "'+f.label+'" needs an ISO date');
    attributes[f.key]=f.type==='number'?Number(value):value;
    delete attributes[raw[0]];
   }
   const fields=[e.name,e.email||null,e.phone||null,deptId,e.designation||null,e.location||null,e.joinDate||null,e.employmentType||null,
    ['employee','manager'].includes((e.role||'').toLowerCase())?e.role.toLowerCase():null,
    false,JSON.stringify(attributes)];
   if(matches.length){
    id=matches[0].id;
    await client.query("UPDATE employees SET name=$2,email=COALESCE($3,email),phone=COALESCE($4,phone),dept_id=COALESCE($5,dept_id),designation=COALESCE($6,designation),location=COALESCE($7,location),join_date=COALESCE($8,join_date),employment_type=COALESCE($9,employment_type),role=COALESCE($10,role),attributes=attributes||$12::jsonb WHERE id=$1",
     [id,...fields]);
    updated++;
   }else{
    id='E-'+crypto.randomUUID();
    const code=e.code||'EMP-'+crypto.randomUUID().replace(/-/g,'').slice(0,10).toUpperCase();
    await client.query('INSERT INTO employees(id,code,name,email,phone,dept_id,designation,location,join_date,employment_type,role,attributes,status) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
     [id,code,fields[0],fields[1],fields[2],fields[3],fields[4],fields[5],fields[6],fields[7],fields[8]||'employee',fields[10],e.status==='exited'?'exited':'active']);
    created++;
    if(e.status!=='exited')await emit(client,id,'onboarding','import:'+b.id+':'+id,e.joinDate||null);
   }
   if(e.managerEmail||e.managerName)managers.push({id,managerEmail:e.managerEmail,managerName:e.managerName});
  }
  const unresolvedManagers=[];
  for(const x of managers){
   const r=x.managerEmail?
    await client.query('SELECT id FROM employees WHERE lower(email)=lower($1)',[x.managerEmail]):
    await client.query('SELECT id FROM employees WHERE lower(name)=lower($1)',[x.managerName]);
   if(r.rows.length===1&&r.rows[0].id!==x.id){
    await checkManager(x.id,r.rows[0].id,client);
    await client.query('UPDATE employees SET manager_id=$1 WHERE id=$2',[r.rows[0].id,x.id]);
   }
   else unresolvedManagers.push(x.id);
  }
  await client.query('UPDATE import_batches SET status=$2,field_mapping=$3,source_rows=$4,imported_count=$5,committed_at=now(),report=$6 WHERE id=$1',
   [b.id,'committed',JSON.stringify(mapping),JSON.stringify(rows),created+updated,JSON.stringify({created,updated,unresolvedManagers})]);
  await client.query('INSERT INTO import_mappings(source_name,mapping,created_by) VALUES($1,$2,$3) ON CONFLICT(source_name) DO UPDATE SET mapping=$2,updated_at=now()', [b.source_name,JSON.stringify(mapping),req.user.id]);
  await client.query('INSERT INTO audit_events(actor_id,action,entity_type,entity_id,metadata) VALUES($1,$2,$3,$4,$5)',[req.user.id,'import.commit','import_batch',b.id,JSON.stringify({created,updated,unresolvedManagerCount:unresolvedManagers.length})]);
  await client.query('COMMIT');
  res.json({ok:true,created,updated,unresolvedManagers,importBatchId:b.id});
 }catch(e){await client.query('ROLLBACK');if(/Invalid correction|Conflicting existing|Custom field/.test(e.message))return res.status(422).json({error:e.message});next(e);}finally{client.release();}
});
router.get('/history',async(req,res,next)=>{
 try{const r=await db.query('SELECT id,source_name,status,imported_count,report,created_at,committed_at FROM import_batches ORDER BY created_at DESC LIMIT 40');res.json(r.rows);}catch(e){next(e);}
});
module.exports=router;
