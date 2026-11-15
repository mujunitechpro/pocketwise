const express = require('express');
const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const jwt = require('jsonwebtoken');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.post('/register', async (req, res) => {
    try {
        const { name, email, password } = req.body;

        // 1. Check the input
        if (!name || !email || !password) {
            return res.status(400).json({ error: 'Name, email and password are required' });
        }
        if (!/^\S+@\S+\.\S+$/.test(email)) {
            return res.status(400).json({ error: 'Please enter a valid email' });
        }
        if (password.length < 8) {
            return res.status(400).json({ error: 'Password must be at least 8 characters' });
        }

        // 2. Scramble the password
        const passwordHash = await bcrypt.hash(password, 10);

        // 3. Save the user
        const [result] = await pool.query(
            'INSERT INTO users (name, email, password_hash) VALUES (?, ?, ?)',
            [name.trim(), email.trim().toLowerCase(), passwordHash]
        );

        res.status(201).json({
            message: 'Account created',
            user: { id: result.insertId, name: name.trim(), email: email.trim().toLowerCase() },
        });
    } catch (err) {
        if (err.code === 'ER_DUP_ENTRY') {
            return res.status(409).json({ error: 'That email is already registered' });
        }
        console.error('Register error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

router.post('/login', async (req, res) => {
    try {
        const { email, password } = req.body;

        if (!email || !password) {
            return res.status(400).json({ error: 'Email and password are required' });
        }

        const [rows] = await pool.query(
            'SELECT id, name, email, password_hash FROM users WHERE email = ?',
            [email.trim().toLowerCase()]
        );
        const user = rows[0];

        // Same message for "no such email" and "wrong password" on purpose
        const valid = user && (await bcrypt.compare(password, user.password_hash));
        if (!valid) {
            return res.status(401).json({ error: 'Invalid email or password' });
        }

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
    const [rows] = await pool.query(
        'SELECT id, name, email, currency FROM users WHERE id = ?',
        [req.userId]
    );
    if (!rows[0]) return res.status(404).json({ error: 'User not found' });
    res.json({ user: rows[0] });
});

module.exports = router;