const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');
const requireAdmin = require('../middleware/admin');

const router = express.Router();
router.use(requireAuth, requireAdmin); // every route below is admin only

const PAGE_SIZE = 20;

// The last n days as 'YYYY-MM-DD', ending on today (today comes from MySQL, so both agree)
function lastDays(today, n) {
    const [y, m, d] = today.split('-').map(Number);
    const base = Date.UTC(y, m - 1, d);
    const days = [];
    for (let i = n - 1; i >= 0; i--) {
        days.push(new Date(base - i * 86400000).toISOString().slice(0, 10));
    }
    return days;
}

// Overall statistics. Counts only, never anyone's individual transactions.
router.get('/stats', async (req, res) => {
    try {
        const [[[users]], [[txCount]], [[todayRow]], [signupRows], [popular]] = await Promise.all([
            pool.query(
                `SELECT COUNT(*) AS total,
                SUM(status = 'active') AS active,
                SUM(status = 'suspended') AS suspended,
                SUM(created_at >= NOW() - INTERVAL 7 DAY) AS new_this_week,
                SUM(last_login_at >= NOW() - INTERVAL 30 DAY) AS active_last_30_days
         FROM users`
            ),
            pool.query('SELECT COUNT(*) AS total FROM transactions'),
            pool.query("SELECT DATE_FORMAT(CURDATE(), '%Y-%m-%d') AS today"),
            pool.query(
                `SELECT DATE_FORMAT(created_at, '%Y-%m-%d') AS day, COUNT(*) AS total
         FROM users
         WHERE created_at >= CURDATE() - INTERVAL 13 DAY
         GROUP BY DATE_FORMAT(created_at, '%Y-%m-%d')`
            ),
            pool.query(
                `SELECT c.name, COUNT(*) AS uses
         FROM transactions t
         JOIN categories c ON c.id = t.category_id
         WHERE c.type = 'expense'
         GROUP BY c.name
         ORDER BY uses DESC
         LIMIT 5`
            ),
        ]);

        const counts = Object.fromEntries(signupRows.map((r) => [r.day, Number(r.total)]));

        res.json({
            users: {
                total: Number(users.total),
                active: Number(users.active || 0),
                suspended: Number(users.suspended || 0),
                new_this_week: Number(users.new_this_week || 0),
                active_last_30_days: Number(users.active_last_30_days || 0),
            },
            transactions: Number(txCount.total),
            signups: lastDays(todayRow.today, 14).map((day) => ({ day, total: counts[day] || 0 })),
            popular_categories: popular.map((r) => ({ name: r.name, uses: Number(r.uses) })),
        });
    } catch (err) {
        console.error('Admin stats error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// Users list, with search and paging
router.get('/users', async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page, 10) || 1);
        const search = String(req.query.search || '').trim().slice(0, 100);

        const where = search ? 'WHERE u.name LIKE ? OR u.email LIKE ?' : '';
        const like = `%${search}%`;
        const filterParams = search ? [like, like] : [];

        const [[count]] = await pool.query(`SELECT COUNT(*) AS total FROM users u ${where}`, filterParams);

        const [rows] = await pool.query(
            `SELECT u.id, u.name, u.email, u.role, u.status, u.created_at, u.last_login_at,
              (SELECT COUNT(*) FROM transactions t WHERE t.user_id = u.id) AS transaction_count
       FROM users u
       ${where}
       ORDER BY u.created_at DESC, u.id DESC
       LIMIT ? OFFSET ?`,
            [...filterParams, PAGE_SIZE, (page - 1) * PAGE_SIZE]
        );

        res.json({
            page,
            page_size: PAGE_SIZE,
            total: Number(count.total),
            users: rows.map((u) => ({ ...u, transaction_count: Number(u.transaction_count) })),
        });
    } catch (err) {
        console.error('Admin users error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// Suspend or restore an account
router.patch('/users/:id/status', async (req, res) => {
    try {
        const { status } = req.body || {};

        if (!/^\d+$/.test(req.params.id)) {
            return res.status(400).json({ error: 'Invalid user id' });
        }
        if (status !== 'active' && status !== 'suspended') {
            return res.status(400).json({ error: "Status must be 'active' or 'suspended'" });
        }
        if (Number(req.params.id) === req.userId) {
            return res.status(400).json({ error: 'You cannot change your own account status' });
        }

        const [rows] = await pool.query('SELECT id, role FROM users WHERE id = ?', [req.params.id]);
        if (rows.length === 0) {
            return res.status(404).json({ error: 'User not found' });
        }
        if (rows[0].role === 'admin') {
            return res.status(400).json({ error: 'Admin accounts cannot be suspended here' });
        }

        await pool.query('UPDATE users SET status = ? WHERE id = ?', [status, req.params.id]);
        res.json({ user: { id: Number(req.params.id), status } });
    } catch (err) {
        console.error('Admin status error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;