const XLSX = require('xlsx');
const pool = require('./pool');

// Generates employee-import-template.xlsx with:
//  - a "Employees" sheet with header row + one example row (to be deleted before real use)
//  - a "Departments (reference)" sheet listing valid department names/codes
async function generateTemplate() {
  const depts = (await pool.query(`SELECT id, name FROM departments WHERE id<>'EXEC' ORDER BY name`)).rows;

  const employeeHeaders = [
    'Name', 'Email', 'Phone', 'Department', 'Role', 'Designation',
    'Location', 'Join Date (YYYY-MM-DD)', 'Employment Type', 'Manager Email', 'HR Admin (yes/no)'
  ];
  const exampleRow = [
    'Priya Sharma', 'priya.sharma@rengy.in', '+91 98765 43210', depts[0]?.name || 'Sales & Channel Partners',
    'employee', 'Senior Executive', 'Hyderabad', '2024-03-15', 'Full-time', 'manager.email@rengy.in', 'no'
  ];
  const notesRow = [
    '<- delete this example row before importing',
    'must be unique', '', 'must match a name on the Departments sheet (or a new one will be created)',
    'employee / manager / ceo', '', '', '', 'Full-time / Contract', 'leave blank if none', 'yes / no'
  ];

  const wb = XLSX.utils.book_new();
  const empSheet = XLSX.utils.aoa_to_sheet([employeeHeaders, notesRow, exampleRow]);
  empSheet['!cols'] = employeeHeaders.map(() => ({ wch: 22 }));
  XLSX.utils.book_append_sheet(wb, empSheet, 'Employees');

  const deptRows = [['Department Name', 'Code'], ...depts.map(d => [d.name, d.id])];
  const deptSheet = XLSX.utils.aoa_to_sheet(deptRows);
  deptSheet['!cols'] = [{ wch: 30 }, { wch: 10 }];
  XLSX.utils.book_append_sheet(wb, deptSheet, 'Departments (reference)');

  XLSX.writeFile(wb, 'employee-import-template.xlsx');
  console.log('Wrote employee-import-template.xlsx');
  console.log(`Reference sheet includes ${depts.length} existing departments. Rows using a new department name will auto-create that department on import.`);
  await pool.end();
}

generateTemplate().catch(err => { console.error(err); process.exit(1); });
