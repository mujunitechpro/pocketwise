const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

function monthStart(value) {
    const month = value || new Date().toISOString().slice(0, 7);
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month}-01` : null;
}

router.get('/', async (req, res) => {
    try {
        const start = monthStart(req.query.month);
        if (!start) return res.status(400).json({ error: 'Month must look like 2026-11' });

        // 1. Total income and total spending
        const [totalRows] = await pool.query(
            `SELECT c.type, SUM(t.amount) AS total
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ?
         AND t.transaction_date >= ?
         AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
       GROUP BY c.type`,
            [req.userId, start, start]
        );
        let income = 0;
        let expenses = 0;
        for (const row of totalRows) {
            if (row.type === 'income') income = Number(row.total);
            if (row.type === 'expense') expenses = Number(row.total);
        }

        // 2. Spending per category (for the pie chart later)
        const [categoryRows] = await pool.query(
            `SELECT c.id, c.name, SUM(t.amount) AS total
       FROM transactions t
       JOIN categories c ON c.id = t.category_id
       WHERE t.user_id = ?
         AND c.type = 'expense'
         AND t.transaction_date >= ?
         AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)
       GROUP BY c.id, c.name
       ORDER BY total DESC`,
            [req.userId, start, start]
        );

        // 3. Budget progress
        const [budgetRows] = await pool.query(
            `SELECT c.name AS category, b.amount_limit,
         COALESCE((
           SELECT SUM(t.amount) FROM transactions t
           WHERE t.user_id = b.user_id
             AND t.category_id = b.category_id
             AND t.transaction_date >= b.month
             AND t.transaction_date < DATE_ADD(b.month, INTERVAL 1 MONTH)
         ), 0) AS spent
       FROM budgets b
       JOIN categories c ON c.id = b.category_id
       WHERE b.user_id = ? AND b.month = ?
       ORDER BY c.name`,
            [req.userId, start]
        );

        res.json({
            month: start.slice(0, 7),
            income,
            expenses,
            balance: Number((income - expenses).toFixed(2)),
            spending_by_category: categoryRows.map((r) => ({
                category_id: r.id,
                category: r.name,
                total: Number(r.total),
            })),
            budgets: budgetRows.map((r) => {
                const limit = Number(r.amount_limit);
                const spent = Number(r.spent);
                return {
                    category: r.category,
                    limit,
                    spent,
                    remaining: Number((limit - spent).toFixed(2)),
                    used_percent: limit > 0 ? Math.round((spent / limit) * 100) : 0,
                    over_budget: spent > limit,
                };
            }),
        });
    } catch (err) {
        console.error('Summary error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;