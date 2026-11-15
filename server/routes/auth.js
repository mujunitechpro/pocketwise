const express = require('express');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const rateLimit = require('express-rate-limit');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');

const router = express.Router();

// Used so an unknown email takes as long to reject as a wrong password
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

// 10 FAILED logins per 15 minutes per visitor (successful logins don't count)
const loginLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 10,
    skipSuccessfulRequests: true,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many failed attempts. Please try again in 15 minutes.' },
});

// 10 sign-ups per hour per visitor
const registerLimiter = rateLimit({
    windowMs: 60 * 60 * 1000,
    limit: 10,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many sign-ups from this connection. Please try again later.' },
});

router.post('/register', registerLimiter, async (req, res) => {
    try {
        const { name, email, password } = req.body || {};

        if (
            typeof name !== 'string' || typeof email !== 'string' || typeof password !== 'string' ||
            !name.trim() || !email.trim() || !password
        ) {
            return res.status(400).json({ error: 'Name, email and password are required' });
        }

        const cleanName = name.trim();
        const cleanEmail = email.trim().toLowerCase();

        if (cleanName.length > 100) {
            return res.status(400).json({ error: 'Name must be 100 characters or fewer' });
        }
        if (cleanEmail.length > 255 || !/^\S+@\S+\.\S+$/.test(cleanEmail)) {
            return res.status(400).json({ error: 'Please enter a valid email' });
        }
        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }
        if (password.length > 72) {
            return res.status(400).json({ error: 'Password must be 72 characters or fewer' });
        }

        const passwordHash = await bcrypt.hash(password, 10);

        const [result] = await pool.query(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
            [cleanName, cleanEmail, passwordHash]
        );

        res.status(201).json({
            message: 'Account created',
            user: { id: result.insertId, name: cleanName, email: cleanEmail },
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'That email is already registered' });
        }
        console.error('Register error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

router.post('/login', loginLimiter, async (req, res) => {
    try {
        const { email, password } = req.body || {};

        if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const [rows] = await pool.query(
            'SELECT id, name, email, password_hash, status FROM users WHERE email = ?',
            [email.trim().toLowerCase()]
        );
        const user = rows[0];

        // Always run a password check, even when the email doesn't exist
        const matches = await bcrypt.compare(password, user ? user.password_hash : DUMMY_HASH);
        if (!user || !matches) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

        // Only people with the right password learn the account is suspended
        if (user.status === 'suspended') {
            return res.status(403).json({ error: 'This account has been suspended', code: 'SUSPENDED' });
        }

        await pool.query('UPDATE users SET last_login_at = NOW() WHERE id = ?', [user.id]);

        const token = jwt.sign({ id: user.id }, process.env.JWT_SECRET, { expiresIn: '7d' });

        res.json({
            message: 'Login successful',
            token,
            user: { id: user.id, name: user.name, email: user.email },
        });
    } catch (err) {
        console.error('Login error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

router.get('/me', requireAuth, async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT id, name, email, currency, role FROM users WHERE id = ?',
            [req.userId]
        );
        if (!rows[0]) return res.status(404).json({ error: 'User not found' });
        res.json({ user: rows[0] });
    } catch (err) {
        console.error('Me error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;