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
    document.getElementById('brandName').textContent = state.settings.brandName || 'SAHABA';
    document.getElementById('brandSubtitle').textContent =
      state.settings.brandSubtitle || 'إدارة المخزون والمبيعات والسيولة';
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
    document.getElementById(id).classList.add('hidden');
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
                        <span>${fmtDate(tx.createdAt)}</span>
                        ${tx.note ? `<span>${escapeHtml(tx.note)}</span>` : ''}
                      </div>
                    </div>
                    <strong style="color:${tx.type === 'in' ? '#4ade80' : '#f87171'}">${
                    tx.type === 'in' ? '+' : '-'
                  }${fmtMoney(tx.amount)}</strong>
                  </div>
                </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد حركات مالية مسجلة بعد.</p>`
        }
      </section>
    `;
  }

  function renderInventory() {
    const editing = editingProductId
      ? state.products.find((p) => p.id === editingProductId)
      : null;
    const threshold = num(state.settings.lowStockThreshold, 3);

    const filtered = state.products.filter((p) => {
      const q = inventorySearch.trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(p.name || '').toLowerCase().includes(q) ||
        String(p.sku || '').toLowerCase().includes(q);
      if (!matchesSearch) return false;
      if (inventoryFilter === 'low') return num(p.qty) <= threshold;
      if (inventoryFilter === 'available') return num(p.qty) > threshold;
      return true;
    });

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="section-title">${editing ? 'تعديل صنف' : 'إضافة صنف جديد'}</h2>
          ${
            editing
              ? `<button class="btn btn-ghost btn-sm" type="button" id="cancelEditProductBtn">إلغاء التعديل</button>`
              : ''
          }
        </div>
        <form id="productForm" class="stack-form">
          <div class="grid-2">
            <label class="field">
              <span>اسم الصنف *</span>
              <input id="prodName" type="text" value="${escapeHtml(
                editing ? editing.name : ''
              )}" placeholder="مثال: فواحة H2O 300مل" required />
            </label>
            <label class="field">
              <span>كود الصنف (SKU)</span>
              <input id="prodSku" type="text" value="${escapeHtml(
                editing ? editing.sku || '' : ''
              )}" placeholder="اختياري" />
            </label>
          </div>
          <div class="grid-2">
            <label class="field">
              <span>الكمية الحالية *</span>
              <input id="prodQty" type="number" min="0" step="1" value="${
                editing ? num(editing.qty) : 0
              }" required />
            </label>
            <label class="field">
              <span>تكلفة الوحدة *</span>
              <input id="prodCost" type="number" min="0" step="0.01" value="${
                editing ? num(editing.unitCost) : 0
              }" required />
            </label>
          </div>
          <label class="field">
            <span>سعر البيع للوحدة *</span>
            <input id="prodPrice" type="number" min="0" step="0.01" value="${
              editing ? num(editing.sellPrice) : 0
            }" required />
          </label>
          <button class="btn btn-primary" type="submit">${
            editing ? 'حفظ تعديلات الصنف' : 'إضافة الصنف إلى المخزون'
          }</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="section-title">قائمة الأصناف (${filtered.length})</h2>
        </div>
        <div class="field">
          <input id="prodSearchInput" type="search" value="${escapeHtml(
            inventorySearch
          )}" placeholder="ابحث باسم الصنف أو الكود (SKU)..." />
        </div>
        <div class="filter-row">
          <button class="chip ${
            inventoryFilter === 'all' ? 'active' : ''
          }" type="button" data-inv-filter="all">الكل (${state.products.length})</button>
          <button class="chip ${
            inventoryFilter === 'low' ? 'active' : ''
          }" type="button" data-inv-filter="low">منخفض أو نافد</button>
          <button class="chip ${
            inventoryFilter === 'available' ? 'active' : ''
          }" type="button" data-inv-filter="available">متوفر</button>
        </div>

        ${
          filtered.length
            ? `<div class="list-stack">${filtered
                .map((p) => {
                  const unitProfit = num(p.sellPrice) - num(p.unitCost);
                  const isOut = num(p.qty) === 0;
                  const isLow = !isOut && num(p.qty) <= threshold;
                  return `
                    <div class="item-row">
                      <div class="item-top">
                        <div>
                          <div class="item-title">${escapeHtml(p.name)} ${
                    p.sku ? `<span class="muted-text">[${escapeHtml(p.sku)}]</span>` : ''
                  }</div>
                          <div class="item-meta">
                            <span>الكمية: <strong>${num(p.qty)}</strong></span>
                            <span>التكلفة: ${fmtMoney(p.unitCost)}</span>
                            <span>البيع: ${fmtMoney(p.sellPrice)}</span>
                            <span>ربح الوحدة: <strong style="color:${
                              unitProfit >= 0 ? '#4ade80' : '#f87171'
                            }">${fmtMoney(unitProfit)}</strong></span>
                          </div>
                        </div>
                        <span class="badge ${
                          isOut ? 'badge-danger' : isLow ? 'badge-warn' : 'badge-ok'
                        }">${isOut ? 'نافد' : isLow ? 'منخفض' : 'متوفر'}</span>
                      </div>
                      <div class="item-actions">
                        <button class="btn btn-primary btn-sm" type="button" data-quick-sale-prod="${
                          p.id
                        }">بيع</button>
                        <button class="btn btn-secondary btn-sm" type="button" data-restock="${
                          p.id
                        }">توريد</button>
                        <button class="btn btn-ghost btn-sm" type="button" data-edit-prod="${
                          p.id
                        }">تعديل</button>
                        <button class="btn btn-danger btn-sm" type="button" data-del-prod="${
                          p.id
                        }">حذف</button>
                      </div>
                    </div>`;
                })
                .join('')}</div>`
            : `<p class="muted-text">لا توجد أصناف مطابقة للبحث أو التصفية.</p>`
        }
      </section>
    `;
  }

  function renderSales() {
    return `
      <section class="card">
        <div class="card-header">
          <h2 class="section-title">المبيعات والطلبات (${state.sales.length})</h2>
          <div class="item-actions">
            <button class="btn btn-ghost btn-sm" type="button" id="exportSalesCsvBtn">تصدير CSV</button>
            <button class="btn btn-primary btn-sm" type="button" id="salesNewBtn">＋ طلب جديد</button>
          </div>
        </div>
        ${
          state.sales.length
            ? `<div class="list-stack">${state.sales
                .map((s) => {
                  const statusBadge =
                    s.status === 'delivered'
                      ? '<span class="badge badge-ok">تم التسليم</span>'
                      : s.status === 'pending'
                      ? '<span class="badge badge-warn">قيد التجهيز</span>'
                      : '<span class="badge badge-danger">ملغي</span>';
                  return `
                    <div class="item-row">
                      <div class="item-top">
                        <div>
                          <div class="item-title">${escapeHtml(s.productName)} × ${num(
                    s.qty
                  )} — <strong>${fmtMoney(s.total)}</strong></div>
                          <div class="item-meta">
                            <span>${fmtDate(s.createdAt)}</span>
                            ${s.channel ? `<span>القناة: ${escapeHtml(s.channel)}</span>` : ''}
                            ${
                              s.paymentMethod
                                ? `<span>التحصيل: ${escapeHtml(s.paymentMethod)}</span>`
                                : ''
                            }
                            ${s.note ? `<span>${escapeHtml(s.note)}</span>` : ''}
                          </div>
                        </div>
                        ${statusBadge}
                      </div>
                      <div class="item-actions">
                        ${
                          s.status === 'pending'
                            ? `<button class="btn btn-primary btn-sm" type="button" data-deliver-sale="${s.id}">تأكيد التسليم</button>`
                            : ''
                        }
                        ${
                          s.status !== 'cancelled'
                            ? `<button class="btn btn-danger btn-sm" type="button" data-cancel-sale="${s.id}">إلغاء الطلب</button>`
                            : ''
                        }
                      </div>
                    </div>`;
                })
                .join('')}</div>`
            : `<p class="muted-text">لم يتم تسجيل أي طلبات بيع بعد.</p>`
        }
      </section>
    `;
  }

  function renderCashflow() {
    const filtered = state.transactions.filter((tx) => {
      if (cashflowFilter === 'in') return tx.type === 'in';
      if (cashflowFilter === 'out') return tx.type === 'out';
      return true;
    });

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="section-title">السيولة والحركات المالية</h2>
          <span class="badge badge-info">الرصيد: ${fmtMoney(getCurrentCash())}</span>
        </div>
        <form id="txForm" class="stack-form">
          <div class="grid-2">
            <label class="field">
              <span>نوع الحركة *</span>
              <select id="txType" required>
                <option value="in">توريد / إيداع (+)</option>
                <option value="out">سحب / مصروف (-)</option>
              </select>
            </label>
            <label class="field">
              <span>المبلغ *</span>
              <input id="txAmount" type="number" min="0.01" step="0.01" required />
            </label>
          </div>
          <div class="grid-2">
            <label class="field">
              <span>التصنيف *</span>
              <input id="txCategory" type="text" value="مصروف تشغيلي" required />
            </label>
            <label class="field">
              <span>ملاحظة</span>
              <input id="txNote" type="text" placeholder="اختياري" />
            </label>
          </div>
          <button class="btn btn-primary" type="submit">تسجيل الحركة المالية</button>
        </form>
      </section>

      <section class="card">
        <div class="card-header">
          <h2 class="section-title">سجل الحركات (${filtered.length})</h2>
        </div>
        <div class="filter-row">
          <button class="chip ${
            cashflowFilter === 'all' ? 'active' : ''
          }" type="button" data-tx-filter="all">الكل</button>
          <button class="chip ${
            cashflowFilter === 'in' ? 'active' : ''
          }" type="button" data-tx-filter="in">توريد</button>
          <button class="chip ${
            cashflowFilter === 'out' ? 'active' : ''
          }" type="button" data-tx-filter="out">سحب</button>
        </div>

        ${
          filtered.length
            ? `<div class="list-stack">${filtered
                .map(
                  (tx) => `
                  <div class="item-row">
                    <div class="item-top">
                      <div>
                        <div class="item-title">${escapeHtml(tx.category)}</div>
                        <div class="item-meta">
                          <span>${fmtDate(tx.createdAt)}</span>
                          ${tx.note ? `<span>${escapeHtml(tx.note)}</span>` : ''}
                        </div>
                      </div>
                      <strong style="color:${tx.type === 'in' ? '#4ade80' : '#f87171'}">${
                    tx.type === 'in' ? '+' : '-'
                  }${fmtMoney(tx.amount)}</strong>
                    </div>
                    <div class="item-actions">
                      <button class="btn btn-danger btn-sm" type="button" data-del-tx="${
                        tx.id
                      }">حذف الحركة</button>
                    </div>
                  </div>`
                )
                .join('')}</div>`
            : `<p class="muted-text">لا توجد حركات مطابقة.</p>`
        }
      </section>
    `;
  }

  function buildReportSummaryText(m) {
    return [
      `ملخص تقرير ${state.settings.brandName || 'SAHABA'}`,
      `إجمالي المبيعات: ${fmtMoney(m.totalSales)}`,
      `تكلفة البضاعة المباعة (COGS): ${fmtMoney(m.cogs)}`,
      `مجمل ربح المبيعات: ${fmtMoney(m.grossProfit)}`,
      `المصروفات المسجلة: ${fmtMoney(m.expenses)}`,
      `صافي الربح: ${fmtMoney(m.netProfit)}`,
      `السيولة الحالية: ${fmtMoney(m.cash)}`,
      `قيمة المخزون بالتكلفة: ${fmtMoney(m.stockCost)}`,
      `قيمة المخزون بسعر البيع: ${fmtMoney(m.stockRetail)}`,
      `الربح المتوقع من بيع المخزون الحالي: ${fmtMoney(m.expectedStockProfit)}`
    ].join('\n');
  }

  function renderReports() {
    const m = getMetrics();
    const productPerf = state.products.map((p) => {
      const pSales = state.sales.filter((s) => s.productId === p.id && s.status !== 'cancelled');
      const soldQty = pSales.reduce((acc, s) => acc + num(s.qty), 0);
      const revenue = pSales.reduce((acc, s) => acc + num(s.total), 0);
      const profit = pSales.reduce(
        (acc, s) => acc + (num(s.unitPrice) - num(s.unitCostAtSale)) * num(s.qty) - num(s.discount),
        0
      );
      return { name: p.name, qty: num(p.qty), soldQty, revenue, profit };
    });

    return `
      <section class="card">
        <div class="card-header">
          <h2 class="section-title">التقارير المالية والأرباح</h2>
          <button class="btn btn-secondary btn-sm" type="button" id="copyReportBtn">نسخ ملخص التقرير</button>
        </div>
        <div class="kpi-grid">
          <div class="kpi-box">
            <div class="kpi-label">إجمالي المبيعات</div>
            <div class="kpi-value">${fmtMoney(m.totalSales)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">تكلفة البضاعة المباعة (COGS)</div>
            <div class="kpi-value">${fmtMoney(m.cogs)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">مجمل ربح المبيعات</div>
            <div class="kpi-value positive">${fmtMoney(m.grossProfit)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">المصروفات المسجلة</div>
            <div class="kpi-value negative">${fmtMoney(m.expenses)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">صافي الربح</div>
            <div class="kpi-value ${m.netProfit >= 0 ? 'positive' : 'negative'}">${fmtMoney(
      m.netProfit
    )}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">قيمة المخزون بسعر البيع</div>
            <div class="kpi-value info">${fmtMoney(m.stockRetail)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">قيمة المخزون بالتكلفة</div>
            <div class="kpi-value">${fmtMoney(m.stockCost)}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">الربح المتوقع من بيع المخزون الحالي</div>
            <div class="kpi-value positive">${fmtMoney(m.expectedStockProfit)}</div>
          </div>
        </div>
      </section>

      <section class="card">
        <h2 class="section-title">أداء كل صنف</h2>
        ${
          productPerf.length
            ? `<div class="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>الصنف</th>
                      <th>المتاح</th>
                      <th>المباع</th>
                      <th>الإيراد</th>
                      <th>الربح</th>
                    </tr>
                  </thead>
                  <tbody>
                    ${productPerf
                      .map(
                        (row) => `
                      <tr>
                        <td>${escapeHtml(row.name)}</td>
                        <td>${row.qty}</td>
                        <td>${row.soldQty}</td>
                        <td>${fmtMoney(row.revenue)}</td>
                        <td style="color:${row.profit >= 0 ? '#4ade80' : '#f87171'}">${fmtMoney(
                          row.profit
                        )}</td>
                      </tr>`
                      )
                      .join('')}
                  </tbody>
                </table>
              </div>`
            : `<p class="muted-text">أضف أصنافًا لعرض جدول الأداء.</p>`
        }
      </section>
    `;
  }

  function renderSettings() {
    const s = state.settings;
    return `
      <section class="card">
        <h2 class="section-title">إعدادات المشروع</h2>
        <form id="settingsForm" class="stack-form">
          <div class="grid-2">
            <label class="field">
              <span>اسم المشروع *</span>
              <input id="setBrandName" type="text" value="${escapeHtml(
                s.brandName
              )}" required />
            </label>
            <label class="field">
              <span>العملة</span>
              <input id="setCurrency" type="text" value="${escapeHtml(
                s.currency || 'ج.م'
              )}" required />
            </label>
          </div>
          <label class="field">
            <span>وصف مختصر أسفل الاسم</span>
            <input id="setSubtitle" type="text" value="${escapeHtml(s.brandSubtitle || '')}" />
          </label>
          <div class="grid-2">
            <label class="field">
              <span>السيولة الافتتاحية</span>
              <input id="setOpeningCash" type="number" step="0.01" value="${num(
                s.openingCash
              )}" />
            </label>
            <label class="field">
              <span>حد تنبيه انخفاض المخزون</span>
              <input id="setLowStock" type="number" min="0" step="1" value="${num(
                s.lowStockThreshold,
                3
              )}" />
            </label>
          </div>
          <label class="checkbox-row">
            <input id="setAllowNegCash" type="checkbox" ${
              s.allowNegativeCash ? 'checked' : ''
            } />
            <span>السماح بالسحب عند انخفاض الرصيد عن المبلغ المطلوب</span>
          </label>
          <button class="btn btn-primary" type="submit">حفظ الإعدادات</button>
        </form>
      </section>

      <section class="card">
        <h2 class="section-title">النسخ الاحتياطي والتصدير</h2>
        <p class="muted-text">آخر تصدير للنسخة الاحتياطية JSON: <strong>${
          s.lastBackupAt ? fmtDate(s.lastBackupAt) : 'لم يتم التصدير بعد'
        }</strong></p>
        <div class="item-actions">
          <button class="btn btn-primary btn-sm" type="button" id="exportJsonBtn">تصدير نسخة JSON</button>
          <label class="btn btn-secondary btn-sm" style="cursor:pointer;">
            استيراد نسخة JSON
            <input id="importJsonInput" type="file" accept="application/json" hidden />
          </label>
          <button class="btn btn-ghost btn-sm" type="button" id="settingsExportCsvBtn">تصدير مبيعات CSV</button>
        </div>
      </section>
    `;
  }

  function render() {
    applyHeaderBranding();
    const container = document.getElementById('viewContainer');
    if (activeTab === 'dashboard') container.innerHTML = renderDashboard();
    else if (activeTab === 'inventory') container.innerHTML = renderInventory();
    else if (activeTab === 'sales') container.innerHTML = renderSales();
    else if (activeTab === 'cashflow') container.innerHTML = renderCashflow();
    else if (activeTab === 'reports') container.innerHTML = renderReports();
    else if (activeTab === 'settings') container.innerHTML = renderSettings();
    bindDynamicEvents();
  }

  function bindDynamicEvents() {
    document.querySelectorAll('[data-goto-tab]').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.gotoTab));
    });

    document.querySelectorAll('[data-restock]').forEach((btn) => {
      btn.addEventListener('click', () => openRestockModal(btn.dataset.restock));
    });

    document.querySelectorAll('[data-quick-sale-prod]').forEach((btn) => {
      btn.addEventListener('click', () => openSaleModal(btn.dataset.quickSaleProd));
    });

    const dashNewSaleBtn = document.getElementById('dashNewSaleBtn');
    if (dashNewSaleBtn) dashNewSaleBtn.addEventListener('click', () => openSaleModal());

    const salesNewBtn = document.getElementById('salesNewBtn');
    if (salesNewBtn) salesNewBtn.addEventListener('click', () => openSaleModal());

    const exportSalesCsvBtn = document.getElementById('exportSalesCsvBtn');
    if (exportSalesCsvBtn) exportSalesCsvBtn.addEventListener('click', exportSalesCsv);

    const settingsExportCsvBtn = document.getElementById('settingsExportCsvBtn');
    if (settingsExportCsvBtn) settingsExportCsvBtn.addEventListener('click', exportSalesCsv);

    const exportJsonBtn = document.getElementById('exportJsonBtn');
    if (exportJsonBtn) exportJsonBtn.addEventListener('click', exportJsonBackup);

    const importJsonInput = document.getElementById('importJsonInput');
    if (importJsonInput) {
      importJsonInput.addEventListener('change', (e) => {
        if (e.target.files?.[0]) importJsonBackup(e.target.files[0]);
      });
    }

    const copyReportBtn = document.getElementById('copyReportBtn');
    if (copyReportBtn) {
      copyReportBtn.addEventListener('click', async () => {
        const text = buildReportSummaryText(getMetrics());
        try {
          await navigator.clipboard.writeText(text);
          showToast('تم نسخ ملخص التقرير');
        } catch {
          showToast('تعذر النسخ التلقائي على هذا المتصفح');
        }
      });
    }

    const productForm = document.getElementById('productForm');
    if (productForm) {
      productForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const name = document.getElementById('prodName').value.trim();
        const sku = document.getElementById('prodSku').value.trim();
        const qty = Math.max(0, Math.floor(num(document.getElementById('prodQty').value)));
        const unitCost = Math.max(0, num(document.getElementById('prodCost').value));
        const sellPrice = Math.max(0, num(document.getElementById('prodPrice').value));
        if (!name) return;

        if (editingProductId) {
          const idx = state.products.findIndex((p) => p.id === editingProductId);
          if (idx !== -1) {
            state.products[idx] = {
              ...state.products[idx],
              name,
              sku,
              qty,
              unitCost,
              sellPrice
            };
          }
          editingProductId = null;
          showToast('تم حفظ تعديلات الصنف');
        } else {
          state.products.unshift({
            id: uid('prod'),
            name,
            sku,
            qty,
            unitCost,
            sellPrice,
            createdAt: new Date().toISOString()
          });
          showToast('تمت إضافة الصنف');
        }
        saveState();
        render();
      });
    }

    const cancelEditBtn = document.getElementById('cancelEditProductBtn');
    if (cancelEditBtn) {
      cancelEditBtn.addEventListener('click', () => {
        editingProductId = null;
        render();
      });
    }

    const prodSearchInput = document.getElementById('prodSearchInput');
    if (prodSearchInput) {
      prodSearchInput.addEventListener('input', (e) => {
        inventorySearch = e.target.value;
        render();
        const el = document.getElementById('prodSearchInput');
        if (el) {
          el.focus();
          el.setSelectionRange(el.value.length, el.value.length);
        }
      });
    }

    document.querySelectorAll('[data-inv-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        inventoryFilter = btn.dataset.invFilter;
        render();
      });
    });

    document.querySelectorAll('[data-edit-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        editingProductId = btn.dataset.editProd;
        render();
      });
    });

    document.querySelectorAll('[data-del-prod]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('هل أنت متأكد من حذف هذا الصنف؟')) return;
        state.products = state.products.filter((p) => p.id !== btn.dataset.delProd);
        if (editingProductId === btn.dataset.delProd) editingProductId = null;
        saveState();
        showToast('تم حذف الصنف');
        render();
      });
    });

    document.querySelectorAll('[data-deliver-sale]').forEach((btn) => {
      btn.addEventListener('click', () => deliverSale(btn.dataset.deliverSale));
    });

    document.querySelectorAll('[data-cancel-sale]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('إلغاء الطلب سيعيد الكمية للمخزون ويحذف حركة السيولة المرتبطة به. متابعة؟')) return;
        cancelSale(btn.dataset.cancelSale);
      });
    });

    const txForm = document.getElementById('txForm');
    if (txForm) {
      txForm.addEventListener('submit', (e) => {
        e.preventDefault();
        const type = document.getElementById('txType').value;
        const amount = num(document.getElementById('txAmount').value);
        const category = document.getElementById('txCategory').value.trim();
        const note = document.getElementById('txNote').value.trim();
        const res = addTransaction({ type, amount, category, note });
        if (!res.ok) {
          showToast(res.error);
          return;
        }
        showToast('تم تسجيل الحركة المالية');
        render();
      });
    }

    document.querySelectorAll('[data-tx-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        cashflowFilter = btn.dataset.txFilter;
        render();
      });
    });

    document.querySelectorAll('[data-del-tx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        if (!confirm('حذف هذه الحركة سيؤثر على رصيد السيولة الحالي. متابعة؟')) return;
        state.transactions = state.transactions.filter((tx) => tx.id !== btn.dataset.delTx);
        saveState();
        showToast('تم حذف الحركة');
        render();
      });
    });

    const settingsForm = document.getElementById('settingsForm');
    if (settingsForm) {
      settingsForm.addEventListener('submit', (e) => {
        e.preventDefault();
        state.settings.brandName =
          document.getElementById('setBrandName').value.trim() || 'SAHABA';
        state.settings.currency = document.getElementById('setCurrency').value.trim() || 'ج.م';
        state.settings.brandSubtitle = document.getElementById('setSubtitle').value.trim();
        state.settings.openingCash = num(document.getElementById('setOpeningCash').value);
        state.settings.lowStockThreshold = Math.max(
          0,
          Math.floor(num(document.getElementById('setLowStock').value, 3))
        );
        state.settings.allowNegativeCash = document.getElementById('setAllowNegCash').checked;
        saveState();
        applyHeaderBranding();
        showToast('تم حفظ الإعدادات');
        render();
      });
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    document.querySelectorAll('.nav-btn').forEach((btn) => {
      btn.addEventListener('click', () => setTab(btn.dataset.tab));
    });

    document.getElementById('quickSaleBtn').addEventListener('click', () => openSaleModal());
    document.getElementById('quickBackupBtn').addEventListener('click', exportJsonBackup);

    document.querySelectorAll('[data-close-modal]').forEach((el) => {
      el.addEventListener('click', () => closeModal(el.dataset.closeModal));
    });

    document.getElementById('saleForm').addEventListener('submit', handleSaleSubmit);
    ['saleProductId', 'saleQty', 'saleUnitPrice', 'saleDiscount', 'saleShipping'].forEach(
      (id) => {
        const el = document.getElementById(id);
        el.addEventListener('input', updateSalePreview);
        el.addEventListener('change', () => {
          if (id === 'saleProductId') {
            const p = state.products.find((item) => item.id === el.value);
            if (p) document.getElementById('saleUnitPrice').value = num(p.sellPrice);
          }
          updateSalePreview();
        });
      }
    );

    document.getElementById('restockForm').addEventListener('submit', handleRestockSubmit);

    if ('serviceWorker' in navigator) {
      window.addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => {});
      });
    }

    render();
  });
})();
 document.getElementById("cashValue").textContent=money(cash());
 document.getElementById("cashValue2").textContent=money(cash());
 document.getElementById("stockValue").textContent=money(stock());
 document.getElementById("productCount").textContent=state.products.length;
 document.getElementById("movementCount").textContent=state.movements.length;
 document.getElementById("rProducts").textContent=state.products.length;
 document.getElementById("rUnits").textContent=state.products.reduce((s,p)=>s+p.qty,0);
 document.getElementById("rStock").textContent=money(stock());
 document.getElementById("rOpening").textContent=money(state.openingCash);
 document.getElementById("rIn").textContent=money(state.movements.filter(m=>m.type==="in").reduce((s,m)=>s+m.amount,0));
 document.getElementById("rOut").textContent=money(state.movements.filter(m=>m.type==="out").reduce((s,m)=>s+m.amount,0));
 document.getElementById("rCash").textContent=money(cash());
 document.getElementById("businessName").value=state.businessName||"";
 document.getElementById("openingCash").value=state.openingCash||0;
 const filter=(document.getElementById("productSearch").value||"").trim().toLowerCase();
 const ps=state.products.filter(p=>p.name.toLowerCase().includes(filter));
 document.getElementById("productsList").className=ps.length?"stack":"stack empty";
 document.getElementById("productsList").innerHTML=ps.length?ps.map((p)=>`<article class="item"><div><div class="item-title">${esc(p.name)}</div><div class="item-meta">شراء: ${money(p.cost)} • بيع: ${money(p.price)}<br>الكمية: ${p.qty}</div></div><div class="item-value">${money(p.cost*p.qty)}</div></article>`).join(""):"لا توجد أصناف مطابقة. أضف صنفاً جديداً.";
 const ms=[...state.movements].reverse();
 document.getElementById("movementsList").className=ms.length?"stack":"stack empty";
 document.getElementById("movementsList").innerHTML=ms.length?ms.map(m=>movementHtml(m)).join(""):"لا توجد حركات مسجلة.";
 document.getElementById("recentMovements").className=ms.length?"stack":"empty";
 document.getElementById("recentMovements").innerHTML=ms.length?ms.slice(0,4).map(m=>movementHtml(m)).join(""):"لسه مفيش حركات مسجلة";
}
function movementHtml(m){return `<article class="item"><div><div class="item-title">${esc(m.category|| (m.type==="in"?"توريد":"سحب"))}</div><div class="item-meta">${esc(m.note||"بدون ملاحظات")} • ${new Date(m.date).toLocaleDateString("ar-EG")}</div></div><div class="item-value ${m.type==="in"?"positive":"negative"}">${m.type==="in"?"+":"−"}${money(m.amount)}</div></article>`}
function esc(s){return String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
const pd=document.getElementById("productDialog"), pf=document.getElementById("productForm");
document.getElementById("addProductBtn").onclick=()=>pd.showModal();
pf.addEventListener("submit",e=>{e.preventDefault();const f=new FormData(pf);state.products.push({name:f.get("name").trim(),cost:Number(f.get("cost")),price:Number(f.get("price")),qty:Number(f.get("qty"))});save();pf.reset();pd.close()});
const md=document.getElementById("movementDialog"), mf=document.getElementById("movementForm");
document.getElementById("addMovementBtn").onclick=()=>md.showModal();
mf.addEventListener("submit",e=>{e.preventDefault();const f=new FormData(mf);const amount=Number(f.get("amount"));if(f.get("type")==="out"&&amount>cash()){alert("المبلغ أكبر من السيولة المتاحة.");return}state.movements.push({type:f.get("type"),amount,category:f.get("category"),note:f.get("note"),date:new Date().toISOString()});save();mf.reset();md.close()});
document.getElementById("saveSettings").onclick=()=>{const val=Number(document.getElementById("openingCash").value);if(val<0||!Number.isFinite(val)){alert("أدخل مبلغاً صحيحاً");return}state.openingCash=val;state.businessName=document.getElementById("businessName").value.trim();save();alert("تم حفظ الإعدادات")};
document.getElementById("productSearch").addEventListener("input",render);
function downloadBackup(){const blob=new Blob([JSON.stringify(state,null,2)],{type:"application/json"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="SAHABA-backup.json";a.click();URL.revokeObjectURL(a.href)}
document.getElementById("exportBtn").onclick=downloadBackup;document.getElementById("backupBtn").onclick=downloadBackup;
document.getElementById("importFile").onchange=async e=>{const file=e.target.files[0];if(!file)return;try{const data=JSON.parse(await file.text());if(!Array.isArray(data.products)||!Array.isArray(data.movements))throw Error();state={...emptyState,...data};save();alert("تم استيراد النسخة الاحتياطية")}catch(err){alert("ملف النسخة الاحتياطية غير صالح")}e.target.value=""};
document.getElementById("resetBtn").onclick=()=>{if(confirm("متأكد إنك عايز تمسح كل بيانات SAHABA من هذا الجهاز؟")){state=structuredClone(emptyState);save();alert("تم مسح البيانات")}};
if("serviceWorker" in navigator)window.addEventListener("load",()=>navigator.serviceWorker.register("./sw.js").catch(()=>{}));
render();