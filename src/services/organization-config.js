const DEFAULT={
 companyName:'Your organization',website:'',industry:'',contactEmail:'',contactPhone:'',
 address:'',timezone:'Asia/Kolkata',fiscalStartMonth:4,employeeFields:[],
 performance:{cycleFrequency:'quarterly',reviewNoticeDays:14},
 training:{defaultDueDays:14,autoAssignEnabled:false}
};
const TYPES=['text','number','date','select'];
function trim(v,max=200){return String(v??'').trim().slice(0,max);}
function validate(input={}){
 const companyName=trim(input.companyName,120)||'Your organization';
 const website=trim(input.website,350);
 if(website){let u;try{u=new URL(website);}catch(e){throw Error('Enter a complete company website URL');}
  if(!['https:','http:'].includes(u.protocol))throw Error('Website must start with https:// or http://');}
 const email=trim(input.contactEmail,160);
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Invalid company email');
 const tz=trim(input.timezone,60)||DEFAULT.timezone;
 try{new Intl.DateTimeFormat('en-US',{timeZone:tz});}catch(e){throw Error('Invalid timezone');}
 const fiscal=Number(input.fiscalStartMonth??4);
 if(!Number.isInteger(fiscal)||fiscal<1||fiscal>12)throw Error('Fiscal start month must be 1–12');
 const fields=input.employeeFields??[];
 if(!Array.isArray(fields)||fields.length>20)throw Error('Use at most 20 employee custom fields');
 const normalized=[],keys=new Set();
 for(const field of fields){
  const key=trim(field.key,35).toLowerCase(),label=trim(field.label,70);
  const type=trim(field.type||'text');
  if(!/^[a-z][a-z0-9_]{1,34}$/.test(key)||['name','email','phone','role','id','password','manager_id'].includes(key))throw Error('Invalid custom field key: '+key);
  if(keys.has(key))throw Error('Duplicate custom field: '+key);
  if(!label||!TYPES.includes(type))throw Error('Invalid custom field definition');
  const options=type==='select'?(Array.isArray(field.options)?field.options:[]).map(x=>trim(x,80)).filter(Boolean).slice(0,30):[];
  if(type==='select'&&options.length<2)throw Error('Select field needs at least two options');
  normalized.push({key,label,type,required:field.required===true,options});keys.add(key);
 }
 const frequency=trim(input.performance?.cycleFrequency||DEFAULT.performance.cycleFrequency);
 if(!['monthly','quarterly','half-yearly','annual'].includes(frequency))throw Error('Invalid review cycle frequency');
 const reviewDays=Number(input.performance?.reviewNoticeDays??14),dueDays=Number(input.training?.defaultDueDays??14);
 if(!Number.isInteger(reviewDays)||reviewDays<0||reviewDays>90)throw Error('Review notice must be 0–90 days');
 if(!Number.isInteger(dueDays)||dueDays<0||dueDays>365)throw Error('Training due days must be 0–365');
 return {
  companyName,website,industry:trim(input.industry,100),
  contactEmail:email,contactPhone:trim(input.contactPhone,40),address:trim(input.address,500),
  timezone:tz,fiscalStartMonth:fiscal,employeeFields:normalized,
  performance:{cycleFrequency:frequency,reviewNoticeDays:reviewDays},
  training:{defaultDueDays:dueDays,autoAssignEnabled:input.training?.autoAssignEnabled===true}
 };
}
function dbToApi(r){
 if(!r)return structuredClone(DEFAULT);
 return {companyName:r.company_name,website:r.website,industry:r.industry,contactEmail:r.contact_email,
  contactPhone:r.contact_phone,address:r.address,timezone:r.timezone,fiscalStartMonth:r.fiscal_start_month,
  employeeFields:r.employee_fields,performance:r.performance,training:r.training,updatedAt:r.updated_at};
}
module.exports={DEFAULT,validate,dbToApi};
