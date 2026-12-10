const XLSX=require('xlsx');
const FIELDS=['code','name','email','phone','department','managerEmail','managerName','role','isHRAdmin','designation','location','joinDate','employmentType','status'];
const WORDS={
 code:['employeecode','empcode','employeeno','empno','employeeid','staffid','staffcode','staffno','personnelnumber','associateid'],
 name:['name','fullname','employeename','staffname','stafffullname','associatename','personname'],
 email:['email','emailaddress','mailid','emailid','workemail','officialemail'],
 phone:['phone','mobile','mobilenumber','contact','contactnumber','phonenumber','cellphone'],
 department:['department','dept','deptname','division','team','businessunit','function'],
 managerEmail:['manageremail','reportingmanageremail','supervisoremail','reportstoemail'],
 managerName:['manager','managername','reportingmanager','reportinghead','supervisor','supervisorname','reportsto','teamlead'],
 role:['role','accessrole','systemrole'],
 isHRAdmin:['hradmin','isadmin','hradminyesno'],
 designation:['designation','jobtitle','jobrole','position','title'],
 location:['location','worklocation','city','site','branch'],
 joinDate:['doj','dateofjoining','joiningdate','hiredate','startdate','joinedon'],
 employmentType:['employmenttype','workertype','employeetype','contracttype'],
 status:['status','employeestatus']
};
function canon(x){return String(x||'').normalize('NFKD').toLowerCase().replace(/[^a-z0-9]/g,'');}
function headerMap(headers){
 const out={},used=new Set();
 for(const field of FIELDS){
  let best=null,score=0;
  for(const h of headers){
   if(used.has(h))continue;
   const key=canon(h),syn=WORDS[field]||[];
   const s=syn.includes(key)?100:(key===canon(field)?95:0);
   if(s>score){score=s;best=h;}
  }
  if(best&&score>=90){out[field]=best;used.add(best);}
 }
 return out;
}
function parseInput(input){
 if(Array.isArray(input.rows)){
  if(input.rows.length>3000)throw Error('Maximum 3000 rows per import');
  if(!input.rows.every(x=>x&&typeof x==='object'&&!Array.isArray(x)))throw Error('Rows must be objects');
  return input.rows;
 }
 let wb;
 if(input.contentBase64){
  const raw=Buffer.from(input.contentBase64,'base64');
  if(raw.length>8*1024*1024)throw Error('File exceeds 8 MB');
  wb=XLSX.read(raw,{type:'buffer',cellDates:true});
 }else if(typeof input.inputText==='string'&&input.inputText.trim()){
  if(input.inputText.length>1024*1024)throw Error('Pasted text too large');
  wb=XLSX.read(input.inputText,{type:'string'});
 }else throw Error('Supply rows, Excel/CSV base64, or pasted CSV/TSV');
 const sheets=input.sheetName?[input.sheetName]:wb.SheetNames.filter(n=>/employee|staff|people|master/i.test(n));
 const selected=sheets.length?sheets:[wb.SheetNames[0]];
 let rows=[];
 for(const sheet of selected){
  if(!wb.Sheets[sheet])throw Error('Unknown sheet: '+sheet);
  rows=rows.concat(XLSX.utils.sheet_to_json(wb.Sheets[sheet],{defval:'',raw:false}).filter(row=>Object.values(row).some(v=>String(v).trim())));
 }
 if(rows.length>3000)throw Error('Maximum 3000 employee rows');
 return rows;
}
function clean(v){return v==null?'':String(v).trim();}
function dateValue(v){
 const s=clean(v);if(!s)return {value:null};
 if(/^\d{4}-\d{2}-\d{2}$/.test(s)){
  const d=new Date(s+'T00:00:00Z');
  return !Number.isNaN(d.getTime())&&d.toISOString().slice(0,10)===s?{value:s}:{error:'Invalid date'};
 }
 const m=s.match(/^(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})$/);
 if(!m)return {error:'Use YYYY-MM-DD or DD/MM/YYYY'};
 const a=Number(m[1]),b=Number(m[2]),y=Number(m[3]);
 if(a<=12&&b<=12&&a!==b)return {error:'Ambiguous date; use YYYY-MM-DD'};
 const day=a,month=b,iso=y+'-'+String(month).padStart(2,'0')+'-'+String(day).padStart(2,'0');
 const normalized=new Date(iso+'T00:00:00Z');
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso)||Number.isNaN(normalized.getTime())||normalized.toISOString().slice(0,10)!==iso)return {error:'Invalid date'};
 return {value:iso};
}
function check(rows,mapping){
 const errors=[],warnings=[],mapped=[],seen={code:new Map(),email:new Map(),phone:new Map()};
 for(let i=0;i<rows.length;i++){
  const raw=rows[i],obj={};
  for(const f of FIELDS)if(mapping[f]&&Object.prototype.hasOwnProperty.call(raw,mapping[f]))obj[f]=clean(raw[mapping[f]]);
  if(!obj.name)errors.push({row:i+1,field:'name',message:'Employee name required'});
  if(!obj.code&&!obj.email&&!obj.phone)errors.push({row:i+1,field:'identifier',message:'Provide employee code, email, or mobile'});
  if(obj.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(obj.email))errors.push({row:i+1,field:'email',message:'Invalid email'});
  if(obj.email)obj.email=obj.email.toLowerCase();
  if(obj.phone){const digits=obj.phone.replace(/\D/g,'');if(digits.length<10||digits.length>15)warnings.push({row:i+1,field:'phone',message:'Check phone number'});}
  if(obj.role&&!['employee','manager','ceo'].includes(obj.role.toLowerCase()))warnings.push({row:i+1,field:'role',message:'Unknown role; will use employee'});
  if(obj.joinDate){const d=dateValue(obj.joinDate);if(d.error)errors.push({row:i+1,field:'joinDate',message:d.error});else obj.joinDate=d.value;}
  for(const f of ['code','email','phone'])if(obj[f]){
   const key=f==='phone'?obj[f].replace(/\D/g,''):obj[f].toLowerCase();
   if(seen[f].has(key))errors.push({row:i+1,field:f,message:'Duplicate with row '+seen[f].get(key)});
   else seen[f].set(key,i+1);
  }
  obj._extras={};
  for(const [key,value] of Object.entries(raw)){
   if(!Object.values(mapping).includes(key)&&clean(value))obj._extras[key]=clean(value);
  }
  mapped.push(obj);
 }
 return {mapped,errors,warnings,ready:rows.length-new Set(errors.map(e=>e.row)).size};
}
async function suggest(headers,existing){
 const base={...headerMap(headers),...(existing||{})};
 if(!process.env.AI_MAPPING_ENDPOINT||!process.env.AI_MAPPING_TOKEN)return {mapping:base,source:'rules'};
 try{
  // Only header names, never employee rows, are transmitted to a mapping provider.
  const rsp=await fetch(process.env.AI_MAPPING_ENDPOINT,{method:'POST',headers:{'content-type':'application/json',authorization:'Bearer '+process.env.AI_MAPPING_TOKEN},body:JSON.stringify({headers,fields:FIELDS,task:'Return a JSON object named mapping mapping standard field names to supplied headers only.'}),signal:AbortSignal.timeout(6000)});
  if(!rsp.ok)throw Error('Mapping provider unavailable');
  const json=await rsp.json(),ai=json.mapping||{};
  for(const [field,header] of Object.entries(ai))if(FIELDS.includes(field)&&headers.includes(header)&&(!base[field]||base[field]===header))base[field]=header;
  return {mapping:base,source:'ai-assisted'};
 }catch(e){return {mapping:base,source:'rules-fallback'};}
}
module.exports={FIELDS,headerMap,parseInput,check,suggest,dateValue};
