require('dotenv').config();
const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');

const FILES = ['schema.sql', '001-admin.sql'];

(async () => {
    const database = process.env.DB_NAME;
    if (!database) throw new Error('DB_NAME is not set');

    const connection = await mysql.createConnection({
        host: process.env.DB_HOST,
        port: Number(process.env.DB_PORT) || 3306,
        user: process.env.DB_USER,
        password: process.env.DB_PASSWORD,
        database,
        multipleStatements: true,
        ssl: process.env.DB_SSL === 'true' ? { rejectUnauthorized: true } : undefined,
    });

    // Safety: never touch a database that is already set up
    const [existing] = await connection.query("SHOW TABLES LIKE 'users'");
    if (existing.length > 0) {
        console.log(`The "${database}" database already has tables. Nothing was changed.`);
        await connection.end();
        return;
    }

    for (const file of FILES) {
        // The hosted database is already selected, so drop the "USE pocketwise;" line
        const sql = fs
            .readFileSync(path.join(__dirname, '../database', file), 'utf8')
            .replace(/USE\s+pocketwise\s*;/gi, '');
        await connection.query(sql);
        console.log('Ran', file);
    }

    await connection.end();
    console.log(`Database "${database}" is ready`);
})().catch((err) => {
    console.error('Database setup failed:', err.message);
    process.exit(1);
});