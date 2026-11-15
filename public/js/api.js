const API = '/api';

function getToken() {
    return localStorage.getItem('token');
}

function saveSession(token, user) {
    localStorage.setItem('token', token);
    localStorage.setItem('user', JSON.stringify(user));
}

function clearSession() {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
}

// One place that sends requests, adds the login token, and handles errors
async function api(path, options = {}) {
    const headers = { 'Content-Type': 'application/json' };
    const token = getToken();
    if (token) headers.Authorization = `Bearer ${token}`;

    let response;
    try {
        response = await fetch(API + path, {
            method: options.method || 'GET',
            headers,
            body: options.body ? JSON.stringify(options.body) : undefined,
        });
    } catch (err) {
        throw new Error("You're offline. Check your connection and try again.");
    }

    let data = {};
    try {
        data = await response.json();
    } catch (err) {
        // the reply had no JSON body
    }

    // Token expired or invalid: send the user back to log in
    if (response.status === 401 && token) {
        clearSession();
        location.replace('index.html');
    }

    if (!response.ok) {
        throw new Error(data.error || 'Something went wrong. Please try again.');
    }
    return data;
}

// Account suspended while logged in: sign out and explain
if (response.status === 403 && data.code === 'SUSPENDED') {
    clearSession();
    location.replace('index.html?suspended=1');
}

// Turn on offline support
if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
        navigator.serviceWorker.register('/sw.js').catch((err) => {
            console.error('Service worker failed:', err.message);
        });
    });
}
