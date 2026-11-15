require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, pool, resetDb, createUser } = require('./helpers');

describe('login rate limit', () => {
    let user;

    before(async () => {
        await resetDb();
        user = await createUser();
    });
    after(() => pool.end());

    test('the 11th wrong password is blocked', async () => {
        for (let i = 1; i <= 10; i++) {
            const res = await api.post('/api/auth/login').send({ email: user.email, password: 'wrongpassword' });
            assert.equal(res.status, 401, `attempt ${i} should be 401`);
        }
        const blocked = await api.post('/api/auth/login').send({ email: user.email, password: 'wrongpassword' });
        assert.equal(blocked.status, 429);
    });
});