const XLSX = require('xlsx');
const bcrypt = require('bcryptjs');
const pool = require('./pool');

const DEFAULT_PASSWORD = 'Welcome@Rengy2026'; // everyone imported shares this until they change it
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function slugCode(name, existingCodes) {
  let base = name.replace(/[^a-zA-Z]/g, '').toUpperCase().slice(0, 3) || 'DEP';
  let code = base;
  let n = 1;
  while (existingCodes.has(code)) { code = base + n; n++; }
  existingCodes.add(code);
  return code;
}

async function importEmployees(filePath) {
  if (!filePath) {
    console.error('Usage: npm run import:employees -- path/to/file.xlsx');
    process.exit(1);
  }
  const wb = XLSX.readFile(filePath);
  const sheetName = wb.SheetNames.find(n => n.toLowerCase().includes('employee')) || wb.SheetNames[0];
  const rows = XLSX.utils.sheet_to_json(wb.Sheets[sheetName], { defval: '' });

  const client = await pool.connect();
  try {
    // Load existing departments so we can match by name or auto-create new ones.
    const deptRows = (await client.query(`SELECT id, name FROM departments`)).rows;
    const deptByName = new Map(deptRows.map(d => [d.name.trim().toLowerCase(), d.id]));
    const existingCodes = new Set(deptRows.map(d => d.id));

    // Figure out the next numeric suffix to use for new employee codes.
    const maxCodeRow = (await client.query(
      `SELECT code FROM employees WHERE code ~ 'RNG-[0-9]+' ORDER BY (regexp_match(code, 'RNG-([0-9]+)'))[1]::int DESC LIMIT 1`
    )).rows[0];
    let nextNum = maxCodeRow ? parseInt(maxCodeRow.code.match(/RNG-(\d+)/)[1], 10) + 1 : 2001;

    const passwordHash = await bcrypt.hash(DEFAULT_PASSWORD, 10);
    const emailToId = new Map();
    const pendingManagerLinks = []; // { employeeId, managerEmail }
    const deptHeadCandidates = []; // { deptId, employeeId }

    let created = 0, updated = 0, skipped = 0;
    const skipReasons = [];

    for (const row of rows) {
      const name = String(row['Name'] || '').trim();
      const email = String(row['Email'] || '').trim().toLowerCase();
      if (!name || !email || !EMAIL_RE.test(email)) { continue; } // header / notes / blank rows
      if (name === 'Priya Sharma' && email === 'priya.sharma@rengy.in') {
        skipped++; skipReasons.push(`Skipped the template's example row (${email}) — remember to delete it next time.`);
        continue;
      }

      const deptNameRaw = String(row['Department'] || '').trim();
      let deptId = deptByName.get(deptNameRaw.toLowerCase());
      if (!deptId && deptNameRaw) {
        deptId = slugCode(deptNameRaw, existingCodes);
        await client.query(`INSERT INTO departments (id, name, org_okr_ids) VALUES ($1,$2,'{}')`, [deptId, deptNameRaw]);
        deptByName.set(deptNameRaw.toLowerCase(), deptId);
        console.log(`Created new department "${deptNameRaw}" (code ${deptId}) — not linked to any org OKR yet.`);
      }
      if (!deptId) { skipped++; skipReasons.push(`Skipped ${email} — no department given.`); continue; }

      const role = ['employee', 'manager', 'ceo'].includes(String(row['Role'] || '').trim().toLowerCase())
        ? String(row['Role']).trim().toLowerCase() : 'employee';
      const isHRAdmin = /^y/i.test(String(row['HR Admin (yes/no)'] || ''));
      const code = 'RNG-' + (nextNum++);

      const result = await client.query(
        `INSERT INTO employees (id, code, name, email, phone, password_hash, dept_id, role, is_hr_admin, designation, location, join_date, employment_type)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)
         ON CONFLICT (email) DO UPDATE SET
           name=$3, phone=$5, dept_id=$7, role=$8, is_hr_admin=$9, designation=$10, location=$11, join_date=$12, employment_type=$13
         RETURNING id, (xmax = 0) AS inserted`,
        [code, code, name, email, String(row['Phone'] || ''), passwordHash, deptId, role, isHRAdmin,
          String(row['Designation'] || ''), String(row['Location'] || ''),
          String(row['Join Date (YYYY-MM-DD)'] || '').slice(0, 10) || null, String(row['Employment Type'] || 'Full-time')]
      );
      const empId = result.rows[0].id;
      if (result.rows[0].inserted) created++; else updated++;
      emailToId.set(email, empId);

      const managerEmail = String(row['Manager Email'] || '').trim().toLowerCase();
      if (managerEmail) pendingManagerLinks.push({ employeeId: empId, managerEmail });
      if (role === 'manager') deptHeadCandidates.push({ deptId, employeeId: empId });
    }

    // Second pass: wire up manager_id now that every employee has been inserted.
    let managerLinksResolved = 0;
    const unresolvedManagers = [];
    for (const link of pendingManagerLinks) {
      const managerId = emailToId.get(link.managerEmail) ||
        (await client.query(`SELECT id FROM employees WHERE email=$1`, [link.managerEmail])).rows[0]?.id;
      if (managerId) {
        await client.query(`UPDATE employees SET manager_id=$1 WHERE id=$2`, [managerId, link.employeeId]);
        managerLinksResolved++;
      } else {
        unresolvedManagers.push(link.managerEmail);
      }
    }

    // Set each department's head to the last "manager" row seen for that dept.
    for (const cand of deptHeadCandidates) {
      await client.query(`UPDATE departments SET head_id=$1 WHERE id=$2`, [cand.employeeId, cand.deptId]);
    }

    console.log('\n--- Import summary ---');
    console.log(`Created: ${created}`);
    console.log(`Updated (already existed by email): ${updated}`);
    console.log(`Skipped: ${skipped}`);
    skipReasons.forEach(r => console.log('  - ' + r));
    console.log(`Manager links resolved: ${managerLinksResolved}`);
    if (unresolvedManagers.length) {
      console.log(`Manager emails that didn't match any imported employee: ${[...new Set(unresolvedManagers)].join(', ')}`);
    }
    console.log(`\nEveryone imported can log in with password: ${DEFAULT_PASSWORD}`);
    console.log('(or via OTP flow, code 1234, once that is wired to a real SMS/email provider)');
  } finally {
    client.release();
    await pool.end();
  }
}

importEmployees(process.argv[2]).catch(err => { console.error(err); process.exit(1); });
