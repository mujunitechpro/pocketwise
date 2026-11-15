require('dotenv').config();
const pool = require('../server/config/db');

(async () => {
    const email = (process.argv[2] || '').trim().toLowerCase();
    if (!email) {
        console.error('Usage: npm run make-admin -- someone@example.com');
        process.exit(1);
    }

    const [result] = await pool.query("UPDATE users SET role = 'admin' WHERE email = ?", [email]);
    console.log(
        result.affectedRows === 1
            ? `${email} is now an admin`
            : `No account found with the email ${email}. Sign up first, then run this again.`
    );
    await pool.end();
})().catch((err) => {
    console.error('Could not make admin:', err.message);
    process.exit(1);
});