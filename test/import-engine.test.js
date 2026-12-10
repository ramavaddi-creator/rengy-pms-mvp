const test=require('node:test'),assert=require('node:assert/strict');
const {headerMap,parseInput,check,dateValue}=require('../src/services/import-engine');
test('maps messy employee spreadsheets without prescribed template',()=>{
 const columns=['Emp No.','Staff Name','Division','Reporting Head','Mobile','DOJ'];
 const m=headerMap(columns);
 assert.deepEqual({code:m.code,name:m.name,department:m.department,managerName:m.managerName,phone:m.phone,joinDate:m.joinDate},
 {code:'Emp No.',name:'Staff Name',department:'Division',managerName:'Reporting Head',phone:'Mobile',joinDate:'DOJ'});
});
test('previews pasted CSV and consolidates error rows',()=>{
 const rows=parseInput({inputText:'Emp No,Staff Name,Division,Mobile\n101,Asha,Operations,9876543210\n102,,Sales,9876543211'});
 assert.equal(rows.length,2);
 const preview=check(rows,headerMap(Object.keys(rows[0])));
 assert.equal(preview.ready,1);
 assert.equal(preview.errors[0].field,'name');
});
test('accepts email-less employees when code or mobile is present',()=>{
 const rows=[{'Emp No':'ENG-5','Staff Name':'Asha','Mobile':'9876543210'}],m=headerMap(Object.keys(rows[0]));
 const result=check(rows,m);assert.equal(result.errors.length,0);assert.equal(result.ready,1);
});
test('does not silently accept ambiguous dates or duplicates',()=>{
 const rows=[{'Employee ID':'7','Name':'A','DOJ':'05/06/2024'},{'Employee ID':'7','Name':'B','DOJ':'2024-05-12'}],m=headerMap(Object.keys(rows[0]));
 const result=check(rows,m);assert.ok(result.errors.some(x=>x.field==='joinDate'));assert.ok(result.errors.some(x=>x.field==='code'));
});
test('formats unambiguous dates',()=>{assert.equal(dateValue('24/05/2024').value,'2024-05-24');});

test('rejects invalid ISO dates without throwing',()=>{assert.equal(dateValue('2024-13-01').error,'Invalid date');});
