// Not logged in? Go to the login page.
if (!getToken()) location.replace('index.html');

// ---------- Small helpers ----------

function currentMonth() {
    const d = new Date();
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function shiftMonth(month, delta) {
    const [y, m] = month.split('-').map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

function monthLabel(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'long', year: 'numeric' });
}

function money(amount, currency) {
    try {
        return new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
    } catch (err) {
        return `${currency} ${Number(amount).toFixed(2)}`;
    }
}

// Builds an element and sets its text safely (never as HTML)
function el(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== undefined) node.textContent = text;
    return node;
}

function setText(id, text) {
    document.getElementById(id).textContent = text;
}

function showMessage(text) {
    const box = document.getElementById('message');
    box.textContent = text;
    box.hidden = !text;
}

function emptyNote(container, text) {
    container.replaceChildren(el('p', 'hint', text));
}

// ---------- Drawing each section ----------

function renderTotals(summary) {
    setText('balance', money(summary.balance, summary.currency));
    setText('income', money(summary.income, summary.currency));
    setText('expenses', money(summary.expenses, summary.currency));
}

function renderCategories(summary) {
    const box = document.getElementById('categories');
    const rows = summary.spending_by_category;
    if (rows.length === 0) return emptyNote(box, 'No spending this month yet.');

    const biggest = rows[0].total; // the list is sorted, largest first
    box.replaceChildren(
        ...rows.map((row) => {
            const item = el('div', 'bar-row');
            const top = el('div', 'bar-top');
            top.append(el('span', '', row.category), el('strong', '', money(row.total, summary.currency)));

            const track = el('div', 'bar-track');
            const fill = el('div', 'bar-fill');
            fill.style.width = `${Math.max(4, Math.round((row.total / biggest) * 100))}%`;
            track.append(fill);

            item.append(top, track);
            return item;
        })
    );
}

function renderBudgets(summary) {
    const box = document.getElementById('budgets');
    if (summary.budgets.length === 0) return emptyNote(box, 'No budgets set for this month.');

    box.replaceChildren(
        ...summary.budgets.map((b) => {
            const item = el('div', 'bar-row');
            const top = el('div', 'bar-top');
            top.append(
                el('span', '', b.category),
                el('strong', '', `${money(b.spent, summary.currency)} of ${money(b.limit, summary.currency)}`)
            );

            const track = el('div', b.over_budget ? 'bar-track over' : 'bar-track');
            const fill = el('div', 'bar-fill');
            fill.style.width = `${Math.min(100, b.used_percent)}%`;
            track.append(fill);

            const note = b.over_budget
                ? `Over budget by ${money(Math.abs(b.remaining), summary.currency)}`
                : `${b.used_percent}% used, ${money(b.remaining, summary.currency)} left`;

            item.append(top, track, el('p', b.over_budget ? 'hint warn' : 'hint', note));
            return item;
        })
    );
}

function renderTransactions(list, currency) {
    const box = document.getElementById('transactions');
    if (list.length === 0) {
        box.replaceChildren(el('li', 'hint', 'No transactions this month yet.'));
        return;
    }

    box.replaceChildren(
        ...list.slice(0, 10).map((t) => {
            const isIncome = t.type === 'income';
            const item = el('li');

            const link = el('a', 'tx');
            link.href = `edit.html?id=${encodeURIComponent(t.id)}`;

            const left = el('div', 'tx-info');
            left.append(
                el('strong', '', t.note || t.category),
                el('span', 'hint', `${t.category} \u00b7 ${t.transaction_date}`)
            );

            const sign = isIncome ? '+' : '-';
            const amount = el('strong', isIncome ? 'tx-amount in' : 'tx-amount', `${sign}${money(Number(t.amount), currency)}`);

            link.append(left, amount);
            item.append(link);
            return item;
        })
    );
}

// ---------- Charts ----------

const COLORS = ['#0F766E', '#F59E0B', '#6366F1', '#EF4444', '#0EA5E9', '#84CC16', '#EC4899', '#8B5CF6', '#64748B', '#F97316', '#14B8A6'];
let doughnutChart = null;
let trendChart = null;

function renderDoughnut(summary) {
    if (typeof Chart === 'undefined') return;
    const canvas = document.getElementById('doughnut');
    const empty = document.getElementById('doughnut-empty');
    const rows = summary.spending_by_category;

    if (doughnutChart) { doughnutChart.destroy(); doughnutChart = null; }
    canvas.parentElement.hidden = rows.length === 0;
    empty.hidden = rows.length > 0;
    if (rows.length === 0) return;

    doughnutChart = new Chart(canvas, {
        type: 'doughnut',
        data: {
            labels: rows.map((r) => r.category),
            datasets: [{
                data: rows.map((r) => r.total),
                backgroundColor: rows.map((_, i) => COLORS[i % COLORS.length]),
            }],
        },
        options: {
            maintainAspectRatio: false,
            plugins: { legend: { position: 'bottom' } },
        },
    });
}

function shortMonth(month) {
    const [y, m] = month.split('-').map(Number);
    return new Date(y, m - 1, 1).toLocaleDateString(undefined, { month: 'short' });
}

function renderTrend(trend) {
    if (typeof Chart === 'undefined') return;
    if (trendChart) { trendChart.destroy(); trendChart = null; }

    trendChart = new Chart(document.getElementById('trend'), {
        type: 'bar',
        data: {
            labels: trend.months.map((x) => shortMonth(x.month)),
            datasets: [
                { label: 'Income', data: trend.months.map((x) => x.income), backgroundColor: '#0F766E' },
                { label: 'Spending', data: trend.months.map((x) => x.expenses), backgroundColor: '#F59E0B' },
            ],
        },
        options: {
            maintainAspectRatio: false,
            scales: { y: { beginAtZero: true } },
            plugins: { legend: { position: 'bottom' } },
        },
    });
}

async function loadTrend() {
    try {
        renderTrend(await api(`/summary/trend?month=${month}`));
    } catch (err) {
        console.error(err.message);
    }
}

// ---------- Loading data ----------

let month = currentMonth();

async function load() {
    setText('month-label', monthLabel(month));
    document.getElementById('next-month').disabled = month >= currentMonth();
    showMessage('');

    try {
        const [summary, tx] = await Promise.all([
            api(`/summary?month=${month}`),
            api(`/transactions?month=${month}`),
        ]);
        renderTotals(summary);
        renderCategories(summary);
        renderDoughnut(summary);
        renderBudgets(summary);
        renderTransactions(tx.transactions, summary.currency);
    } catch (err) {
        showMessage(err.message);
    }

    loadTrend();
}

document.getElementById('prev-month').addEventListener('click', () => {
    month = shiftMonth(month, -1);
    load();
});

document.getElementById('next-month').addEventListener('click', () => {
    month = shiftMonth(month, 1);
    load();
});

document.getElementById('logout').addEventListener('click', () => {
    clearSession();
    location.replace('index.html');
});

(async () => {
    try {
        const { user } = await api('/auth/me');
        setText('greeting', `Hello, ${user.name}`);
        if (user.role === 'admin') document.getElementById('admin-link').hidden = false;
    } catch (err) {
        console.error(err.message);
    }
})();

load();