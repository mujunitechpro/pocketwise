// Must be loaded BEFORE the app, so tests never touch the real database.
require('dotenv').config();

process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'pocketwise_test';
if (!process.env.JWT_SECRET || process.env.JWT_SECRET.length < 32) {
    process.env.JWT_SECRET = 'test-secret-that-is-long-enough-for-the-tests-1234567890';
}