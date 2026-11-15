require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const jwt = require('jsonwebtoken');
const { api, pool, bearer, resetDb, createUser, makeAdmin, categoryId } = require('./helpers');

describe('security', () => {
    let alice, bob, admin, bobTxId;

    before(async () => {
        await resetDb();
        alice = await createUser('Alice');
        bob = await createUser('Bob');
        admin = await createUser('Admin');
        await makeAdmin(admin.id);

        const food = await categoryId(bob.token, 'Food');
        const res = await api
            .post('/api/transactions')
            .set('Authorization', bearer(bob.token))
            .send({ category_id: food, amount: 9, note: 'Bob private note', transaction_date: '2026-11-15' });
        bobTxId = res.body.transaction.id;
    });
    after(() => pool.end());

    // ----- Admin routes -----

    test('admin routes need a login', async () => {
        assert.equal((await api.get('/api/admin/stats')).status, 401);
        assert.equal((await api.get('/api/admin/users')).status, 401);
    });

    test('a normal user is refused on every admin route', async () => {
        const auth = ['Authorization', bearer(alice.token)];
        assert.equal((await api.get('/api/admin/stats').set(...auth)).status, 403);
        assert.equal((await api.get('/api/admin/users').set(...auth)).status, 403);
        const patch = await api.patch(`/api/admin/users/${bob.id}/status`).set(...auth).send({ status: 'suspended' });
        assert.equal(patch.status, 403);

        // and the attempt changed nothing
        const [rows] = await pool.query('SELECT status FROM users WHERE id = ?', [bob.id]);
        assert.equal(rows[0].status, 'active');
    });

    test('an admin can see the statistics', async () => {
        const res = await api.get('/api/admin/stats').set('Authorization', bearer(admin.token));
        assert.equal(res.status, 200);
        assert.ok(res.body.users.total >= 3);
        assert.equal(res.body.signups.length, 14);
    });

    test('the admin users list shows accounts but no passwords or transaction details', async () => {
        const res = await api.get('/api/admin/users').set('Authorization', bearer(admin.token));
        assert.equal(res.status, 200);

        const text = JSON.stringify(res.body);
        assert.equal(text.includes('password_hash'), false);
        assert.equal(text.includes('Bob private note'), false);
        assert.ok(res.body.users.find((u) => u.email === alice.email));
    });

    test('admin search finds the right user', async () => {
        const res = await api
            .get(`/api/admin/users?search=${encodeURIComponent(alice.email)}`)
            .set('Authorization', bearer(admin.token));
        assert.equal(res.body.total, 1);
    });

    test('admin cannot suspend themselves, and bad requests are rejected', async () => {
        const auth = ['Authorization', bearer(admin.token)];
        const self = await api.patch(`/api/admin/users/${admin.id}/status`).set(...auth).send({ status: 'suspended' });
        assert.equal(self.status, 400);

        const badStatus = await api.patch(`/api/admin/users/${bob.id}/status`).set(...auth).send({ status: 'banned' });
        assert.equal(badStatus.status, 400);

        const badId = await api.patch('/api/admin/users/abc/status').set(...auth).send({ status: 'suspended' });
        assert.equal(badId.status, 400);

        const missing = await api.patch('/api/admin/users/999999/status').set(...auth).send({ status: 'suspended' });
        assert.equal(missing.status, 404);
    });

    test('suspending takes effect at once, and restoring undoes it', async () => {
        const adminAuth = ['Authorization', bearer(admin.token)];

        const suspend = await api.patch(`/api/admin/users/${alice.id}/status`).set(...adminAuth).send({ status: 'suspended' });
        assert.equal(suspend.status, 200);

        const me = await api.get('/api/auth/me').set('Authorization', bearer(alice.token));
        assert.equal(me.status, 403);

        const login = await api.post('/api/auth/login').send({ email: alice.email, password: alice.password });
        assert.equal(login.status, 403);

        await api.patch(`/api/admin/users/${alice.id}/status`).set(...adminAuth).send({ status: 'active' });
        const back = await api.get('/api/auth/me').set('Authorization', bearer(alice.token));
        assert.equal(back.status, 200);
    });

    // ----- Users cannot see each other's data -----

    test("one user cannot read, change or delete another user's transaction", async () => {
        const auth = ['Authorization', bearer(alice.token)];

        assert.equal((await api.get(`/api/transactions/${bobTxId}`).set(...auth)).status, 404);

        const food = await categoryId(alice.token, 'Food');
        const put = await api
            .put(`/api/transactions/${bobTxId}`)
            .set(...auth)
            .send({ category_id: food, amount: 1, transaction_date: '2026-11-15' });
        assert.equal(put.status, 404);

        assert.equal((await api.delete(`/api/transactions/${bobTxId}`).set(...auth)).status, 404);

        // Bob's transaction is untouched
        const stillThere = await api.get(`/api/transactions/${bobTxId}`).set('Authorization', bearer(bob.token));
        assert.equal(stillThere.status, 200);
        assert.equal(Number(stillThere.body.transaction.amount), 9);
    });

    test("a user's list never includes another user's transactions", async () => {
        const res = await api.get('/api/transactions').set('Authorization', bearer(alice.token));
        assert.equal(res.body.transactions.length, 0);
    });

    // ----- Tokens -----

    test('a token signed with the wrong secret is refused', async () => {
        const forged = jwt.sign({ id: admin.id }, 'some-other-secret');
        const res = await api.get('/api/admin/stats').set('Authorization', bearer(forged));
        assert.equal(res.status, 401);
    });

    test('a token for a deleted account stops working', async () => {
        const ghost = await createUser('Ghost');
        await pool.query('DELETE FROM users WHERE id = ?', [ghost.id]);
        const res = await api.get('/api/auth/me').set('Authorization', bearer(ghost.token));
        assert.equal(res.status, 401);
    });
});