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

// ---------- Page elements ----------

const listBox = document.getElementById('budget-list');
const form = document.getElementById('budget-form');
const messageBox = document.getElementById('message');
const categorySelect = document.getElementById('category');
const limitInput = document.getElementById('limit');
const formTitle = document.getElementById('form-title');
const cancelEdit = document.getElementById('cancel-edit');
const nextButton = document.getElementById('next-month');

let month = currentMonth();
let currency = 'USD';

function showMessage(text) {
    messageBox.textContent = text;
    messageBox.hidden = !text;
}

// ---------- The form ----------

function resetForm() {
    form.reset();
    formTitle.textContent = 'Set a budget';
    cancelEdit.hidden = true;
}

function startEdit(budget) {
    categorySelect.value = String(budget.category_id);
    limitInput.value = budget.limit;
    formTitle.textContent = `Change ${budget.category} budget`;
    cancelEdit.hidden = false;
    form.scrollIntoView({ behavior: 'smooth' });
    limitInput.focus();
}

cancelEdit.addEventListener('click', resetForm);

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage('');

    const categoryId = categorySelect.value;
    const limit = Number(limitInput.value);

    if (!categoryId) return showMessage('Choose a category');
    if (!Number.isFinite(limit) || limit <= 0) return showMessage('Enter a limit greater than 0');

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        await api('/budgets', {
            method: 'PUT',
            body: { category_id: Number(categoryId), amount_limit: limit, month },
        });
        resetForm();
        await load();
    } catch (err) {
        showMessage(err.message);
    }
    button.disabled = false;
});

// ---------- The list ----------

async function removeBudget(budget) {
    if (!confirm(`Delete the ${budget.category} budget?`)) return;
    try {
        await api(`/budgets/${budget.id}`, { method: 'DELETE' });
        resetForm();
        await load();
    } catch (err) {
        showMessage(err.message);
    }
}

function renderBudgets(budgets) {
    if (budgets.length === 0) {
        listBox.replaceChildren(el('p', 'hint', 'No budgets for this month yet. Add one below.'));
        return;
    }

    listBox.replaceChildren(
        ...budgets.map((b) => {
            const item = el('div', 'bar-row');

            const top = el('div', 'bar-top');
            top.append(
                el('span', '', b.category),
                el('strong', '', `${money(b.spent, currency)} of ${money(b.limit, currency)}`)
            );

            const track = el('div', b.over_budget ? 'bar-track over' : 'bar-track');
            const fill = el('div', 'bar-fill');
            fill.style.width = `${Math.min(100, b.used_percent)}%`;
            track.append(fill);

            const note = b.over_budget
                ? `Over budget by ${money(Math.abs(b.remaining), currency)}`
                : `${b.used_percent}% used, ${money(b.remaining, currency)} left`;

            const actions = el('div', 'row-actions');
            const edit = el('button', 'btn btn-light btn-small', 'Edit');
            edit.type = 'button';
            edit.setAttribute('aria-label', `Edit ${b.category} budget`);
            edit.addEventListener('click', () => startEdit(b));

            const del = el('button', 'btn btn-danger btn-small', 'Delete');
            del.type = 'button';
            del.setAttribute('aria-label', `Delete ${b.category} budget`);
            del.addEventListener('click', () => removeBudget(b));
            actions.append(edit, del);

            item.append(top, track, el('p', b.over_budget ? 'hint warn' : 'hint', note), actions);
            return item;
        })
    );
}

// ---------- Loading ----------

async function load() {
    document.getElementById('month-label').textContent = monthLabel(month);
    document.getElementById('prev-month').disabled = false;
    nextButton.disabled = month >= shiftMonth(currentMonth(), 1); // budget up to one month ahead

    try {
        const data = await api(`/budgets?month=${month}`);
        renderBudgets(data.budgets);
    } catch (err) {
        showMessage(err.message);
    }
}

document.getElementById('prev-month').addEventListener('click', () => {
    month = shiftMonth(month, -1);
    resetForm();
    load();
});

nextButton.addEventListener('click', () => {
    month = shiftMonth(month, 1);
    resetForm();
    load();
});

(async () => {
    try {
        const [cats, me] = await Promise.all([api('/categories'), api('/auth/me')]);
        currency = me.user.currency;
        document.getElementById('currency-hint').textContent = `Amounts are in ${currency}`;

        categorySelect.replaceChildren(
            ...cats.categories
                .filter((c) => c.type === 'expense') // only spending can have a budget
                .map((c) => {
                    const option = document.createElement('option');
                    option.value = c.id;
                    option.textContent = c.name;
                    return option;
                })
        );
    } catch (err) {
        showMessage(err.message);
    }
    load();
})();