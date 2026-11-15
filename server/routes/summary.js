const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');
const { getRate } = require('../services/currency');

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

        const target = req.query.currency ? String(req.query.currency).toUpperCase() : null;
        if (target && !/^[A-Z]{3}$/.test(target)) {
            return res.status(400).json({ error: 'currency must be a 3-letter code like USD' });
        }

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

        // 2. Spending per category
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

        // 4. Convert if another currency was asked for
        const [userRows] = await pool.query('SELECT currency FROM users WHERE id = ?', [req.userId]);
        const baseCurrency = userRows[0].currency;
        let currency = baseCurrency;
        let rate = 1;
        if (target && target !== baseCurrency) {
            rate = await getRate(baseCurrency, target);
            currency = target;
        }
        const money = (n) => Number((n * rate).toFixed(2));

        res.json({
            month: start.slice(0, 7),
            currency,
            converted_from: currency === baseCurrency ? null : baseCurrency,
            rate,
            income: money(income),
            expenses: money(expenses),
            balance: money(income - expenses),
            spending_by_category: categoryRows.map((r) => ({
                category_id: r.id,
                category: r.name,
                total: money(Number(r.total)),
            })),
            budgets: budgetRows.map((r) => {
                const limit = Number(r.amount_limit);
                const spent = Number(r.spent);
                return {
                    category: r.category,
                    limit: money(limit),
                    spent: money(spent),
                    remaining: money(limit - spent),
                    used_percent: limit > 0 ? Math.round((spent / limit) * 100) : 0,
                    over_budget: spent > limit,
                };
            }),
        });
    } catch (err) {
        if (err.code === 'UNSUPPORTED_CURRENCY') return res.status(400).json({ error: err.message });
        if (err.code === 'RATES_UNAVAILABLE') return res.status(502).json({ error: err.message });
        console.error('Summary error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;