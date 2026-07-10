const fs = require('fs');
const path = require('path');
const pool = require('./pool');

async function migrate() {
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  // Run statement-by-statement so a rerun (tables already existing / constraint
  // already added) doesn't abort the whole migration.
  const statements = sql.split(/;\s*\n/).map(s => s.trim()).filter(Boolean);
  for (const stmt of statements) {
    try {
      await pool.query(stmt);
    } catch (err) {
      if (err.code === '42710' || err.code === '42P07') {
        // duplicate_object / duplicate_table — already applied, skip
        continue;
      }
      console.error('Migration failed on statement:\n', stmt.slice(0, 120), '...\n', err.message);
      throw err;
    }
  }
  console.log('Migration complete.');
}

module.exports = migrate;

// Only run + exit the process when invoked directly (`node src/db/migrate.js`),
// not when imported by the server (e.g. the one-time /api/setup route).
if (require.main === module) {
  migrate().then(() => pool.end()).catch(err => { console.error(err); process.exit(1); });
}
