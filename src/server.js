require('dotenv').config();
const express = require('express');
const cors = require('cors');
const morgan = require('morgan');

const authRoutes = require('./routes/auth');
const employeeRoutes = require('./routes/employees');
const pmsRoutes = require('./routes/pms');
const setupRoutes = require('./routes/setup');

const app = express();
app.use(cors());
app.use(express.json({ limit: '5mb' })); // generous enough for small recognition attachments
app.use(morgan('dev'));

app.get('/api/health', (req, res) => res.json({ ok: true, service: 'rengy-pms-api' }));
app.use('/api/auth', authRoutes);
app.use('/api/employees', employeeRoutes);
app.use('/api/setup', setupRoutes);
app.use('/api', pmsRoutes);

app.use((err, req, res, next) => {
  console.error(err);
  res.status(500).json({ error: 'Internal server error' });
});

const PORT = process.env.PORT || 4000;
app.listen(PORT, () => console.log(`Rengy PMS API listening on port ${PORT}`));
