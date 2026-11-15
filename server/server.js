const app = require('./app');

const secret = process.env.JWT_SECRET;
if (!secret || secret.length < 32) {
    console.error('JWT_SECRET is missing or too short (use at least 32 random characters). Server not started.');
    process.exit(1);
}

const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`PocketWise running on http://localhost:${PORT}`);
});