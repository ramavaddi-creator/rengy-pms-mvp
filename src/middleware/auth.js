const jwt = require('jsonwebtoken');

function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: 'Missing auth token' });
  try {
    req.user = jwt.verify(token, process.env.JWT_SECRET || 'dev-secret-change-me');
    next();
  } catch (err) {
    return res.status(401).json({ error: 'Invalid or expired token' });
  }
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Not authenticated' });
    const isAdmin = req.user.dept === 'EXEC' || req.user.isHRAdmin;
    if (roles.includes('admin') && isAdmin) return next();
    if (roles.includes(req.user.role)) return next();
    return res.status(403).json({ error: 'Not authorized for this action' });
  };
}

module.exports = { requireAuth, requireRole };
