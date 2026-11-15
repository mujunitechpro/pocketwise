const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// Default categories (user_id is NULL) plus this user's own
router.get('/', async (req, res) => {
    try {
        const [rows] = await pool.query(
            'SELECT id, name, type FROM categories WHERE user_id IS NULL OR user_id = ? ORDER BY type, name',
            [req.userId]
        );
        res.json({ categories: rows });
    } catch (err) {
        console.error('Categories error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;