const crypto=require('node:crypto');
function string(v,max){return String(v??'').trim().slice(0,max);}
function fieldValues(values,definitions,creation=false){
 if(values===undefined)return {};
 if(!values||typeof values!=='object'||Array.isArray(values))throw Error('Custom employee fields must be an object');
 const allowed=new Map(definitions.map(f=>[f.key,f])),out={};
 for(const [key,raw] of Object.entries(values)){
  if(!allowed.has(key))throw Error('Unknown custom field: '+key);
  const field=allowed.get(key),value=raw==null?'':String(raw).trim();
  if(field.required&&value==='')throw Error('Required field missing: '+field.label);
  if(value.length>500)throw Error('Custom field is too long: '+field.label);
  if(field.type==='number'&&value&&(!Number.isFinite(Number(value))||value.length>20))throw Error('Invalid numeric field '+field.label);
  if(field.type==='date'&&value&&!/^\d{4}-\d{2}-\d{2}$/.test(value))throw Error('Invalid date field '+field.label);
  if(field.type==='select'&&value&&!field.options.includes(value))throw Error('Unsupported option for '+field.label);
  out[key]=field.type==='number'&&value!==''?Number(value):value;
 }
 if(creation)for(const f of definitions)if(f.required&&!Object.prototype.hasOwnProperty.call(out,f.key))throw Error('Required field missing: '+f.label);
 return out;
}
function employeeInput(input){
 if(!input||typeof input!=='object')throw Error('Provide employee details');
 const name=string(input.name,160),code=string(input.code,64)||'EMP-'+crypto.randomUUID().slice(0,10).toUpperCase();
 const email=string(input.email,180).toLowerCase(),phone=string(input.phone,30);
 if(name.length<2)throw Error('Employee name is required');
 if(email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))throw Error('Invalid employee email');
 if(!email&&!phone&&!input.code)throw Error('Provide an employee code, email or phone');
 const role=input.role||'employee';
 if(!['employee','manager'].includes(role))throw Error('Select employee or manager role');
 const status=input.status||'active';
 if(!['active','exited'].includes(status))throw Error('Invalid employee status');
 const date=string(input.joinDate,10);
 if(date&&(!/^\d{4}-\d{2}-\d{2}$/.test(date)||Number.isNaN(new Date(date+'T00:00:00Z').getTime())||new Date(date+'T00:00:00Z').toISOString().slice(0,10)!==date))throw Error('Invalid joining date');
 return {name,code,email:email||null,phone:phone||null,
  deptId:string(input.deptId,80)||null,managerId:string(input.managerId,80)||null,
  role,status,designation:string(input.designation,120)||null,
  location:string(input.location,150)||null,joinDate:date||null,
  employmentType:string(input.employmentType,80)||'Full-time'};
}
module.exports={employeeInput,fieldValues};
