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
      (acc, s) => acc + (num(s.unitPrice) - num(s.unitCostAtSale)) * num(s.qty),
      0
    );
    const totalDiscounts = activeSales.reduce((acc, s) => acc + num(s.discount), 0);
    const grossProfit = itemsGrossMargin - totalDiscounts;

    const expenses = state.transactions
      .filter((tx) => tx.type === 'out' && tx.category !== 'شراء بضاعة')
      .reduce((acc, tx) => acc + num(tx.amount), 0);

    const netProfit = grossProfit - expenses;

    return {
      cash: getCurrentCash(),
      stockCost: getInventoryCostValue(),
      stockRetail: getInventoryRetailValue(),
      expectedStockProfit: getExpectedStockProfit(),
      totalSales,
      cogs,
      grossProfit,
      expenses,
      netProfit,
      activeSalesCount: activeSales.length
    };
  }

  function applyHeaderBranding() {
    const brandNameEl = document.getElementById('brandName');
    const brandSubtitleEl = document.getElementById('brandSubtitle');
    if (brandNameEl) brandNameEl.textContent = state.settings.brandName || 'SAHABA';
    if (brandSubtitleEl) {
      brandSubtitleEl.textContent =
        state.settings.brandSubtitle || 'إدارة المخزون والمبيعات والسيولة';
    }
    document.title = `${state.settings.brandName || 'SAHABA'} — إدارة مشروعك التجاري`;
  }

  function setTab(tab) {
    activeTab = tab;
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.tab === tab);
    });
    render();
  }

  function addTransaction({ type, amount, category, note = '', refSaleId = null }) {
    const amt = num(amount);
    if (amt <= 0) return { ok: false, error: 'المبلغ يجب أن يكون أكبر من صفر' };
    if (type === 'out' && !state.settings.allowNegativeCash && getCurrentCash() < amt) {
      return { ok: false, error: 'السيولة الحالية غير كافية لإتمام السحب' };
    }
    state.transactions.unshift({
      id: uid('tx'),
      type,
      amount: amt,
      category: category || (type === 'in' ? 'إيداع' : 'مصروف'),
      note: note.trim(),
      refSaleId,
      createdAt: new Date().toISOString()
    });
    saveState();
    return { ok: true };
  }

  function openSaleModal(preselectProductId = '') {
    if (!state.products.length) {
      showToast('أضف صنفًا واحدًا على الأقل من تبويب الأصناف أولًا');
      setTab('inventory');
      return;
    }
    const select = document.getElementById('saleProductId');
    select.innerHTML = state.products
      .map(
        (p) =>
          `<option value="${p.id}" ${p.id === preselectProductId ? 'selected' : ''}>${escapeHtml(
            p.name
          )} (متوفر: ${num(p.qty)} | سعر: ${num(p.sellPrice)})</option>`
      )
      .join('');

    const chosen = state.products.find((p) => p.id === select.value) || state.products[0];
    document.getElementById('saleQty').value = '1';
    document.getElementById('saleUnitPrice').value = num(chosen.sellPrice);
    document.getElementById('saleDiscount').value = '0';
    document.getElementById('saleShipping').value = '0';
    document.getElementById('saleChannel').value = '';
    document.getElementById('salePaymentMethod').value = 'نقدي';
    document.getElementById('saleStatus').value = 'delivered';
    document.getElementById('saleNote').value = '';

    updateSalePreview();
    document.getElementById('saleModal').classList.remove('hidden');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  function updateSalePreview() {
    const productId = document.getElementById('saleProductId').value;
    const product = state.products.find((p) => p.id === productId);
    const qty = Math.max(0, num(document.getElementById('saleQty').value));
    const unitPrice = Math.max(0, num(document.getElementById('saleUnitPrice').value));
    const discount = Math.max(0, num(document.getElementById('saleDiscount').value));
    const shipping = Math.max(0, num(document.getElementById('saleShipping').value));

    const subtotal = qty * unitPrice;
    const total = Math.max(0, subtotal - discount + shipping);
    const unitCost = product ? num(product.unitCost) : 0;
    const itemProfit = (unitPrice - unitCost) * qty - discount;
    const available = product ? num(product.qty) : 0;

    const preview = document.getElementById('salePreviewBox');
    preview.innerHTML = `
      <div><strong>الإجمالي المستحق للعميل:</strong> ${fmtMoney(total)}</div>
      <div><strong>ربح البضاعة التقديري:</strong> <span style="color:${
        itemProfit >= 0 ? '#4ade80' : '#f87171'
      }">${fmtMoney(itemProfit)}</span></div>
      <div class="muted-text">المتوفر في المخزون: ${available} وحدة | تكلفة الوحدة الحالية: ${fmtMoney(
      unitCost
    )}</div>
    `;
  }

  function handleSaleSubmit(e) {
    e.preventDefault();
    const productId = document.getElementById('saleProductId').value;
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    const qty = Math.floor(num(document.getElementById('saleQty').value));
    const unitPrice = Math.max(0, num(document.getElementById('saleUnitPrice').value));
    const discount = Math.max(0, num(document.getElementById('saleDiscount').value));
    const shipping = Math.max(0, num(document.getElementById('saleShipping').value));
    const channel = document.getElementById('saleChannel').value.trim();
    const paymentMethod = document.getElementById('salePaymentMethod').value;
    const status = document.getElementById('saleStatus').value;
    const note = document.getElementById('saleNote').value.trim();

    if (qty <= 0) {
      showToast('أدخل كمية صحيحة أكبر من صفر');
      return;
    }
    if (qty > num(product.qty)) {
      showToast(`الكمية المطلوبة (${qty}) أكبر من المتوفر (${product.qty})`);
      return;
    }

    const total = Math.max(0, qty * unitPrice - discount + shipping);
    const saleId = uid('sale');

    product.qty = num(product.qty) - qty;

    let txId = null;
    if (status === 'delivered') {
      const txResult = addTransaction({
        type: 'in',
        amount: total,
        category: 'مبيعات',
        note: `طلب #${saleId.slice(-5)} — ${product.name} (${qty})${note ? ` — ${note}` : ''}`,
        refSaleId: saleId
      });
      if (!txResult.ok) {
        product.qty = num(product.qty) + qty;
        saveState();
        showToast(txResult.error);
        return;
      }
      txId = state.transactions[0]?.id || null;
    }

    state.sales.unshift({
      id: saleId,
      productId: product.id,
      productName: product.name,
      qty,
      unitPrice,
      unitCostAtSale: num(product.unitCost),
      discount,
      shipping,
      total,
      channel,
      paymentMethod,
      status,
      note,
      txId,
      createdAt: new Date().toISOString()
    });

    saveState();
    closeModal('saleModal');
    showToast('تم تسجيل الطلب بنجاح');
    render();
  }

  function deliverSale(saleId) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale || sale.status !== 'pending') return;

    const txResult = addTransaction({
      type: 'in',
      amount: sale.total,
      category: 'مبيعات',
      note: `تأكيد تسليم طلب #${sale.id.slice(-5)} — ${sale.productName} (${sale.qty})`,
      refSaleId: sale.id
    });
    if (!txResult.ok) {
      showToast(txResult.error);
      return;
    }

    sale.status = 'delivered';
    sale.txId = state.transactions[0]?.id || null;
    saveState();
    showToast('تم تأكيد التسليم وإضافة الإيراد للسيولة');
    render();
  }

  function cancelSale(saleId) {
    const sale = state.sales.find((s) => s.id === saleId);
    if (!sale || sale.status === 'cancelled') return;

    const prod = state.products.find((p) => p.id === sale.productId);
    if (prod) {
      prod.qty = num(prod.qty) + num(sale.qty);
    }

    if (sale.txId) {
      state.transactions = state.transactions.filter((tx) => tx.id !== sale.txId);
    }

    sale.status = 'cancelled';
    sale.txId = null;
    saveState();
    showToast('تم إلغاء الطلب وإرجاع الكمية للمخزون');
    render();
  }

  function openRestockModal(productId) {
    const p = state.products.find((item) => item.id === productId);
    if (!p) return;
    document.getElementById('restockProductId').value = p.id;
    document.getElementById('restockProductInfo').textContent = `الصنف: ${p.name} | الكمية الحالية: ${p.qty} | متوسط التكلفة الحالي: ${fmtMoney(
      p.unitCost
    )}`;
    document.getElementById('restockQty').value = '1';
    document.getElementById('restockUnitCost').value = num(p.unitCost);
    document.getElementById('restockDeductCash').checked = true;
    document.getElementById('restockNote').value = '';
    document.getElementById('restockModal').classList.remove('hidden');
  }

  function handleRestockSubmit(e) {
    e.preventDefault();
    const id = document.getElementById('restockProductId').value;
    const p = state.products.find((item) => item.id === id);
    if (!p) return;

    const addQty = Math.floor(num(document.getElementById('restockQty').value));
    const batchCost = Math.max(0, num(document.getElementById('restockUnitCost').value));
    const deductCash = document.getElementById('restockDeductCash').checked;
    const note = document.getElementById('restockNote').value.trim();

    if (addQty <= 0) {
      showToast('أدخل كمية توريد صحيحة');
      return;
    }

    const totalBatchCost = addQty * batchCost;
    if (deductCash && totalBatchCost > 0) {
      const txRes = addTransaction({
        type: 'out',
        amount: totalBatchCost,
        category: 'شراء بضاعة',
        note: `توريد ${p.name} (${addQty} × ${batchCost})${note ? ` — ${note}` : ''}`
      });
      if (!txRes.ok) {
        showToast(txRes.error);
        return;
      }
    }

    const oldQty = Math.max(0, num(p.qty));
    const oldCost = Math.max(0, num(p.unitCost));
    const newQty = oldQty + addQty;
    const weightedCost =
      newQty > 0 ? (oldQty * oldCost + addQty * batchCost) / newQty : batchCost;

    p.qty = newQty;
    p.unitCost = Number(weightedCost.toFixed(4));
    saveState();
    closeModal('restockModal');
    showToast('تم توريد المخزون وتحديث متوسط التكلفة');
    render();
  }

  function exportJsonBackup() {
    state.settings.lastBackupAt = new Date().toISOString();
    saveState();
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `sahaba-backup-${new Date().toISOString().slice(0, 10)}.json`);
    showToast('تم تصدير النسخة الاحتياطية JSON');
    if (activeTab === 'settings') render();
  }

  function importJsonBackup(file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result || '{}'));
        const base = defaultState();
        state = {
          ...base,
          ...parsed,
          settings: { ...base.settings, ...(parsed.settings || {}) },
          products: Array.isArray(parsed.products) ? parsed.products : [],
          sales: Array.isArray(parsed.sales) ? parsed.sales : [],
          transactions: Array.isArray(parsed.transactions) ? parsed.transactions : []
        };
        saveState();
        applyHeaderBranding();
        showToast('تم استيراد النسخة الاحتياطية بنجاح');
        render();
      } catch {
        showToast('ملف JSON غير صالح');
      }
    };
    reader.readAsText(file);
  }

  function exportSalesCsv() {
    const headers = [
      'رقم الطلب',
      'التاريخ',
      'الصنف',
      'الكمية',
      'سعر الوحدة',
      'الخصم',
      'الشحن',
      'الإجمالي',
      'الحالة',
      'القناة',
      'طريقة التحصيل',
      'ملاحظة'
    ];
    const rows = state.sales.map((s) => [
      s.id,
      fmtDate(s.createdAt),
      s.productName,
      s.qty,
      s.unitPrice,
      s.discount,
      s.shipping,
      s.total,
      s.status === 'delivered' ? 'تم التسليم' : s.status === 'pending' ? 'قيد التجهيز' : 'ملغي',
      s.channel || '',
      s.paymentMethod || '',
      s.note || ''
    ]);
    const csvContent =
      '\uFEFF' +
      [headers, ...rows]
        .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
        .join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    downloadBlob(blob, `sahaba-sales-${new Date().toISOString().slice(0, 10)}.csv`);
    showToast('تم تصدير سجل المبيعات CSV');
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function escapeHtml(str) {
    return String(str ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function renderDashboard() {
    const m = getMetrics();
    const lowStock = getLowStockProducts();
    const recentTx = state.transactions.slice(0, 5);

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="section-title">لوحة التحكم</h2>
          <button class="btn btn-primary btn-sm" type="button" id="dashNewSaleBtn">＋ بيع جديد</button>
        </div>
        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-label">السيولة الحالية</div>
            <div class="kpi-value positive">${fmtMoney(m.cash)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">قيمة المخزون بالتكلفة</div>
            <div class="kpi-value info">${fmtMoney(m.stockCost)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">إجمالي المبيعات</div>
            <div class="kpi-value">${fmtMoney(m.totalSales)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">صافي الربح المحقق</div>
            <div class="kpi-value ${m.netProfit >= 0 ? 'positive' : 'negative'}">${fmtMoney(
      m.netProfit
    )}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="section-title">تنبيهات نواقص المخزون (${lowStock.length})</h2>
          <button class="btn btn-ghost btn-sm" type="button" data-goto-tab="inventory">إدارة الأصناف</button>
        </div>
        ${
          lowStock.length
            ? `<div class="list-stack">${lowStock
                .map(
                  (p) => `
                <div class="item-row">
                  <div class="item-top">
                    <div>
                      <div class="item-title">${escapeHtml(p.name)}</div>
                      <div class="item-meta">
                        <span>المتبقي: <strong>${num(p.qty)}</strong></span>
                        <span>حد التنبيه: ${num(state.settings.lowStockThreshold, 3)}</span>
                      </div>
                    </div>
                    <span class="badge ${num(p.qty) === 0 ? 'badge-danger' : 'badge-warn'}">${
                    num(p.qty) === 0 ? 'نافد' : 'منخفض'
                  }</span>
                  </div>
                  <div class="item-actions">
                    <button class="btn btn-secondary btn-sm" type="button" data-restock="${
                      p.id
                    }">توريد كمية</button>
                  </div>
                </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد أصناف منخفضة أو نافدة حاليًا.</p>`
        }
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="section-title">آخر الحركات المالية</h2>
          <button class="btn btn-ghost btn-sm" type="button" data-goto-tab="cashflow">عرض الكل</button>
        </div>
        ${
          recentTx.length
            ? `<div class="list-stack">${recentTx
                .map(
                  (tx) => `
                <div class="item-row">
                  <div class="item-top">
                    <div>
                      <div class="item-title">${escapeHtml(tx.category)} — ${
                    tx.type === 'in' ? 'توريد/إيراد' : 'سحب/مصروف'
                  }</div>
                      <div class="item-meta">
                        <sp