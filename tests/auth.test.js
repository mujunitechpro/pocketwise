require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, pool, bearer, resetDb, createUser } = require('./helpers');

describe('auth', () => {
    let user;

    before(async () => {
        await resetDb();
        user = await createUser('Ada Tester');
    });
    after(() => pool.end());

    test('register returns the new user and never the password', async () => {
        const res = await api
            .post('/api/auth/register')
            .send({ name: 'New Person', email: 'new@example.com', password: 'password123' });

        assert.equal(res.status, 201);
        assert.equal(res.body.user.email, 'new@example.com');
        assert.equal(JSON.stringify(res.body).includes('password123'), false);
        assert.equal(JSON.stringify(res.body).includes('password_hash'), false);
    });

    test('the password is stored hashed, not as plain text', async () => {
        const [rows] = await pool.query('SELECT password_hash FROM users WHERE email = ?', [user.email]);
        assert.ok(rows[0].password_hash.startsWith('$2'));
        assert.notEqual(rows[0].password_hash, user.password);
    });

    test('the same email cannot register twice', async () => {
        const res = await api
            .post('/api/auth/register')
            .send({ name: 'Copy', email: user.email, password: 'password123' });
        assert.equal(res.status, 409);
    });

    test('a short password is rejected', async () => {
        const res = await api
            .post('/api/auth/register')
            .send({ name: 'Shorty', email: 'short@example.com', password: 'abc' });
        assert.equal(res.status, 400);
    });

    test('missing fields are rejected', async () => {
        const res = await api.post('/api/auth/register').send({ email: 'x@example.com', password: 'password123' });
        assert.equal(res.status, 400);
    });

    test('an email sent as an object is rejected', async () => {
        const res = await api.post('/api/auth/login').send({ email: { a: 1 }, password: 'x' });
        assert.equal(res.status, 400);
    });

    test('login returns a token', async () => {
        const res = await api.post('/api/auth/login').send({ email: user.email, password: user.password });
        assert.equal(res.status, 200);
        assert.ok(res.body.token);
    });

    test('a wrong password and an unknown email give the same error', async () => {
        const wrong = await api.post('/api/auth/login').send({ email: user.email, password: 'wrongpassword' });
        const unknown = await api.post('/api/auth/login').send({ email: 'nobody@example.com', password: 'password123' });

        assert.equal(wrong.status, 401);
        assert.equal(unknown.status, 401);
        assert.equal(wrong.body.error, unknown.body.error);
    });

    test('/me needs a token', async () => {
        const res = await api.get('/api/auth/me');
        assert.equal(res.status, 401);
    });

    test('/me returns the user with the role "user"', async () => {
        const res = await api.get('/api/auth/me').set('Authorization', bearer(user.token));
        assert.equal(res.status, 200);
        assert.equal(res.body.user.email, user.email);
        assert.equal(res.body.user.role, 'user');
    });

    test('a suspended account cannot log in, and its token stops working', async () => {
        await pool.query("UPDATE users SET status = 'suspended' WHERE id = ?", [user.id]);

        const login = await api.post('/api/auth/login').send({ email: user.email, password: user.password });
        assert.equal(login.status, 403);
        assert.equal(login.body.code, 'SUSPENDED');

        const me = await api.get('/api/auth/me').set('Authorization', bearer(user.token));
        assert.equal(me.status, 403);

        // restored accounts work again
        await pool.query("UPDATE users SET status = 'active' WHERE id = ?", [user.id]);
        const again = await api.get('/api/auth/me').set('Authorization', bearer(user.token));
        assert.equal(again.status, 200);
    });
});