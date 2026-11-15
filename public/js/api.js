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

    const response = await fetch(API + path, {
        method: options.method || 'GET',
        headers,
        body: options.body ? JSON.stringify(options.body) : undefined,
    });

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