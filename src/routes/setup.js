const express = require('express');
const migrate = require('../db/migrate');
const seed = require('../db/seed');
const router = express.Router();

// One-time setup endpoint — runs the schema migration and seed data directly
// on the server (which already has a working DATABASE_URL connection),
// bypassing the need to connect to the database from your own machine.
//
// Protected by a secret key (SETUP_KEY env var) so random visitors can't
// trigger it. Safe to call more than once — migrate/seed are both idempotent.
//
// Recommended: remove this route (or unset SETUP_KEY) once you've used it,
// since it's a maintenance tool, not something that needs to stay exposed.
router.post('/run', async (req, res) => {
  const key = req.headers['x-setup-key'];
  if (!process.env.SETUP_KEY) return res.status(503).json({ error: 'SETUP_KEY is not configured on the server' });
  if (!key || key !== process.env.SETUP_KEY) return res.status(403).json({ error: 'Forbidden' });
  try {
    await migrate();
    await seed();
    res.json({ ok: true, message: 'Migration and seed completed successfully.' });
  } catch (err) {
    console.error('Setup route failed:', err);
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
