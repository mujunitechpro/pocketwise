const express = require('express');
const pool = require('../config/db');
const requireAuth = require('../middleware/auth');
const { getRates, getRate } = require('../services/currency');

const router = express.Router();
router.use(requireAuth);

const CODE = /^[A-Za-z]{3}$/;

function sendError(res, err) {
    if (err.code === 'UNSUPPORTED_CURRENCY') return res.status(400).json({ error: err.message });
    if (err.code === 'RATES_UNAVAILABLE') return res.status(502).json({ error: err.message });
    console.error('Currency error:', err.message);
    res.status(500).json({ error: 'Something went wrong' });
}

// All rates for one base currency
router.get('/rates', async (req, res) => {
    try {
        const base = req.query.base || 'USD';
        if (!CODE.test(base)) return res.status(400).json({ error: 'base must be a 3-letter code like USD' });
        res.json(await getRates(base));
    } catch (err) {
        sendError(res, err);
    }
});

// Convert one amount
router.get('/convert', async (req, res) => {
    try {
        const { amount, from, to } = req.query;
        const num = Number(amount);

        if (!Number.isFinite(num) || num < 0) {
            return res.status(400).json({ error: 'amount must be a number' });
        }
        if (!CODE.test(from || '') || !CODE.test(to || '')) {
            return res.status(400).json({ error: 'from and to must be 3-letter codes like USD' });
        }

        const rate = await getRate(from, to);
        res.json({
            from: from.toUpperCase(),
            to: to.toUpperCase(),
            amount: num,
            rate,
            result: Number((num * rate).toFixed(2)),
        });
    } catch (err) {
        sendError(res, err);
    }
});

// Save the user's preferred currency
router.put('/preference', async (req, res) => {
    try {
        const { currency } = req.body;
        if (!CODE.test(currency || '')) {
            return res.status(400).json({ error: 'currency must be a 3-letter code like USD' });
        }

        const code = currency.toUpperCase();
        const { rates } = await getRates('USD');
        if (!rates[code]) return res.status(400).json({ error: `Currency ${code} is not supported` });

        await pool.query('UPDATE users SET currency = ? WHERE id = ?', [code, req.userId]);
        res.json({ message: 'Currency updated', currency: code });
    } catch (err) {
        sendError(res, err);
    }
});

module.exports = router;