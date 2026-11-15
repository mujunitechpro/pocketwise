require('dotenv').config();
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const rateLimit = require('express-rate-limit');
const pool = require('./config/db');
const authRoutes = require('./routes/auth');
const categoryRoutes = require('./routes/categories');
const transactionRoutes = require('./routes/transactions');
const budgetRoutes = require('./routes/budgets');
const summaryRoutes = require('./routes/summary');
const currencyRoutes = require('./routes/currency');
const adminRoutes = require('./routes/admin');

const app = express();

// Behind a host's proxy (Render, Railway), set TRUST_PROXY=1 so rate limits see real visitor IPs
if (process.env.TRUST_PROXY) app.set('trust proxy', Number(process.env.TRUST_PROXY));

app.use(helmet());

// Only the origins listed in CORS_ORIGIN may call the API from another site.
// The app's own pages are same-origin, so they need no CORS at all.
const allowedOrigins = (process.env.CORS_ORIGIN || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
app.use(cors({ origin: allowedOrigins.length ? allowedOrigins : false }));

app.use(express.json({ limit: '10kb' }));
if (process.env.NODE_ENV !== 'test') app.use(morgan('dev'));
app.use(express.static(path.join(__dirname, '../public')));
app.use('/vendor/chart', express.static(path.join(__dirname, '../node_modules/chart.js/dist')));

// Health check (not rate limited, so monitoring tools can call it)
app.get('/api/health', async (req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ status: 'ok', database: 'connected' });
    } catch (err) {
        console.error('Database error:', err.message);
        res.status(500).json({ status: 'error', database: 'unreachable' });
    }
});

// General limit: 300 API requests per 15 minutes per visitor
const apiLimiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 300,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    message: { error: 'Too many requests. Please slow down and try again shortly.' },
});
app.use('/api', apiLimiter);

app.use('/api/auth', authRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/transactions', transactionRoutes);
app.use('/api/budgets', budgetRoutes);
app.use('/api/summary', summaryRoutes);
app.use('/api/currency', currencyRoutes);
app.use('/api/admin', adminRoutes);

// Unknown API address
app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not found' });
});

// Last safety net: no stack traces or internals ever reach the user
app.use((err, req, res, next) => {
    if (err.type === 'entity.parse.failed') {
        return res.status(400).json({ error: 'Request body is not valid JSON' });
    }
    if (err.type === 'entity.too.large') {
        return res.status(413).json({ error: 'Request is too large' });
    }
    console.error('Unhandled error:', err.message);
    res.status(500).json({ error: 'Something went wrong' });
});

module.exports = app;