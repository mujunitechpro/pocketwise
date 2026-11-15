// Not logged in? Go to the login page.
if (!getToken()) location.replace('index.html');

const params = new URLSearchParams(location.search);
const id = params.get('id');
if (!id || !/^\d+$/.test(id)) location.replace('home.html');

const form = document.getElementById('edit-form');
const messageBox = document.getElementById('message');
const categorySelect = document.getElementById('category');
const dateInput = document.getElementById('date');
const tabExpense = document.getElementById('type-expense');
const tabIncome = document.getElementById('type-income');
const deleteButton = document.getElementById('delete');

let categories = [];
let type = 'expense';

function showMessage(text) {
    messageBox.textContent = text;
    messageBox.hidden = !text;
}

function drawCategories(selectedId) {
    const options = categories
        .filter((c) => c.type === type)
        .map((c) => {
            const option = document.createElement('option');
            option.value = c.id;
            option.textContent = c.name;
            return option;
        });
    categorySelect.replaceChildren(...options);
    if (selectedId) categorySelect.value = String(selectedId);
}

function chooseType(newType) {
    type = newType;
    tabExpense.classList.toggle('active', type === 'expense');
    tabIncome.classList.toggle('active', type === 'income');
    tabExpense.setAttribute('aria-pressed', String(type === 'expense'));
    tabIncome.setAttribute('aria-pressed', String(type === 'income'));
    drawCategories();
}

tabExpense.addEventListener('click', () => chooseType('expense'));
tabIncome.addEventListener('click', () => chooseType('income'));

form.addEventListener('submit', async (event) => {
    event.preventDefault();
    showMessage('');

    const amount = Number(document.getElementById('amount').value);
    const categoryId = categorySelect.value;
    const date = dateInput.value;
    const note = document.getElementById('note').value.trim();

    if (!Number.isFinite(amount) || amount <= 0) return showMessage('Enter an amount greater than 0');
    if (!categoryId) return showMessage('Choose a category');
    if (!date) return showMessage('Choose a date');

    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        await api(`/transactions/${id}`, {
            method: 'PUT',
            body: { category_id: Number(categoryId), amount, note, transaction_date: date },
        });
        location.replace('home.html');
    } catch (err) {
        showMessage(err.message);
        button.disabled = false;
    }
});

deleteButton.addEventListener('click', async () => {
    if (!confirm('Delete this transaction? This cannot be undone.')) return;

    deleteButton.disabled = true;
    try {
        await api(`/transactions/${id}`, { method: 'DELETE' });
        location.replace('home.html');
    } catch (err) {
        showMessage(err.message);
        deleteButton.disabled = false;
    }
});

(async () => {
    try {
        const [cats, me, tx] = await Promise.all([
            api('/categories'),
            api('/auth/me'),
            api(`/transactions/${id}`),
        ]);
        categories = cats.categories;
        const t = tx.transaction;

        document.getElementById('currency-hint').textContent = `Saved in ${me.user.currency}`;
        document.getElementById('amount').value = t.amount;
        document.getElementById('note').value = t.note || '';
        dateInput.value = t.transaction_date;

        type = t.type;
        tabExpense.classList.toggle('active', type === 'expense');
        tabIncome.classList.toggle('active', type === 'income');
        tabExpense.setAttribute('aria-pressed', String(type === 'expense'));
        tabIncome.setAttribute('aria-pressed', String(type === 'income'));
        drawCategories(t.category_id);
    } catch (err) {
        showMessage(err.message);
        form.hidden = true;
    }
})();