// Already logged in? Skip this page.
if (getToken()) location.replace('home.html');

const tabLogin = document.getElementById('tab-login');
const tabRegister = document.getElementById('tab-register');
const loginForm = document.getElementById('login-form');
const registerForm = document.getElementById('register-form');
const messageBox = document.getElementById('message');

function showMessage(text, ok = false) {
    messageBox.textContent = text;
    messageBox.className = ok ? 'message ok' : 'message';
    messageBox.hidden = false;
}

function hideMessage() {
    messageBox.hidden = true;
}

function showTab(name) {
    const isLogin = name === 'login';
    loginForm.hidden = !isLogin;
    registerForm.hidden = isLogin;
    tabLogin.classList.toggle('active', isLogin);
    tabRegister.classList.toggle('active', !isLogin);
    hideMessage();
}

tabLogin.addEventListener('click', () => showTab('login'));
tabRegister.addEventListener('click', () => showTab('register'));

async function logIn(email, password) {
    const data = await api('/auth/login', { method: 'POST', body: { email, password } });
    saveSession(data.token, data.user);
    location.replace('home.html');
}

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage();

    const email = document.getElementById('login-email').value.trim();
    const password = document.getElementById('login-password').value;
    if (!email || !password) return showMessage('Please enter your email and password');

    const button = loginForm.querySelector('button');
    button.disabled = true;
    try {
        await logIn(email, password);
    } catch (err) {
        showMessage(err.message);
        button.disabled = false;
    }
});

registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    hideMessage();

    const name = document.getElementById('register-name').value.trim();
    const email = document.getElementById('register-email').value.trim();
    const password = document.getElementById('register-password').value;

    if (!name || !email || !password) return showMessage('Please fill in every field');
    if (password.length < 8) return showMessage('Password must be at least 8 characters');

    const button = registerForm.querySelector('button');
    button.disabled = true;
    try {
        await api('/auth/register', { method: 'POST', body: { name, email, password } });
        await logIn(email, password); // sign them in straight away
    } catch (err) {
        showMessage(err.message);
        button.disabled = false;
    }
});


// Sent here because the account was suspended
if (new URLSearchParams(location.search).get('suspended')) {
    showMessage('This account has been suspended.');
}