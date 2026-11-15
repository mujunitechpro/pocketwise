require('./setup');
const supertest = require('supertest');
const app = require('../server/app');
const pool = require('../server/config/db');

const api = supertest(app);
const bearer = (token) => `Bearer ${token}`;

// Empty the tables (default categories stay)
async function resetDb() {
    await pool.query('DELETE FROM transactions');
    await pool.query('DELETE FROM budgets');
    await pool.query('DELETE FROM users');
}

let counter = 0;

// Sign up and log in a fresh user
async function createUser(name = 'Test User') {
    counter += 1;
    const email = `user${counter}-${Date.now()}@example.com`;
    const password = 'password123';

    const reg = await api.post('/api/auth/register').send({ name, email, password });
    if (reg.status !== 201) throw new Error(`Could not register test user: ${reg.status}`);

    const login = await api.post('/api/auth/login').send({ email, password });
    if (login.status !== 200) throw new Error(`Could not log in test user: ${login.status}`);

    return { id: reg.body.user.id, email, password, token: login.body.token };
}

async function makeAdmin(userId) {
    await pool.query("UPDATE users SET role = 'admin' WHERE id = ?", [userId]);
}

// Look up a default category's id by name, such as 'Food'
async function categoryId(token, name) {
    const res = await api.get('/api/categories').set('Authorization', bearer(token));
    const found = res.body.categories.find((c) => c.name === name);
    if (!found) throw new Error(`Category ${name} not found`);
    return found.id;
}

module.exports = { api, pool, bearer, resetDb, createUser, makeAdmin, categoryId };