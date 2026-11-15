const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');

const router = express.Router();
router.use(requireAuth); // every route below needs a logged-in user

// Is this category one the user is allowed to use?
async function categoryAllowed(categoryId, userId) {
    const [rows] = await pool.query(
        'SELECT id FROM categories WHERE id = ? AND (user_id IS NULL OR user_id = ?)',
        [categoryId, userId]
    );
    return rows.length > 0;
}

// Returns an error message, or null if the input is fine
function validate(body) {
    const { category_id, amount, note, transaction_date } = body || {};
    if (!category_id || amount === undefined || !transaction_date) {
        return 'category_id, amount and transaction_date are required';
    }
    if (!Number.isInteger(Number(category_id))) {
        return 'category_id must be a whole number';
    }
    const num = Number(amount);
    if (!Number.isFinite(num) || num <= 0) {
        return 'Amount must be a number greater than 0';
    }
    if (num > 9999999999.99) {
        return 'Amount is too large';
    }
    if (note !== undefined && note !== null && typeof note !== 'string') {
        return 'Note must be text';
    }
    if (note && note.length > 255) {
        return 'Note must be 255 characters or fewer';
    }
    if (
        typeof transaction_date !== 'string' ||
        !/^\d{4}-\d{2}-\d{2}$/.test(transaction_date) ||
        isNaN(Date.parse(transaction_date))
    ) {
        return 'Date must look like 2026-11-15';
    }
    return null;
}
   
const SELECT_TRANSACTION = `
  SELECT t.id, t.amount, t.note,
         DATE_FORMAT(t.transaction_date, '%Y-%m-%d') AS transaction_date,
         c.id AS category_id, c.name AS category, c.type
  FROM transactions t
  JOIN categories c ON c.id = t.category_id
`;

// CREATE
router.post('/', async (req, res) => {
    try {
        const problem = validate(req.body);
        if (problem) return res.status(400).json({ error: problem });

        const { category_id, amount, note, transaction_date } = req.body;
        if (!(await categoryAllowed(category_id, req.userId))) {
            return res.status(400).json({ error: 'Invalid category' });
        }

        const [result] = await pool.query(
            'INSERT INTO transactions (user_id, category_id, amount, note, transaction_date) VALUES (?, ?, ?, ?, ?)',
            [req.userId, category_id, Number(amount), note ? note.trim() : null, transaction_date]
        );

        const [rows] = await pool.query(`${SELECT_TRANSACTION} WHERE t.id = ?`, [result.insertId]);
        res.status(201).json({ transaction: rows[0] });
    } catch (err) {
        console.error('Create transaction error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// LIST (optional ?month=2026-11)
router.get('/', async (req, res) => {
    try {
        const params = [req.userId];
        let where = 'WHERE t.user_id = ?';

        if (req.query.month) {
            if (!/^\d{4}-\d{2}$/.test(req.query.month)) {
                return res.status(400).json({ error: 'Month must look like 2026-11' });
            }
            const start = `${req.query.month}-01`;
            where += ' AND t.transaction_date >= ? AND t.transaction_date < DATE_ADD(?, INTERVAL 1 MONTH)';
            params.push(start, start);
        }

        const [rows] = await pool.query(
            `${SELECT_TRANSACTION} ${where} ORDER BY t.transaction_date DESC, t.id DESC`,
            params
        );
        res.json({ transactions: rows });
    } catch (err) {
        console.error('List transactions error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// GET ONE
router.get('/:id', async (req, res) => {
    try {
        if (!/^\d+$/.test(req.params.id)) {
            return res.status(400).json({ error: 'Invalid transaction id' });
        }

        const [rows] = await pool.query(
            `${SELECT_TRANSACTION} WHERE t.id = ? AND t.user_id = ?`,
            [req.params.id, req.userId]
        );
        if (rows.length === 0) {
            return res.status(404).json({ error: 'Transaction not found' });
        }
        res.json({ transaction: rows[0] });
    } catch (err) {
        console.error('Get transaction error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// UPDATE
router.put('/:id', async (req, res) => {
    try {
        const problem = validate(req.body);
        if (problem) return res.status(400).json({ error: problem });

        const { category_id, amount, note, transaction_date } = req.body;
        if (!(await categoryAllowed(category_id, req.userId))) {
            return res.status(400).json({ error: 'Invalid category' });
        }

        const [result] = await pool.query(
            'UPDATE transactions SET category_id = ?, amount = ?, note = ?, transaction_date = ? WHERE id = ? AND user_id = ?',
            [category_id, Number(amount), note ? note.trim() : null, transaction_date, req.params.id, req.userId]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Transaction not found' });
        }

        const [rows] = await pool.query(`${SELECT_TRANSACTION} WHERE t.id = ?`, [req.params.id]);
        res.json({ transaction: rows[0] });
    } catch (err) {
        console.error('Update transaction error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

// DELETE
router.delete('/:id', async (req, res) => {
    try {
        const [result] = await pool.query(
            'DELETE FROM transactions WHERE id = ? AND user_id = ?',
            [req.params.id, req.userId]
        );
        if (result.affectedRows === 0) {
            return res.status(404).json({ error: 'Transaction not found' });
        }
        res.json({ message: 'Transaction deleted' });
    } catch (err) {
        console.error('Delete transaction error:', err.message);
        res.status(500).json({ error: 'Something went wrong' });
    }
});

module.exports = router;