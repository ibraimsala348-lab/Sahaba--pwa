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
    return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`; }  function num(val, fallback = 0) { const n = Number(val); return Number.isFinite(n) ? n : fallback; }  function fmtMoney(val) { const formatted = num(val, 0).toLocaleString('ar-EG', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); return `${formatted} ${state.settings.currency \vert{}\vert{} 'ج.م'}`; }  function fmtDate(iso) { if (!iso) return '—'; const d = new Date(iso); if (Number.isNaN(d.getTime())) return String(iso); return d.toLocaleString('ar-EG', { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }); }  function loadState() { try { const raw = localStorage.getItem(STORAGE_KEY); if (!raw) return defaultState(); const parsed = JSON.parse(raw); if (!parsed \vert{}\vert{} typeof parsed !== 'object') return defaultState(); const base = defaultState(); return { ...base, ...parsed, settings: { ...base.settings, ...(parsed.settings && typeof parsed.settings === 'object' ? parsed.settings : {}) }, products: Array.isArray(parsed.products) ? parsed.products : [], sales: Array.isArray(parsed.sales) ? parsed.sales : [], transactions: Array.isArray(parsed.transactions) ? parsed.transactions : [] }; } catch { return defaultState(); } }  function saveState() { try { localStorage.setItem(STORAGE_KEY, JSON.stringify(state)); } catch { showToast('تعذر حفظ البيانات محليًا'); } }  function showToast(msg) { const container = document.getElementById('toastContainer'); if (!container) return; const el = document.createElement('div'); el.className = 'toast'; el.textContent = String(msg ?? ''); container.appendChild(el); setTimeout(() => { el.remove(); }, 2800); }  function getCurrentCash() { const txDelta = state.transactions.reduce((acc, tx) => { if (tx.type === 'in') return acc + num(tx.amount); if (tx.type === 'out') return acc - num(tx.amount); return acc; }, 0); return num(state.settings.openingCash) + txDelta; }  function getInventoryCostValue() { return state.products.reduce((acc, p) => acc + num(p.qty) * num(p.unitCost), 0); }  function getInventoryRetailValue() { return state.products.reduce((acc, p) => acc + num(p.qty) * num(p.sellPrice), 0); }  function getExpectedStockProfit() { return state.products.reduce((acc, p) => { const unitMargin = num(p.sellPrice) - num(p.unitCost); return acc + num(p.qty) * unitMargin; }, 0); }  function getLowStockProducts() { const threshold = num(state.settings.lowStockThreshold, 3); return state.products.filter((p) => num(p.qty) <= threshold); }  function getMetrics() { const activeSales = state.sales.filter((s) => s.status !== 'cancelled'); const totalSales = activeSales.reduce((acc, s) => acc + num(s.total), 0); const cogs = activeSales.reduce((acc, s) => acc + num(s.qty) * num(s.unitCostAtSale), 0); const itemsGrossMargin = activeSales.reduce( (acc, s) => acc + (num(s.unitPrice) - num(s.unitCostAtSale)) * num(s.qty), 0 ); const totalDiscounts = activeSales.reduce((acc, s) => acc + num(s.discount), 0); const grossProfit = itemsGrossMargin - totalDiscounts;  const expenses = state.transactions .filter((tx) => tx.type === 'out' && tx.category !== 'شراء بضاعة') .reduce((acc, tx) => acc + num(tx.amount), 0);  const netProfit = grossProfit - expenses;  return { cash: getCurrentCash(), stockCost: getInventoryCostValue(), stockRetail: getInventoryRetailValue(), expectedStockProfit: getExpectedStockProfit(), totalSales, cogs, grossProfit, expenses, netProfit, activeSalesCount: activeSales.length }; }  function applyHeaderBranding() { const brandNameEl = document.getElementById('brandName'); const brandSubtitleEl = document.getElementById('brandSubtitle'); if (brandNameEl) brandNameEl.textContent = state.settings.brandName \vert{}\vert{} 'SAHABA'; if (brandSubtitleEl) { brandSubtitleEl.textContent = state.settings.brandSubtitle \vert{}\vert{} 'إدارة المخزون والمبيعات والسيولة'; } document.title = `${state.settings.brandName || 'SAHABA'} — إدارة مشروعك التجاري`;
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
      note: String(note || '').trim(),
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
    if (!select) return;

    select.innerHTML = state.products
      .map(
        (p) =>
          `<option value="${escapeHtml(p.id)}" ${ p.id === preselectProductId ? 'selected' : '' }>${escapeHtml(p.name)} (متوفر: ${num(p.qty)} \vert{} سعر: ${num(p.sellPrice)})</option>`
      )
      .join('');

    const chosen = state.products.find((p) => p.id === select.value) || state.products[0];
    const qtyEl = document.getElementById('saleQty');
    const priceEl = document.getElementById('saleUnitPrice');
    const discEl = document.getElementById('saleDiscount');
    const shipEl = document.getElementById('saleShipping');
    const chanEl = document.getElementById('saleChannel');
    const payEl = document.getElementById('salePaymentMethod');
    const statEl = document.getElementById('saleStatus');
    const noteEl = document.getElementById('saleNote');
    const modalEl = document.getElementById('saleModal');

    if (qtyEl) qtyEl.value = '1';
    if (priceEl) priceEl.value = String(num(chosen.sellPrice));
    if (discEl) discEl.value = '0';
    if (shipEl) shipEl.value = '0';
    if (chanEl) chanEl.value = '';
    if (payEl) payEl.value = 'نقدي';
    if (statEl) statEl.value = 'delivered';
    if (noteEl) noteEl.value = '';

    updateSalePreview();
    if (modalEl) modalEl.classList.remove('hidden');
  }

  function closeModal(id) {
    const modal = document.getElementById(id);
    if (modal) modal.classList.add('hidden');
  }

  function updateSalePreview() {
    const preview = document.getElementById('salePreviewBox');
    if (!preview) return;

    const productId = document.getElementById('saleProductId')?.value;
    const product = state.products.find((p) => p.id === productId);
    const qty = Math.max(0, num(document.getElementById('saleQty')?.value));
    const unitPrice = Math.max(0, num(document.getElementById('saleUnitPrice')?.value));
    const discount = Math.max(0, num(document.getElementById('saleDiscount')?.value));
    const shipping = Math.max(0, num(document.getElementById('saleShipping')?.value));

    const subtotal = qty * unitPrice;
    const total = Math.max(0, subtotal - discount + shipping);
    const unitCost = product ? num(product.unitCost) : 0;
    const itemProfit = (unitPrice - unitCost) * qty - discount;
    const available = product ? num(product.qty) : 0;

    preview.innerHTML = `
      <div><strong>الإجمالي المستحق للعميل:</strong> ${fmtMoney(total)}</div>
      <div><strong>ربح البضاعة التقديري:</strong> <span style="color:${ itemProfit >= 0 ? '#4ade80' : '#f87171' }">${fmtMoney(itemProfit)}</span></div>
      <div class="muted-text">المتوفر في المخزون: ${available} وحدة \vert{} تكلفة الوحدة الحالية: ${fmtMoney(
      unitCost
    )}</div>
    `;
  }

  function handleSaleSubmit(e) {
    e.preventDefault();
    const productId = document.getElementById('saleProductId')?.value;
    const product = state.products.find((p) => p.id === productId);
    if (!product) return;

    const qty = Math.floor(num(document.getElementById('saleQty')?.value));
    const unitPrice = Math.max(0, num(document.getElementById('saleUnitPrice')?.value));
    const discount = Math.max(0, num(document.getElementById('saleDiscount')?.value));
    const shipping = Math.max(0, num(document.getElementById('saleShipping')?.value));
    const channel = (document.getElementById('saleChannel')?.value || '').trim();
    const paymentMethod = document.getElementById('salePaymentMethod')?.value || 'نقدي';
    const status = document.getElementById('saleStatus')?.value || 'delivered';
    const note = (document.getElementById('saleNote')?.value || '').trim();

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
        note: `طلب #${saleId.slice(-5)} —${product.name} (${qty})${note ? ` — ${note}` : ''}`,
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
      note: `تأكيد تسليم طلب #
