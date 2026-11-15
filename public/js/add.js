// Not logged in? Go to the login page.
if (!getToken()) location.replace('index.html');

const form = document.getElementById('add-form');
const messageBox = document.getElementById('message');
const categorySelect = document.getElementById('category');
const dateInput = document.getElementById('date');
const tabExpense = document.getElementById('type-expense');
const tabIncome = document.getElementById('type-income');

let categories = [];
let type = 'expense';

function showMessage(text) {
    messageBox.textContent = text;
    messageBox.hidden = !text;
}

// Today's date in the user's own time zone, like 2026-11-15
function today() {
    const d = new Date();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${d.getFullYear()}-${mm}-${dd}`;
}

// Show only the categories that match the chosen type
function drawCategories() {
    const options = categories
        .filter((c) => c.type === type)
        .map((c) => {
            const option = document.createElement('option');
            option.value = c.id;
            option.textContent = c.name;
            return option;
        });
    categorySelect.replaceChildren(...options);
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
        await api('/transactions', {
            method: 'POST',
            body: { category_id: Number(categoryId), amount, note, transaction_date: date },
        });
        location.replace('home.html');
    } catch (err) {
        showMessage(err.message);
        button.disabled = false;
    }
});

(async () => {
    dateInput.value = today();
    try {
        const [cats, me] = await Promise.all([api('/categories'), api('/auth/me')]);
        categories = cats.categories;
        document.getElementById('currency-hint').textContent = `Saved in ${me.user.currency}`;
        drawCategories();
    } catch (err) {
        showMessage(err.message);
    }
})();