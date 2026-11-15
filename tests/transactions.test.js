require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, pool, bearer, resetDb, createUser, categoryId } = require('./helpers');

describe('transactions', () => {
    let user, food, salary, expenseId;

    before(async () => {
        await resetDb();
        user = await createUser();
        food = await categoryId(user.token, 'Food');
        salary = await categoryId(user.token, 'Salary');
    });
    after(() => pool.end());

    const auth = () => ['Authorization', bearer(user.token)];

    test('listing needs a login', async () => {
        const res = await api.get('/api/transactions');
        assert.equal(res.status, 401);
    });

    test('creates an expense with the right category and type', async () => {
        const res = await api
            .post('/api/transactions')
            .set(...auth())
            .send({ category_id: food, amount: 12.5, note: 'Lunch', transaction_date: '2026-11-15' });

        assert.equal(res.status, 201);
        assert.equal(res.body.transaction.category, 'Food');
        assert.equal(res.body.transaction.type, 'expense');
        assert.equal(Number(res.body.transaction.amount), 12.5);
        expenseId = res.body.transaction.id;
    });

    test('creates income', async () => {
        const res = await api
            .post('/api/transactions')
            .set(...auth())
            .send({ category_id: salary, amount: 1000, transaction_date: '2026-11-01' });

        assert.equal(res.status, 201);
        assert.equal(res.body.transaction.type, 'income');
    });

    test('rejects bad input', async () => {
        const bad = [
            { category_id: food, amount: -5, transaction_date: '2026-11-15' },
            { category_id: food, amount: 0, transaction_date: '2026-11-15' },
            { category_id: food, amount: 'abc', transaction_date: '2026-11-15' },
            { category_id: food, amount: 99999999999999, transaction_date: '2026-11-15' },
            { category_id: food, amount: 5, transaction_date: '15/11/2026' },
            { category_id: food, amount: 5, transaction_date: '2026-13-45' },
            { category_id: 'abc', amount: 5, transaction_date: '2026-11-15' },
            { amount: 5, transaction_date: '2026-11-15' },
        ];
        for (const body of bad) {
            const res = await api.post('/api/transactions').set(...auth()).send(body);
            assert.equal(res.status, 400, `expected 400 for ${JSON.stringify(body)}`);
        }
    });

    test('rejects a category that does not exist', async () => {
        const res = await api
            .post('/api/transactions')
            .set(...auth())
            .send({ category_id: 999999, amount: 5, transaction_date: '2026-11-15' });
        assert.equal(res.status, 400);
    });

    test('the month filter only returns that month', async () => {
        await api
            .post('/api/transactions')
            .set(...auth())
            .send({ category_id: food, amount: 5, transaction_date: '2026-10-20' });

        const nov = await api.get('/api/transactions?month=2026-11').set(...auth());
        assert.equal(nov.status, 200);
        assert.equal(nov.body.transactions.length, 2);

        const all = await api.get('/api/transactions').set(...auth());
        assert.equal(all.body.transactions.length, 3);
    });

    test('a bad month is rejected', async () => {
        const res = await api.get('/api/transactions?month=november').set(...auth());
        assert.equal(res.status, 400);
    });

    test('updates a transaction', async () => {
        const res = await api
            .put(`/api/transactions/${expenseId}`)
            .set(...auth())
            .send({ category_id: food, amount: 15, note: 'Lunch with a friend', transaction_date: '2026-11-15' });

        assert.equal(res.status, 200);
        assert.equal(Number(res.body.transaction.amount), 15);
        assert.equal(res.body.transaction.note, 'Lunch with a friend');
    });

    test('updating a missing transaction gives 404', async () => {
        const res = await api
            .put('/api/transactions/999999')
            .set(...auth())
            .send({ category_id: food, amount: 15, transaction_date: '2026-11-15' });
        assert.equal(res.status, 404);
    });

    test('deletes a transaction, and it is really gone', async () => {
        const del = await api.delete(`/api/transactions/${expenseId}`).set(...auth());
        assert.equal(del.status, 200);

        const get = await api.get(`/api/transactions/${expenseId}`).set(...auth());
        assert.equal(get.status, 404);

        const again = await api.delete(`/api/transactions/${expenseId}`).set(...auth());
        assert.equal(again.status, 404);
    });
});