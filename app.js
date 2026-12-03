(function () {
  const { toast, closeModal, num, round2 } = window.SahabaHelpers;
  const P = window.SahabaPages;

  const NAV_ITEMS = [
    { id: 'dashboard', label: 'لوحة التحكم', icon: '📊' },
    { id: 'inventory', label: 'المنتجات والمخزون', icon: '📦' },
    { id: 'sales', label: 'المبيعات', icon: '🧾' },
    { id: 'purchases', label: 'المشتريات', icon: '🛒' },
    { id: 'customers', label: 'العملاء', icon: '👥' },
    { id: 'suppliers', label: 'الموردون', icon: '🏭' },
    { id: 'cash', label: 'الخزنة', icon: '💰' },
    { id: 'expenses', label: 'المصروفات', icon: '💸' },
    { id: 'accounting', label: 'الحسابات والأرباح', icon: '📈' },
    { id: 'returns', label: 'المرتجعات', icon: '↩️' },
    { id: 'reports', label: 'التقارير', icon: '📑' },
    { id: 'settings', label: 'النسخ والإعدادات', icon: '⚙️' }
  ];

  let currentRoute = 'dashboard';
  let deferredInstallPrompt = null;

  function renderNav() {
    const navList = document.getElementById('navList');
    navList.innerHTML = NAV_ITEMS.map((item) => `
      <button class="nav-btn ${currentRoute === item.id ? 'active' : ''}" data-nav="${item.id}">
        <span class="nav-icon">${item.icon}</span>
        <span>${item.label}</span>
      </button>
    `).join('');

    const mobileIds = ['dashboard', 'inventory', 'sales', 'cash', 'accounting'];
    document.getElementById('mobileNav').innerHTML = mobileIds.map((id) => {
      const item = NAV_ITEMS.find((x) => x.id === id);
      return `<button class="mobile-nav-btn ${currentRoute === id ? 'active' : ''}" data-nav="${id}">
        <span>${item.icon}</span><span>${item.label.split(' ')[0]}</span>
      </button>`;
    }).join('');
  }

  function renderView() {
    const db = window.SahabaDB.getDB();
    document.getElementById('brandTitle').textContent = db.settings.businessName || 'SAHABA V4';
    const meta = NAV_ITEMS.find((x) => x.id === currentRoute) || NAV_ITEMS[0];
    document.getElementById('pageTitle').textContent = meta.label;
    renderNav();

    const container = document.getElementById('viewContainer');
    const map = {
      dashboard: () => window.SahabaDashboard.render(),
      inventory: () => P.renderInventory(),
      sales: () => P.renderSales(),
      purchases: () => P.renderPurchases(),
      customers: () => P.renderCustomers(),
      suppliers: () => P.renderSuppliers(),
      cash: () => P.renderCash(),
      expenses: () => P.renderExpenses(),
      accounting: () => P.renderAccounting(),
      returns: () => P.renderReturns(),
      reports: () => P.renderReports(),
      settings: () => P.renderSettings()
    };
    container.innerHTML = (map[currentRoute] || map.dashboard)();
  }

  function navigate(route) {
    currentRoute = route;
    document.getElementById('sidebar').classList.remove('open');
    renderView();
  }

  document.addEventListener('click', function (e) {
    const navBtn = e.target.closest('[data-nav]');
    if (navBtn) {
      navigate(navBtn.getAttribute('data-nav'));
      return;
    }

    const actBtn = e.target.closest('[data-action]');
    if (!actBtn) return;
    const action = actBtn.getAttribute('data-action');
    const id = actBtn.getAttribute('data-id');
    const val = actBtn.getAttribute('data-val');
    const idx = Number(actBtn.getAttribute('data-idx'));

    if (action === 'close-modal') { closeModal(); }
    else if (action === 'open-add-product') { P.openProductModal(); }
    else if (action === 'edit-product') { P.openProductModal(id); }
    else if (action === 'adjust-stock') { P.openAdjustStockModal(id); }
    else if (action === 'product-history') { P.openProductHistoryModal(id); }
    else if (action === 'quick-sale') { P.openSaleModal(); }
    else if (action === 'quick-purchase') { P.openPurchaseModal(); }
    else if (action === 'view-sale') { P.openInvoiceDetail('sale', id); }
    else if (action === 'view-purchase') { P.openInvoiceDetail('purchase', id); }
    else if (action === 'open-add-customer') { P.openCustomerModal(); }
    else if (action === 'open-add-supplier') { P.openSupplierModal(); }
    else if (action === 'collect-customer') { P.openPartyPaymentModal('customer', id); }
    else if (action === 'pay-supplier') { P.openPartyPaymentModal('supplier', id); }
    else if (action === 'customer-statement') { P.openStatementModal('customer', id); }
    else if (action === 'supplier-statement') { P.openStatementModal('supplier', id); }
    else if (action === 'open-cash-modal') { P.openCashModal(); }
    else if (action === 'open-add-expense') { P.openExpenseModal(); }
    else if (action === 'open-add-return') { P.openReturnModal(); }
    else if (action === 'set-cash-period') { P.state.cashPeriod = val; renderView(); }
    else if (action === 'set-return-tab') { P.state.returnTab = val; renderView(); }
    else if (action === 'set-report-period') { P.state.reportPeriod = val; renderView(); }
    else if (action === 'set-report-tab') { P.state.reportTab = val; renderView(); }
    else if (action === 'export-json') { window.SahabaBackup.exportJSON(); }
    else if (action === 'reset-sample') { window.SahabaDB.resetSample(); toast('تمت استعادة البيانات التجريبية'); renderView(); }
    else if (action === 'reset-empty') { window.SahabaDB.resetEmpty(); toast('تم تصفير البرنامج لبدء مشروع جديد'); renderView(); }
    else if (action === 'add-sale-row') {
      const db = window.SahabaDB.getDB();
      const first = db.products[0];
      const items = P.draftItemsRef();
      items.push({ productId: first.id, qty: 1, price: first.sellPrice });
      P.renderSaleModalBody();
    }
    else if (action === 'remove-sale-row') {
      const items = P.draftItemsRef();
      if (items.length > 1) { items.splice(idx, 1); P.renderSaleModalBody(); }
    }
    else if (action === 'add-pur-row') {
      const db = window.SahabaDB.getDB();
      const first = db.products[0];
      const items = P.draftItemsRef();
      items.push({ productId: first.id, qty: 1, price: first.buyPrice });
      P.renderPurchaseModalBody();
    }
    else if (action === 'remove-pur-row') {
      const items = P.draftItemsRef();
      if (items.length > 1) { items.splice(idx, 1); P.renderPurchaseModalBody(); }
    }
    else if (action === 'submit-product-form') {
      const f = document.getElementById('productForm');
      if (!f.reportValidity()) return;
      const fd = new FormData(f);
      const pid = f.getAttribute('data-id');
      const data = Object.fromEntries(fd.entries());
      if (pid) { window.SahabaInventory.updateProduct(pid, data); toast('تم تحديث المنتج'); }
      else { window.SahabaInventory.addProduct(data); toast('تمت إضافة المنتج'); }
      closeModal(); renderView();
    }
    else if (action === 'submit-adjust-form') {
      const f = document.getElementById('adjustForm');
      if (!f.reportValidity()) return;
      const pid = f.getAttribute('data-id');
      const db = window.SahabaDB.getDB();
      const prod = db.products.find((x) => x.id === pid);
      const actual = num(f.actualQty.value);
      const delta = round2(actual - prod.qty);
      const res = window.SahabaInventory.adjustStock(pid, delta, f.note.value);
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم اعتماد تسوية المخزون'); closeModal(); renderView();
    }
    else if (action === 'submit-sale-form') {
      const f = document.getElementById('saleForm');
      const res = window.SahabaTransactions.createSale({
        date: f.date.value,
        customerId: f.customerId.value,
        items: P.draftItemsRef(),
        discount: f.discount.value,
        paid: f.paid.value,
        note: f.note.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم حفظ فاتورة البيع بنجاح'); closeModal(); renderView();
    }
    else if (action === 'submit-purchase-form') {
      const f = document.getElementById('purchaseForm');
      const res = window.SahabaTransactions.createPurchase({
        date: f.date.value,
        supplierId: f.supplierId.value,
        items: P.draftItemsRef(),
        paid: f.paid.value,
        note: f.note.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم حفظ فاتورة الشراء وتحديث التكلفة'); closeModal(); renderView();
    }
    else if (action === 'submit-customer-form') {
      const f = document.getElementById('customerForm');
      if (!f.reportValidity()) return;
      const db = window.SahabaDB.getDB();
      db.customers.push({
        id: window.SahabaHelpers.uid('c'),
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        address: f.address.value.trim(),
        openingBalance: num(f.openingBalance.value)
      });
      window.SahabaDB.save(db);
      toast('تمت إضافة العميل'); closeModal(); renderView();
    }
    else if (action === 'submit-supplier-form') {
      const f = document.getElementById('supplierForm');
      if (!f.reportValidity()) return;
      const db = window.SahabaDB.getDB();
      db.suppliers.push({
        id: window.SahabaHelpers.uid('s'),
        name: f.name.value.trim(),
        phone: f.phone.value.trim(),
        address: f.address.value.trim(),
        openingBalance: num(f.openingBalance.value)
      });
      window.SahabaDB.save(db);
      toast('تمت إضافة المورد'); closeModal(); renderView();
    }
    else if (action === 'submit-party-pay') {
      const f = document.getElementById('partyPayForm');
      if (!f.reportValidity()) return;
      const kind = f.getAttribute('data-kind');
      const pid = f.getAttribute('data-id');
      const res = window.SahabaCash.recordCash({
        date: f.date.value,
        type: kind === 'customer' ? 'customer_collection' : 'supplier_payment',
        amount: f.amount.value,
        partyId: pid,
        description: f.description.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم تسجيل العملية المالية'); closeModal(); renderView();
    }
    else if (action === 'submit-cash-form') {
      const f = document.getElementById('cashForm');
      if (!f.reportValidity()) return;
      const res = window.SahabaCash.recordCash({
        date: f.date.value,
        type: f.type.value,
        amount: f.amount.value,
        description: f.description.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم تسجيل حركة الخزنة'); closeModal(); renderView();
    }
    else if (action === 'submit-expense-form') {
      const f = document.getElementById('expenseForm');
      if (!f.reportValidity()) return;
      const res = window.SahabaCash.addExpense({
        date: f.date.value,
        category: f.category.value,
        amount: f.amount.value,
        paymentMethod: f.paymentMethod.value,
        description: f.description.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم تسجيل المصروف'); closeModal(); renderView();
    }
    else if (action === 'submit-return-form') {
      const f = document.getElementById('returnForm');
      if (!f.reportValidity()) return;
      const res = window.SahabaTransactions.createReturn({
        type: f.getAttribute('data-type'),
        refInvoiceId: f.refInvoiceId.value,
        productId: f.productId.value,
        qty: f.qty.value,
        date: f.date.value,
        note: f.note.value
      });
      if (!res.ok) { toast(res.error, 'error'); return; }
      toast('تم تسجيل المرتجع بنجاح'); closeModal(); renderView();
    }
  });

  document.addEventListener('input', function (e) {
    if (e.target.id === 'invSearchInput') {
      P.state.invSearch = e.target.value;
      renderView();
      const inp = document.getElementById('invSearchInput');
      if (inp) { inp.focus(); inp.setSelectionRange(inp.value.length, inp.value.length); }
      return;
    }

    const idx = Number(e.target.getAttribute('data-idx'));
    const items = P.draftItemsRef();
    if (e.target.classList.contains('sale-qty')) {
      items[idx].qty = num(e.target.value);
      const sub = items.reduce((a, x) => a + num(x.qty) * num(x.price), 0);
      const lbl = document.getElementById('saleSubtotalLbl');
      if (lbl) lbl.textContent = window.SahabaHelpers.money(sub);
    } else if (e.target.classList.contains('sale-price')) {
      items[idx].price = num(e.target.value);
      const sub = items.reduce((a, x) => a + num(x.qty) * num(x.price), 0);
      const lbl = document.getElementById('saleSubtotalLbl');
      if (lbl) lbl.textContent = window.SahabaHelpers.money(sub);
    } else if (e.target.classList.contains('pur-qty') || e.target.classList.contains('pur-price')) {
      if (e.target.classList.contains('pur-qty')) items[idx].qty = num(e.target.value);
      else items[idx].price = num(e.target.value);
      const tot = items.reduce((a, x) => a + num(x.qty) * num(x.price), 0);
      const lbl = document.getElementById('purTotalLbl');
      if (lbl) lbl.textContent = window.SahabaHelpers.money(tot);
    }
  });

  document.addEventListener('change', function (e) {
    if (e.target.id === 'importJsonInput') {
      window.SahabaBackup.importJSONFile(e.target.files[0], () => renderView());
      return;
    }
    if (e.target.id === 'retInvoiceSelect') {
      const db = window.SahabaDB.getDB();
      const form = document.getElementById('returnForm');
      const isSale = form.getAttribute('data-type') === 'sale_return';
      const inv = (isSale ? db.sales : db.purchases).find((x) => x.id === e.target.value);
      const prodSel = document.getElementById('retProductSelect');
      if (inv && prodSel) {
        prodSel.innerHTML = inv.items.map((it) => `<option value="${it.productId}">${window.SahabaHelpers.esc(it.name)} (الكمية بالفاتورة: ${it.qty})</option>`).join('');
      }
      return;
    }
    const idx = Number(e.target.getAttribute('data-idx'));
    const items = P.draftItemsRef();
    const db = window.SahabaDB.getDB();
    if (e.target.classList.contains('sale-prod')) {
      const prod = db.products.find((p) => p.id === e.target.value);
      if (prod) { items[idx].productId = prod.id; items[idx].price = prod.sellPrice; P.renderSaleModalBody(); }
    } else if (e.target.classList.contains('pur-prod')) {
      const prod = db.products.find((p) => p.id === e.target.value);
      if (prod) { items[idx].productId = prod.id; items[idx].price = prod.buyPrice; P.renderPurchaseModalBody(); }
    }
  });

  document.addEventListener('submit', function (e) {
    if (e.target.id === 'settingsForm') {
      e.preventDefault();
      const db = window.SahabaDB.getDB();
      db.settings.businessName = e.target.businessName.value.trim();
      db.settings.ownerName = e.target.ownerName.value.trim();
      db.settings.currency = e.target.currency.value.trim() || 'ج.م';
      db.settings.lowStockDefault = num(e.target.lowStockDefault.value);
      window.SahabaDB.save(db);
      toast('تم حفظ الإعدادات');
      renderView();
    }
  });

  window.addEventListener('DOMContentLoaded', function () {
    window.SahabaDB.load();
    renderView();

    document.getElementById('menuToggle').addEventListener('click', function () {
      document.getElementById('sidebar').classList.toggle('open');
    });
    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalBackdrop').addEventListener('click', function (e) {
      if (e.target === this) closeModal();
    });

    // PWA Install & Service Worker (active when hosted via HTTPS/localhost)
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      navigator.serviceWorker.register('./sw.js').catch(() => {});
    }
    window.addEventListener('beforeinstallprompt', (ev) => {
      ev.preventDefault();
      deferredInstallPrompt = ev;
      const btn = document.getElementById('installAppBtn');
      if (btn) btn.style.display = 'inline-flex';
    });
    const installBtn = document.getElementById('installAppBtn');
    if (installBtn) {
      installBtn.addEventListener('click', async () => {
        if (!deferredInstallPrompt) return;
        deferredInstallPrompt.prompt();
        await deferredInstallPrompt.userChoice;
        deferredInstallPrompt = null;
        installBtn.style.display = 'none';
      });
    }
  });
})();
