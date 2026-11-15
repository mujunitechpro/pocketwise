// Not logged in? Go to the login page.
if (!getToken()) location.replace('index.html');

const PAGE_SIZE = 20;
let page = 1;
let search = '';
let signupsChart = null;

// Builds an element and sets its text safely (never as HTML)
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function showMessage(text) {
    const box = document.getElementById('message');
    box.textContent = text;
    box.hidden = !text;
}

function shortDate(value) {
    if (!value) return 'never';
    return new Date(value).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
}

// ---------- Statistics ----------

function renderStats(s) {
    const cards = [
        ['Total users', s.users.total],
        ['Active accounts', s.users.active],
        ['Suspended', s.users.suspended],
        ['New this week', s.users.new_this_week],
        ['Logged in, last 30 days', s.users.active_last_30_days],
        ['Transactions logged', s.transactions],
    ];
    document.getElementById('stats').replaceChildren(
        ...cards.map(([label, value]) => {
            const card = el('div', 'card');
            card.append(el('p', 'label', label), el('p', 'stat-num', String(value)));
            return card;
        })
    );
}

function renderSignups(days) {
    if (typeof Chart === 'undefined') return;
    if (signupsChart) signupsChart.destroy();

    signupsChart = new Chart(document.getElementById('signups'), {
        type: 'bar',
        data: {
            labels: days.map((d) => d.day.slice(5)),
            datasets: [{ label: 'New users', data: days.map((d) => d.total), backgroundColor: '#0F766E' }],
        },
        options: {
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true, ticks: { precision: 0 } } },
            plugins: { legend: { display: false } },
        },
    });
}

function renderPopular(rows) {
    const box = document.getElementById('popular');
    if (rows.length === 0) {
        box.replaceChildren(el('p', 'hint', 'No spending recorded yet.'));
        return;
    }
    const biggest = rows[0].uses;
    box.replaceChildren(
        ...rows.map((r) => {
            const item = el('div', 'bar-row');
            const top = el('div', 'bar-top');
            top.append(el('span', '', r.name), el('strong', '', `${r.uses} transactions`));
            const track = el('div', 'bar-track');
            const fill = el('div', 'bar-fill');
            fill.style.width = `${Math.max(4, Math.round((r.uses / biggest) * 100))}%`;
            track.append(fill);
            item.append(top, track);
            return item;
        })
    );
}

async function loadStats() {
    try {
        const s = await api('/admin/stats');
        renderStats(s);
        renderSignups(s.signups);
        renderPopular(s.popular_categories);
    } catch (err) {
        showMessage(err.message);
    }
}

// ---------- Users ----------

async function setStatus(user, status) {
    const question =
        status === 'suspended'
            ? `Suspend ${user.name}? They will be signed out and cannot log in until you restore them.`
            : `Restore ${user.name}'s account?`;
    if (!confirm(question)) return;

    try {
        await api(`/admin/users/${user.id}/status`, { method: 'PATCH', body: { status } });
        showMessage('');
        await Promise.all([loadUsers(), loadStats()]);
    } catch (err) {
        showMessage(err.message);
    }
}

function userRow(u) {
    const row = el('li', 'user-row');

    const info = el('div', 'user-info');
    info.append(
        el('strong', '', u.name),
        el('span', 'hint', u.email),
        el('span', 'hint', `Joined ${shortDate(u.created_at)} \u00b7 Last login ${shortDate(u.last_login_at)} \u00b7 ${u.transaction_count} transactions`)
    );

    const side = el('div', 'user-side');
    const active = u.status === 'active';
    side.append(el('span', active ? 'pill ok' : 'pill bad', active ? 'Active' : 'Suspended'));

    if (u.role === 'admin') {
        side.append(el('span', 'pill', 'Admin'));
    } else {
        const button = el(
            'button',
            active ? 'btn btn-danger btn-small' : 'btn btn-light btn-small',
            active ? 'Suspend' : 'Restore'
        );
        button.type = 'button';
        button.setAttribute('aria-label', `${active ? 'Suspend' : 'Restore'} ${u.name}`);
        button.addEventListener('click', () => setStatus(u, active ? 'suspended' : 'active'));
        side.append(button);
    }

    row.append(info, side);
    return row;
}

function renderUsers(data) {
    const list = document.getElementById('users');
    list.replaceChildren(...(data.users.length ? data.users.map(userRow) : [el('li', 'hint', 'No users found.')]));

    const pages = Math.max(1, Math.ceil(data.total / PAGE_SIZE));
    document.getElementById('page-info').textContent = `Page ${data.page} of ${pages} (${data.total} users)`;
    document.getElementById('prev').disabled = data.page <= 1;
    document.getElementById('next').disabled = data.page >= pages;
}

async function loadUsers() {
    try {
        const params = new URLSearchParams({ page: String(page) });
        if (search) params.set('search', search);
        renderUsers(await api(`/admin/users?${params}`));
    } catch (err) {
        showMessage(err.message);
    }
}

document.getElementById('search-form').addEventListener('submit', (event) => {
    event.preventDefault();
    search = document.getElementById('search').value.trim();
    page = 1;
    loadUsers();
});

document.getElementById('prev').addEventListener('click', () => {
    page -= 1;
    loadUsers();
});

document.getElementById('next').addEventListener('click', () => {
    page += 1;
    loadUsers();
});

// ---------- Start ----------

(async () => {
    try {
        const { user } = await api('/auth/me');
        if (user.role !== 'admin') {
            location.replace('home.html'); // the server blocks admin data anyway
            return;
        }
    } catch (err) {
        showMessage(err.message);
        return;
    }
    loadStats();
    loadUsers();
})();