const pool = require('./pool');

// Clears all employees (and everything tied to them: KPIs, ratings,
// recognition, check-ins, growth plans, 1:1 notes — all cascade-deleted).
// Departments, org OKRs, and dept OKRs are left intact since those describe
// the organization's structure, not any individual person.
async function resetEmployees() {
  if (process.env.NODE_ENV === 'production' || process.env.ALLOW_DESTRUCTIVE_RESET !== 'I_UNDERSTAND') throw new Error('Destructive reset disabled; explicitly set ALLOW_DESTRUCTIVE_RESET=I_UNDERSTAND in development');
  const client = await pool.connect();
  try {
    const before = (await client.query(`SELECT count(*)::int AS c FROM employees`)).rows[0].c;
    await client.query(`UPDATE departments SET head_id = NULL`);
    await client.query(`DELETE FROM employees`);
    console.log(`Removed ${before} employee records (and everything tied to them). Departments and OKRs were kept.`);
    console.log('Next: run the import script with your real employee spreadsheet.');
  } finally {
    client.release();
    await pool.end();
  }
}

resetEmployees().catch(err => { console.error(err); process.exit(1); });
