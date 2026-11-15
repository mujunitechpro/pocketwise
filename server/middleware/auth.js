const jwt = require('jsonwebtoken');
const pool = require('../config/db');

async function requireAuth(req, res, next) {
    const header = req.headers.authorization || '';
    const token = header.startsWith('Bearer ') ? header.slice(7) : null;

    if (!token) {
        return res.status(401).json({ error: 'Please log in' });
    }

    let payload;
    try {
        payload = jwt.verify(token, process.env.JWT_SECRET);
    } catch (err) {
        return res.status(401).json({ error: 'Session expired, please log in again' });
    }

    try {
        const [rows] = await pool.query('SELECT id, role, status FROM users WHERE id = ?', [payload.id]);
        const user = rows[0];

        if (!user) {
            return res.status(401).json({ error: 'Session expired, please log in again' });
        }
        if (user.status === 'suspended') {
            return res.status(403).json({ error: 'This account has been suspended', code: 'SUSPENDED' });
        }

        req.userId = user.id;
        req.userRole = user.role;
        next();
    } catch (err) {
        console.error('Auth check error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
}

module.exports = requireAuth;