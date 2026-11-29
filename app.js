(() => {
  'use strict';

  const STORAGE_KEY = 'sahaba_pwa_v3_state';
  const VERSION = '0.3.0';

  const defaultState = () => ({
    version: VERSION,
    settings: {
      brandName: 'SAHABA',
      brandSubtitle: 'إدارة المخزون والمبيعات والسيولة',
      currency: 'ج.م',
      openingCash: 0,
      lowStockThreshold: 3,
      allowNegativeCash: false,
      lastBackupAt: null
    },
    products: [],
    sales: [],
    transactions: []
  });

  let state = loadState();
  let activeTab = 'dashboard';
  let inventoryFilter = 'all';
  let inventorySearch = '';
  let cashflowFilter = 'all';
  let editingProductId = null;

  function uid(prefix = 'id') {
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
  }

  function num(val, fallback = 0) {
    const n = Number(val);
    return Number.isFinite(n) ? n : fallback;
  }

  function fmtMoney(val) {
    const formatted = num(val, 0).toLocaleString('ar-EG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });
    return `${formatted} ${state.settings.currency || 'ج.م'}`;
  }

  function fmtDate(iso) {
    if (!iso) return '—';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return iso;
    return d.toLocaleString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  }

  function loadState() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultState();
      const parsed = JSON.parse(raw);
      const base = defaultState();
      return {
        ...base,
        ...parsed,
        settings: { ...base.settings, ...(parsed.settings || {}) },
        products: Array.isArray(parsed.products) ? parsed.products : [],
        sales: Array.isArray(parsed.sales) ? parsed.sales : [],
        transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
      };
    } catch {
      return defaultState();
    }
  }

  function saveState() {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  }

  function showToast(msg) {
    const container = document.getElementById('toastContainer');
    if (!container) return;
    const el = document.createElement('div');
    el.className = 'toast';
    el.textContent = msg;
    container.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 2800);
  }

  function getCurrentCash() {
    const txDelta = state.transactions.reduce((acc, tx) => {
      if (tx.type === 'in') return acc + num(tx.amount);
      if (tx.type === 'out') return acc - num(tx.amount);
      return acc;
    }, 0);
    return num(state.settings.openingCash) + txDelta;
  }

  function getInventoryCostValue() {
    return state.products.reduce((acc, p) => acc + num(p.qty) * num(p.unitCost), 0);
  }

  function getInventoryRetailValue() {
    return state.products.reduce((acc, p) => acc + num(p.qty) * num(p.sellPrice), 0);
  }

  function getExpectedStockProfit() {
    return state.products.reduce((acc, p) => {
      const unitMargin = num(p.sellPrice) - num(p.unitCost);
      return acc + num(p.qty) * unitMargin;
    }, 0);
  }

  function getLowStockProducts() {
    const threshold = num(state.settings.lowStockThreshold, 3);
    return state.products.filter((p) => num(p.qty) <= threshold);
  }

  function getMetrics() {
    const activeSales = state.sales.filter((s) => s.status !== 'cancelled');
    const totalSales = activeSales.reduce((acc, s) => acc + num(s.total), 0);
    const cogs = activeSales.reduce((acc, s) => acc + num(s.qty) * num(s.unitCostAtSale), 0);
    const itemsGrossMargin = activeSales.reduce(
      (acc, s) => acc + (num(s.unitPrice) - num(s.unitCostAtSale)) *
