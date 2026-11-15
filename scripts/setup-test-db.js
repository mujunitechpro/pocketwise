require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const TEST_DB = 'pocketwise_test';
const FILES = ['schema.sql', '001-admin.sql'];

(async () => {
    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        multipleStatements: true,
    });

    // Start clean every time. Only ever touches the test database.
    await connection.query(`DROP DATABASE IF EXISTS ${TEST_DB}`);
    await connection.query(
        `CREATE DATABASE ${TEST_DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
    );

    for (const file of FILES) {
        const sql = fs
            .readFileSync(path.join(__dirname, '../database', file), 'utf8')
            .replace(/USE\s+pocketwise\s*;/gi, `USE ${TEST_DB};`);
        await connection.query(sql);
        console.log('Ran', file);
    }

    await connection.end();
    console.log(`Test database ${TEST_DB} is ready`);
})().catch((err) => {
    console.error('Could not set up the test database:', err.message);
    process.exit(1);
});