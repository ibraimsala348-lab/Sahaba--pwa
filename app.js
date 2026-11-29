(() => {
  'use strict';

  const STORAGE_KEY = 'sahaba_pwa_state';

  const defaultState = () => ({
    cash: 0,
    products: [],
    transactions: []
  });

  let state = loadState();
  let activeTab = 'dashboard';

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function num(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function fmt(val) {
    return `${num(val, 0).toLocaleString('ar-EG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    })} ج.م`;
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      return {
        cash: num(parsed.cash, 0),
        products: Array.isArray(parsed.products) ? parsed.products : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function getStockValue() {
    return state.products.reduce((sum, p) => sum + num(p.qty) * num(p.cost), 0);
  }

  function setTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    render();
  }

  function renderDashboard() {
    const stockValue = getStockValue();
    const recent = state.transactions.slice(0, 5);

    return `
      <section class="card">
        <h2 class="section-title">لوحة التحكم</h2>
        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-label">السيولة</div>
            <div class="kpi-value">${fmt(state.cash)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">قيمة المخزون</div>
            <div class="kpi-value">${fmt(stockValue)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">عدد الأصناف</div>
            <div class="kpi-value">${state.products.length}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">عدد الحركات</div>
            <div class="kpi-value">${state.transactions.length}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-title">آخر الحركات</h2>
        ${
          recent.length
            ? `<div class="list-stack">${recent
                .map(
                  (tx) => `
                <div class="item-row">
                  <div><strong>${tx.type === 'in' ? 'توريد' : 'سحب'}</strong> — ${tx.note || 'بدون ملاحظة'}</div>
                  <div>${tx.type === 'in' ? '+' : '-'}${fmt(tx.amount)}</div>
                </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد حركات بعد.</p>`
        }
      </section>
    `;
  }

  function renderInventory() {
    return `
      <section class="card">
        <h2 class="section-title">إضافة صنف</h2>
        <form id="addProductForm" class="stack-form">
          <label class="field">
            <span>اسم الصنف</span>
            <input id="pName" type="text" required />
          </label>
          <label class="field">
            <span>الكمية الافتتاحية</span>
            <input id="pQty" type="number" min="0" value="0" required />
          </label>
          <label class="field">
            <span>تكلفة الشراء</span>
            <input id="pCost" type="number" min="0" step="0.01" value="0" required />
          </label>
          <label class="field">
            <span>سعر البيع</span>
            <input id="pPrice" type="number" min="0" step="0.01" value="0" required />
          </label>
          <button class="btn btn-primary" type="submit">إضافة صنف</button>
        </form>
      </section>

      <section class="card">
        <h2 class="section-title">الأصناف (${state.products.length})</h2>
        ${
          state.products.length
            ? `<div class="list-stack">${state.products
                .map(
                  (p) => `
                <div class="item-row">
                  <div>
                    <strong>${p.name}</strong>
                    <div class="muted-text">الكمية: ${p.qty} | التكلفة: ${fmt(p.cost)} | البيع: ${fmt(p.price)}</div>
                  </div>
                  <button class="btn btn-danger btn-sm" type="button" data-del-p="${p.id}">حذف</button>
                </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد أصناف مسجلة.</p>`
        }
      </section>
    `;
  }

  function renderTransactions() {
    return `
      <section class="card">
        <h2 class="section-title">تسجيل حركة</h2>
        <form id="addTxForm" class="stack-form">
          <label class="field">
            <span>النوع</span>
            <select id="txType">
              <option value="in">توريد (+)</option>
              <option value="out">سحب (-)</option>
            </select>
          </label>
          <label class="field">
            <span>المبلغ</span>
            <input id="txAmount" type="number" min="0.01" step="0.01" required />
          </label>
          <label class="field">
            <span>ملاحظة</span>
            <input id="txNote" type="text" />
          </label>
          <button class="btn btn-primary" type="submit">حفظ الحركة</button>
        </form>
      </section>

      <section class="card">
        <h2 class="section-title">سجل الحركات (${state.transactions.length})</h2>
        ${
          state.transactions.length
            ? `<div class="list-stack">${state.transactions
                .map(
                  (tx) => `
                <div class="item-row">
                  <div>
                    <strong>${tx.type === 'in' ? 'توريد' : 'سحب'}</strong> — ${tx.note || 'بدون ملاحظة'}
                  </div>
                  <div>${tx.type === 'in' ? '+' : '-'}${fmt(tx.amount)}</div>
                </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد حركات مسجلة.</p>`
        }
      </section>
    `;
  }

  function render() {
    const container = document.getElementById('viewContainer');
    if (!container) return;
    if (activeTab === 'dashboard') container.innerHTML = renderDashboard();
    else if (activeTab === 'inventory') container.innerHTML = renderInventory();
    else if (activeTab === 'transactions') container.innerHTML = renderTransactions();
    bindEvents();
  }

  function bindEvents() {
    const addProductForm = document.getElementById('addProductForm');
    if (addProductForm) {
      addProductForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('pName').value.trim();
        const qty = Math.max(0, Math.floor(num(document.getElementById('pQty').value)));
        const cost = Math.max(0, num(document.getElementById('pCost').value));
        const price = Math.max(0, num(document.getElementById('pPrice').value));
        if (!name) return;

        state.products.unshift({ id: uid('p'), name, qty, cost, price });
        saveState();
        render();
      });
    }

    document.querySelectorAll('[data-del-p]').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.products = state.products.filter((p) => p.id !== btn.dataset.delP);
        saveState();
        render();
      });
    });

    const addTxForm = document.getElementById('addTxForm');
    if (addTxForm) {
      addTxForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const type = document.getElementById('txType').value;
        const amount = num(document.getElementById('txAmount').value);
        const note = document.getElementById('txNote').value.trim();
        if (amount <= 0) return;

        if (type === 'out' && state.cash < amount) {
          alert('السيولة الحالية غير كافية');
          return;
        }

        state.cash = type === 'in' ? state.cash + amount : state.cash - amount;
        state.transactions.unshift({ id: uid('tx'), type, amount, note });
        saveState();
        render();
      });
    }
  }

  function init() {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    render();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
