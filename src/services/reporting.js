const db=require('../db/pool');
// Direct and indirect reporting relationships; cycle-resistant recursion with bounded depth.
async function reportsTo(employeeId,managerId,client=db){
 if(!employeeId||!managerId||employeeId===managerId)return false;
 const sql=[
 'WITH RECURSIVE chain AS (',
 ' SELECT id,manager_id,ARRAY[id]::text[] AS seen,0 AS depth',
 ' FROM employees WHERE id=$1 AND status=\'active\'',
 ' UNION ALL',
 ' SELECT e.id,e.manager_id,chain.seen||e.id,chain.depth+1',
 ' FROM employees e JOIN chain ON e.id=chain.manager_id',
 ' WHERE chain.depth<24 AND NOT e.id=ANY(chain.seen) AND e.status=\'active\'',
 ') SELECT 1 FROM chain WHERE manager_id=$2 LIMIT 1'
 ].join(' ');
 return (await client.query(sql,[employeeId,managerId])).rowCount>0;
}
async function checkManager(employeeId,managerId,client=db){
 if(!managerId)return true;
 if(employeeId===managerId)throw Error('An employee cannot report to themselves');
 const current=await client.query('SELECT id,status,role,is_hr_admin FROM employees WHERE id=$1',[managerId]);
 if(!current.rowCount||current.rows[0].status!=='active')throw Error('Manager must be an active employee');
 if(!['manager','ceo'].includes(current.rows[0].role)&&current.rows[0].is_hr_admin!==true)
  throw Error('Reporting manager must have a manager or authorized HR role');
 if(employeeId&&await reportsTo(managerId,employeeId,client))throw Error('Circular reporting hierarchy is not allowed');
 return true;
}
async function descendants(managerId,client=db){
 const sql=[
 'WITH RECURSIVE team AS (',
 ' SELECT id,name,manager_id,dept_id,role,0 AS depth,ARRAY[id]::text[] AS seen',
 ' FROM employees WHERE manager_id=$1 AND status=\'active\'',
 ' UNION ALL',
 ' SELECT e.id,e.name,e.manager_id,e.dept_id,e.role,t.depth+1,t.seen||e.id',
 ' FROM employees e JOIN team t ON e.manager_id=t.id',
 ' WHERE e.status=\'active\' AND t.depth<24 AND NOT e.id=ANY(t.seen)',
 ') SELECT id,name,manager_id,dept_id,role,depth FROM team ORDER BY depth,name LIMIT 2500'
 ].join(' ');
 return (await client.query(sql,[managerId])).rows;
}
module.exports={reportsTo,checkManager,descendants};
