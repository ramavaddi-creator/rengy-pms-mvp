const express = require('express');
const pool = require('../db/pool');
const { requireAuth, requireRole, canAccessEmployee } = require('../middleware/auth');
const router = express.Router();

// Public-ish directory for the login screen — trimmed fields only.
router.get('/directory', requireAuth, requireRole('admin'), async (req, res) => {
  const search = `%${(req.query.search || '').toLowerCase()}%`;
  const r = await pool.query(
    `SELECT id, code, name, dept_id AS dept, role, is_hr_admin AS "isHRAdmin"
     FROM employees
     WHERE lower(name) LIKE $1 OR lower(dept_id) LIKE $1 OR lower(code) LIKE $1
     ORDER BY name LIMIT 60`,
    [search]
  );
  res.json(r.rows);
});

router.use(requireAuth);

router.get('/me', async (req, res) => {
  const r = await pool.query(`SELECT * FROM employees WHERE id=$1`, [req.user.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(toPublic(r.rows[0]));
});

// List employees — CEO/HR admin see everyone, managers see their department, employees see only themselves.
router.get('/', async (req, res) => {
  const u = req.user;
  let rows;
  if (u.dept === 'EXEC' || u.isHRAdmin) {
    rows = (await pool.query(`SELECT * FROM employees ORDER BY dept_id, name`)).rows;
  } else if (u.role === 'manager') {
    rows = (await pool.query(`SELECT * FROM employees WHERE manager_id=$1 ORDER BY name`, [u.id])).rows;
  } else {
    rows = (await pool.query(`SELECT * FROM employees WHERE id=$1`, [u.id])).rows;
  }
  res.json(rows.map(toPublic));
});

router.get('/:id', async (req, res) => {
  if (!await canAccessEmployee(req.user, req.params.id)) return res.status(403).json({ error: 'Not authorized' });
  const r = await pool.query(`SELECT * FROM employees WHERE id=$1`, [req.params.id]);
  if (!r.rows[0]) return res.status(404).json({ error: 'Not found' });
  res.json(toPublic(r.rows[0]));
});

function toPublic(e) {
  return {
    id: e.id, code: e.code, name: e.name, email: e.email, phone: e.phone,
    dept: e.dept_id, managerId: e.manager_id, role: e.role, isHRAdmin: e.is_hr_admin,
    designation: e.designation, location: e.location, joinDate: e.join_date,
    employmentType: e.employment_type, status: e.status
  };
}

module.exports = router;
