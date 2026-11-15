const API_URL = 'https://open.er-api.com/v6/latest';
const CACHE_MS = 60 * 60 * 1000; // 1 hour

const cache = new Map();

function fail(code, message) {
    const err = new Error(message);
    err.code = code;
    return err;
}

async function getRates(base) {
    base = String(base).toUpperCase();
    const cached = cache.get(base);

    // Fresh copy in memory: no need to call the API again
    if (cached && Date.now() - cached.time < CACHE_MS) return cached.data;

    try {
        const response = await fetch(`${API_URL}/${base}`, {
            signal: AbortSignal.timeout(8000),
        });
        const body = await response.json();

        if (body.result !== 'success') {
            throw fail('UNSUPPORTED_CURRENCY', `Currency ${base} is not supported`);
        }

        const data = { base, updated: body.time_last_update_utc, rates: body.rates };
        cache.set(base, { time: Date.now(), data });
        return data;
    } catch (err) {
        if (err.code === 'UNSUPPORTED_CURRENCY') throw err;
        console.error('Rates API error:', err.message);
        // The API is down: an older copy is better than nothing
        if (cached) return cached.data;
        throw fail('RATES_UNAVAILABLE', 'Exchange rates are unavailable right now');
    }
}

async function getRate(from, to) {
    from = String(from).toUpperCase();
    to = String(to).toUpperCase();
    if (from === to) return 1;

    const { rates } = await getRates(from);
    if (!rates[to]) throw fail('UNSUPPORTED_CURRENCY', `Currency ${to} is not supported`);
    return rates[to];
}

module.exports = { getRates, getRate };