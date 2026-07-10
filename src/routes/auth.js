const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const pool = require('../db/pool');

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
const OTP_CODE = '1234'; // fixed for MVP; swap for a real SMS/email provider before production

function signToken(emp) {
  return jwt.sign(
    { id: emp.id, name: emp.name, dept: emp.dept_id, role: emp.role, isHRAdmin: emp.is_hr_admin },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

// Step 1: request an OTP for a contact (mobile/email). In production this
// would call an SMS/email provider; here it just stores a fixed code.
router.post('/request-otp', async (req, res) => {
  const { contact } = req.body;
  if (!contact) return res.status(400).json({ error: 'contact is required' });
  const expiresAt = new Date(Date.now() + 5 * 60 * 1000);
  await pool.query(
    `INSERT INTO otp_codes (contact, code, expires_at) VALUES ($1,$2,$3)
     ON CONFLICT (contact) DO UPDATE SET code=$2, expires_at=$3`,
    [contact, OTP_CODE, expiresAt]
  );
  res.json({ ok: true, hint: `MVP mode: use ${OTP_CODE} as the code` });
});

// Step 2: verify OTP, then log in as the chosen employee (selected from directory).
router.post('/verify-otp', async (req, res) => {
  const { contact, code, employeeId } = req.body;
  if (!contact || !code || !employeeId) return res.status(400).json({ error: 'contact, code, employeeId are required' });
  const otpRes = await pool.query(`SELECT * FROM otp_codes WHERE contact=$1`, [contact]);
  const row = otpRes.rows[0];
  if (!row || row.code !== code || new Date(row.expires_at) < new Date()) {
    return res.status(401).json({ error: 'Invalid or expired code' });
  }
  const empRes = await pool.query(`SELECT * FROM employees WHERE id=$1`, [employeeId]);
  const emp = empRes.rows[0];
  if (!emp) return res.status(404).json({ error: 'Employee not found' });
  await pool.query(`DELETE FROM otp_codes WHERE contact=$1`, [contact]);
  res.json({ token: signToken(emp), employee: publicEmployee(emp) });
});

// Alternative: email + password login (default seeded password: Rengy@123)
router.post('/login-password', async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) return res.status(400).json({ error: 'email and password are required' });
  const empRes = await pool.query(`SELECT * FROM employees WHERE email=$1`, [email]);
  const emp = empRes.rows[0];
  if (!emp) return res.status(401).json({ error: 'Invalid credentials' });
  const valid = await bcrypt.compare(password, emp.password_hash || '');
  if (!valid) return res.status(401).json({ error: 'Invalid credentials' });
  res.json({ token: signToken(emp), employee: publicEmployee(emp) });
});

function publicEmployee(e) {
  return {
    id: e.id, code: e.code, name: e.name, email: e.email, dept: e.dept_id,
    role: e.role, isHRAdmin: e.is_hr_admin, designation: e.designation,
    location: e.location, joinDate: e.join_date, employmentType: e.employment_type
  };
}

module.exports = router;
