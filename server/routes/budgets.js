const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth);

// "2026-11" -> "2026-11-01". Returns null if the month is invalid.
function monthStart(value) {
  const month = value || new Date().toISOString().slice(0, 7);
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(month) ? `${month}-01` : null;
}

const BUDGET_QUERY = `
  SELECT b.id, b.category_id, c.name AS category, b.amount_limit,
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
`;

function formatBudget(row) {
  const limit = Number(row.amount_limit);
  const spent = Number(row.spent);
  return {
    id: row.id,
    category_id: row.category_id,
    category: row.category,
    limit,
    spent,
    remaining: Number((limit - spent).toFixed(2)),
    used_percent: limit > 0 ? Math.round((spent / limit) * 100) : 0,
    over_budget: spent > limit,
  };
}

// SET a budget (creates it, or updates it if it already exists)
router.put('/', async (req, res) => {
  try {
    const { category_id, amount_limit, month } = req.body;
    const start = monthStart(month);

    if (!start) return res.status(400).json({ error: 'Month must look like 2026-11' });
    if (!category_id) return res.status(400).json({ error: 'category_id is required' });

    const limit = Number(amount_limit);
    if (!Number.isFinite(limit) || limit <= 0 || limit > 9999999999.99) {
      return res.status(400).json({ error: 'amount_limit must be a number greater than 0' });
    }

    // Only expense categories can have a budget
    const [cats] = await pool.query(
      `SELECT id FROM categories
       WHERE id = ? AND type = 'expense' AND (user_id IS NULL OR user_id = ?)`,
      [category_id, req.userId]
    );
    if (cats.length === 0) {
      return res.status(400).json({ error: 'Budgets can only be set on your expense categories' });
    }

    await pool.query(
      `INSERT INTO budgets (user_id, category_id, month, amount_limit)
       VALUES (?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE amount_limit = VALUES(amount_limit)`,
      [req.userId, category_id, start, limit]
    );

    const [rows] = await pool.query(`${BUDGET_QUERY} AND b.category_id = ?`, [
      req.userId, start, category_id,
    ]);
    res.json({ budget: formatBudget(rows[0]) });
  } catch (err) {
    console.error('Set budget error:', err.message);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// LIST budgets for a month, with how much is spent so far
router.get('/', async (req, res) => {
  try {
    const start = monthStart(req.query.month);
    if (!start) return res.status(400).json({ error: 'Month must look like 2026-11' });

    const [rows] = await pool.query(`${BUDGET_QUERY} ORDER BY c.name`, [req.userId, start]);
    res.json({ month: start.slice(0, 7), budgets: rows.map(formatBudget) });
  } catch (err) {
    console.error('List budgets error:', err.message);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

// DELETE a budget
router.delete('/:id', async (req, res) => {
  try {
    const [result] = await pool.query(
      'DELETE FROM budgets WHERE id = ? AND user_id = ?',
      [req.params.id, req.userId]
    );
    if (result.affectedRows === 0) {
      return res.status(404).json({ error: 'Budget not found' });
    }
    res.json({ message: 'Budget deleted' });
  } catch (err) {
    console.error('Delete budget error:', err.message);
    res.status(500).json({ error: 'Something went wrong' });
  }
});

module.exports = router;