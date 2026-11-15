require('./setup');
const { describe, test, before, after } = require('node:test');
const assert = require('node:assert/strict');
const { api, pool, bearer, resetDb, createUser, categoryId } = require('./helpers');

describe('budgets and summary', () => {
    let user, other, food, salary, budgetId;

    before(async () => {
        await resetDb();
        user = await createUser();
        other = await createUser('Someone Else');
        food = await categoryId(user.token, 'Food');
        salary = await categoryId(user.token, 'Salary');

        const auth = ['Authorization', bearer(user.token)];
        await api.post('/api/transactions').set(...auth)
            .send({ category_id: salary, amount: 1000, transaction_date: '2026-11-01' });
        await api.post('/api/transactions').set(...auth)
            .send({ category_id: food, amount: 40, transaction_date: '2026-11-10' });
    });
    after(() => pool.end());

    const auth = () => ['Authorization', bearer(user.token)];
    const setBudget = (amount_limit, category_id = food, month = '2026-11') =>
        api.put('/api/budgets').set(...auth()).send({ category_id, amount_limit, month });

    test('sets a budget and shows how much is spent', async () => {
        const res = await setBudget(100);
        assert.equal(res.status, 200);
        assert.equal(res.body.budget.limit, 100);
        assert.equal(res.body.budget.spent, 40);
        assert.equal(res.body.budget.used_percent, 40);
        assert.equal(res.body.budget.over_budget, false);
        budgetId = res.body.budget.id;
    });

    test('setting it again updates the same budget instead of duplicating it', async () => {
        const res = await setBudget(150);
        assert.equal(res.status, 200);
        assert.equal(res.body.budget.id, budgetId);
        assert.equal(res.body.budget.limit, 150);

        const list = await api.get('/api/budgets?month=2026-11').set(...auth());
        assert.equal(list.body.budgets.length, 1);
    });

    test('income categories cannot have a budget', async () => {
        const res = await setBudget(100, salary);
        assert.equal(res.status, 400);
    });

    test('rejects bad budget input', async () => {
        assert.equal((await setBudget(0)).status, 400);
        assert.equal((await setBudget(-5)).status, 400);
        assert.equal((await setBudget(99999999999999)).status, 400);
        assert.equal((await setBudget(100, food, 'november')).status, 400);
    });

    test('the summary adds everything up correctly', async () => {
        const res = await api.get('/api/summary?month=2026-11').set(...auth());
        assert.equal(res.status, 200);
        assert.equal(res.body.income, 1000);
        assert.equal(res.body.expenses, 40);
        assert.equal(res.body.balance, 960);
        assert.equal(res.body.spending_by_category[0].category, 'Food');
        assert.equal(res.body.budgets[0].limit, 150);
        assert.equal(res.body.budgets[0].used_percent, 27);
    });

    test('a month with no data gives zeros, not an error', async () => {
        const res = await api.get('/api/summary?month=2020-01').set(...auth());
        assert.equal(res.status, 200);
        assert.equal(res.body.income, 0);
        assert.equal(res.body.balance, 0);
    });

    test('a bad month is rejected', async () => {
        const res = await api.get('/api/summary?month=november').set(...auth());
        assert.equal(res.status, 400);
    });

    test('going over budget is detected', async () => {
        const res = await setBudget(20);
        assert.equal(res.body.budget.over_budget, true);
        assert.equal(res.body.budget.remaining, -20);
        assert.equal(res.body.budget.used_percent, 200);
    });

    test('the six month trend always has six months', async () => {
        const res = await api.get('/api/summary/trend?month=2026-11').set(...auth());
        assert.equal(res.status, 200);
        assert.equal(res.body.months.length, 6);
        assert.equal(res.body.months[5].month, '2026-11');
        assert.equal(res.body.months[5].income, 1000);
    });

    test("another user cannot delete someone else's budget", async () => {
        const res = await api.delete(`/api/budgets/${budgetId}`).set('Authorization', bearer(other.token));
        assert.equal(res.status, 404);
    });

    test('the owner can delete a budget', async () => {
        const res = await api.delete(`/api/budgets/${budgetId}`).set(...auth());
        assert.equal(res.status, 200);
        const list = await api.get('/api/budgets?month=2026-11').set(...auth());
        assert.equal(list.body.budgets.length, 0);
    });
});