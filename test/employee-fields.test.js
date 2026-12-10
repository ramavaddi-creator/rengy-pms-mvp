const test=require('node:test'),assert=require('node:assert/strict');
const {employeeInput,fieldValues}=require('../src/services/employee-fields');
test('validates employee fields without inventing login credentials',()=>{
 const r=employeeInput({name:'Sample Employee',phone:'9876543210',role:'employee'});
 assert.match(r.code,/^EMP-/);assert.equal(r.email,null);assert.equal(r.phone,'9876543210');
 assert.throws(()=>employeeInput({name:'S',email:'invalid'}));
 assert.throws(()=>employeeInput({name:'Sample',role:'ceo',email:'a@example.com'}));
});
test('custom fields are typed and validated against company configuration',()=>{
 const defs=[{key:'shift',label:'Shift',type:'select',required:true,options:['Day','Night']},{key:'experience',label:'Experience',type:'number',required:false,options:[]}];
 assert.deepEqual(fieldValues({shift:'Day',experience:'5'},defs,true),{shift:'Day',experience:5});
 assert.throws(()=>fieldValues({shift:'Weekend'},defs,true));
 assert.throws(()=>fieldValues({experience:5},defs,true));
 assert.throws(()=>fieldValues({password:'X'},defs));
});
