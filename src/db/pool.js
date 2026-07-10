const { Pool } = require('pg');
require('dotenv').config();

// Hosted Postgres providers (Neon, Render Postgres, Supabase, etc.) require SSL.
// node-postgres doesn't always parse "?sslmode=require" from the connection
// string reliably, so we detect a non-local host and enable SSL explicitly.
const isLocal = (process.env.DATABASE_URL || '').includes('localhost') || (process.env.DATABASE_URL || '').includes('127.0.0.1');

const pool = new Pool({
  connectionString: process.env.DATABASE_URL,
  ssl: isLocal ? false : { rejectUnauthorized: false },
});

module.exports = pool;
