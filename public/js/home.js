// Not logged in? Go to the login page.
if (!getToken()) location.replace('index.html');

document.getElementById('logout').addEventListener('click', () => {
    clearSession();
    location.replace('index.html');
});

(async () => {
    try {
        const { user } = await api('/auth/me');
        document.getElementById('greeting').textContent = `Hello, ${user.name}`;
    } catch (err) {
        console.error(err.message);
    }
})();