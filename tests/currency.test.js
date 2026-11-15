require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, pool, bearer, resetDb, createUser } = require('./helpers');

describe('currency input checks', () => {
    let user;

    before(async () => {
        await resetDb();
        user = await createUser();
    });
    after(() => pool.end());

    const get = (url) => api.get(url).set('Authorization', bearer(user.token));

    test('converting needs a login', async () => {
        const res = await api.get('/api/currency/convert?amount=100&from=USD&to=EUR');
        assert.equal(res.status, 401);
    });

    test('a bad amount is rejected', async () => {
        assert.equal((await get('/api/currency/convert?amount=abc&from=USD&to=EUR')).status, 400);
        assert.equal((await get('/api/currency/convert?amount=-5&from=USD&to=EUR')).status, 400);
    });

    test('a bad currency code is rejected', async () => {
        assert.equal((await get('/api/currency/convert?amount=5&from=US&to=EUR')).status, 400);
        assert.equal((await get('/api/currency/convert?amount=5&from=USD')).status, 400);
    });

    test('saving a preferred currency needs a 3-letter code', async () => {
        const res = await api
            .put('/api/currency/preference')
            .set('Authorization', bearer(user.token))
            .send({ currency: 'DOLLARS' });
        assert.equal(res.status, 400);
    });
});