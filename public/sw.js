const CACHE = 'pocketwise-v1';

// The "shell": every file the app needs to open
const SHELL = [
    '/index.html',
    '/home.html',
    '/add.html',
    '/edit.html',
    '/budgets.html',
    '/css/styles.css',
    '/js/api.js',
    '/js/auth.js',
    '/js/home.js',
    '/js/add.js',
    '/js/edit.js',
    '/js/budgets.js',
    '/vendor/chart/chart.umd.js',
    '/icons/icon-192.png',
    '/manifest.webmanifest',
];

// Install: save a copy of the shell
self.addEventListener('install', (event) => {
    event.waitUntil(
        caches.open(CACHE).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
    );
});

// Activate: delete copies from older versions
self.addEventListener('activate', (event) => {
    event.waitUntil(
        caches
            .keys()
            .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
            .then(() => self.clients.claim())
    );
});

// Fetch: try the network first, fall back to the saved copy
self.addEventListener('fetch', (event) => {
    const request = event.request;
    const url = new URL(request.url);

    // Never touch data requests or anything that isn't a plain page/file request
    if (request.method !== 'GET') return;
    if (url.origin !== location.origin) return;
    if (url.pathname.startsWith('/api/')) return;

    event.respondWith(
        fetch(request)
            .then((response) => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE).then((cache) => cache.put(request, copy));
                }
                return response;
            })
            .catch(() =>
                // ignoreSearch lets edit.html?id=3 use the saved edit.html
                caches.match(request, { ignoreSearch: true }).then((saved) => saved || caches.match('/index.html'))
            )
    );
});