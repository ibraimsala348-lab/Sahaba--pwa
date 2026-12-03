(function () {
  const { money, esc, num, round2, today, uid, toast, openModal, closeModal, isDateInPeriod, CASH_TYPE_LABELS, MOVEMENT_LABELS } = window.SahabaHelpers;

  let state = {
    cashPeriod: 'all',
    reportPeriod: 'all',
    reportTab: 'sales',
    returnTab: 'sale_return',
    invSearch: ''
  };

  function renderInventory() {
    const db = window.SahabaDB.getDB();
    const q = state.invSearch.trim().toLowerCase();
    const products = db.products.filter((p) =>
      !q || p.name.toLowerCase().includes(q) || p.code.toLowerCase().includes(q)
    );
    const totalVal = db.products.reduce((a, p) => a + num(p.qty) * num(p.avgCost), 0);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <span class="card-title">إدارة المنتجات والمخزون</span>
            <span class="badge badge-info" style="margin-right:8px;">إجمالي قيمة المخزون: ${money(totalVal)}</span>
          </div>
          <div style="display:flex;gap:8px;flex-wrap:wrap;">
            <input type="text" class="form-control" style="width:200px;padding:6px 10px;" placeholder="بحث بالاسم أو الكود..." value="${esc(state.invSearch)}" id="invSearchInput" />
            <button class="btn btn-primary" data-action="open-add-product">+ منتج جديد</button>
          </div>
        </div>
        ${products.length === 0
          ? '<div class="empty-state">لا توجد منتجات مطابقة</div>'
          : `<div class="table-wrap"><table>
              <thead>
                <tr>
                  <th>الكود</th><th>المنتج</th><th>سعر الشراء</th><th>متوسط التكلفة</th><th>سعر البيع</th><th>الكمية</th><th>حد التنبيه</th><th>قيمة المخزون</th><th>إجراءات</th>
                </tr>
              </thead>
              <tbody>
                ${products.map((p) => {
                  const low = p.qty <= p.minQty;
                  return `
                    <tr>
                      <td>${esc(p.code)}</td>
                      <td style="font-weight:700;">${esc(p.name)}</td>
                      <td>${money(p.buyPrice)}</td>
                      <td>${money(p.avgCost)}</td>
                      <td>${money(p.sellPrice)}</td>
                      <td><span class="badge ${low ? 'badge-danger' : 'badge-success'}">${p.qty}</span></td>
                      <td>${p.minQty}</td>
                      <td style="font-weight:700;">${money(num(p.qty) * num(p.avgCost))}</td>
                      <td>
                        <button class="btn btn-sm btn-outline" data-action="adjust-stock" data-id="${p.id}">تسوية/جرد</button>
                        <button class="btn btn-sm btn-secondary" data-action="product-history" data-id="${p.id}">الحركات</button>
                        <button class="btn btn-sm btn-info" data-action="edit-product" data-id="${p.id}">تعديل</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderSales() {
    const db = window.SahabaDB.getDB();
    const list = [...db.sales].reverse();
    return `
      <div class="card">
        <div class="card-header">
          <span class="card-title">فواتير المبيعات (${list.length})</span>
          <button class="btn btn-primary" data-action="quick-sale">+ فاتورة بيع جديدة</button>
        </div>
        ${list.length === 0
          ? '<div class="empty-state">لا توجد فواتير مبيعات بعد</div>'
          : `<div class="table-wrap"><table>
              <thead>
                <tr><th>رقم الفاتورة</th><th>التاريخ</th><th>العميل</th><th>الإجمالي</th><th>الخصم</th><th>المدفوع</th><th>المتبقي</th><th>التكلفة</th><th>الربح</th><th>تفاصيل</th></tr>
              </thead>
              <tbody>
                ${list.map((s) => {
                  const cust = db.customers.find((c) => c.id === s.customerId);
                  return `
                    <tr>
                      <td>#${esc(s.invoiceNo)}</td>
                      <td>${esc(s.date)}</td>
                      <td>${esc(cust ? cust.name : 'عميل غير معروف')}</td>
                      <td style="font-weight:700;">${money(s.total)}</td>
                      <td>${money(s.discount)}</td>
                      <td style="color:var(--primary);font-weight:700;">${money(s.paid)}</td>
                      <td><span class="badge ${s.remaining > 0 ? 'badge-warning' : 'badge-success'}">${money(s.remaining)}</span></td>
                      <td>${money(s.cogs)}</td>
                      <td style="color:var(--primary);font-weight:700;">${money(s.profit)}</td>
                      <td><button class="btn btn-sm btn-outline" data-action="view-sale" data-id="${s.id}">عرض</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderPurchases() {
    const db = window.SahabaDB.getDB();
    const list = [...db.purchases].reverse();
    return `
      <div class="card">
        <div class="card-header">
          <span class="card-title">فواتير المشتريات (${list.length})</span>
          <button class="btn btn-primary" data-action="quick-purchase">+ فاتورة شراء جديدة</button>
        </div>
        ${list.length === 0
          ? '<div class="empty-state">لا توجد فواتير مشتريات بعد</div>'
          : `<div class="table-wrap"><table>
              <thead>
                <tr><th>رقم الفاتورة</th><th>التاريخ</th><th>المورد</th><th>الإجمالي</th><th>المدفوع</th><th>المتبقي</th><th>تفاصيل</th></tr>
              </thead>
              <tbody>
                ${list.map((p) => {
                  const sup = db.suppliers.find((s) => s.id === p.supplierId);
                  return `
                    <tr>
                      <td>#${esc(p.invoiceNo)}</td>
                      <td>${esc(p.date)}</td>
                      <td>${esc(sup ? sup.name : 'مورد غير معروف')}</td>
                      <td style="font-weight:700;">${money(p.total)}</td>
                      <td style="color:var(--info);font-weight:700;">${money(p.paid)}</td>
                      <td><span class="badge ${p.remaining > 0 ? 'badge-danger' : 'badge-success'}">${money(p.remaining)}</span></td>
                      <td><button class="btn btn-sm btn-outline" data-action="view-purchase" data-id="${p.id}">عرض</button></td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderCustomers() {
    const db = window.SahabaDB.getDB();
    return `
      <div class="card">
        <div class="card-header">
          <span class="card-title">العملاء والحسابات (${db.customers.length})</span>
          <button class="btn btn-primary" data-action="open-add-customer">+ عميل جديد</button>
        </div>
        ${db.customers.length === 0
          ? '<div class="empty-state">لا يوجد عملاء مسجلون</div>'
          : `<div class="table-wrap"><table>
              <thead>
                <tr><th>الاسم</th><th>الهاتف</th><th>رصيد افتتاحي</th><th>المشتريات</th><th>المدفوع</th><th>المرتجعات</th><th>المديونية</th><th>رصيد دائن</th><th>إجراءات</th></tr>
              </thead>
              <tbody>
                ${db.customers.map((c) => {
                  const sum = window.SahabaAccounting.getCustomerSummary(c.id);
                  return `
                    <tr>
                      <td style="font-weight:700;">${esc(c.name)}</td>
                      <td>${esc(c.phone || '-')}</td>
                      <td>${money(c.openingBalance)}</td>
                      <td>${money(sum.totalPurchases)}</td>
                      <td>${money(sum.totalPaid)}</td>
                      <td>${money(sum.totalReturns)}</td>
                      <td><span class="badge ${sum.debt > 0 ? 'badge-warning' : 'badge-neutral'}">${money(sum.debt)}</span></td>
                      <td><span class="badge ${sum.credit > 0 ? 'badge-info' : 'badge-neutral'}">${money(sum.credit)}</span></td>
                      <td>
                        <button class="btn btn-sm btn-primary" data-action="collect-customer" data-id="${c.id}">تحصيل</button>
                        <button class="btn btn-sm btn-outline" data-action="customer-statement" data-id="${c.id}">كشف حساب</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderSuppliers() {
    const db = window.SahabaDB.getDB();
    return `
      <div class="card">
        <div class="card-header">
          <span class="card-title">الموردون والحسابات (${db.suppliers.length})</span>
          <button class="btn btn-primary" data-action="open-add-supplier">+ مورد جديد</button>
        </div>
        ${db.suppliers.length === 0
          ? '<div class="empty-state">لا يوجد موردون مسجلون</div>'
          : `<div class="table-wrap"><table>
              <thead>
                <tr><th>المورد</th><th>الهاتف</th><th>رصيد افتتاحي</th><th>المشتريات</th><th>المدفوعات</th><th>المرتجعات</th><th>المديونية</th><th>رصيد دائن</th><th>إجراءات</th></tr>
              </thead>
              <tbody>
                ${db.suppliers.map((s) => {
                  const sum = window.SahabaAccounting.getSupplierSummary(s.id);
                  return `
                    <tr>
                      <td style="font-weight:700;">${esc(s.name)}</td>
                      <td>${esc(s.phone || '-')}</td>
                      <td>${money(s.openingBalance)}</td>
                      <td>${money(sum.totalPurchases)}</td>
                      <td>${money(sum.totalPaid)}</td>
                      <td>${money(sum.totalReturns)}</td>
                      <td><span class="badge ${sum.debt > 0 ? 'badge-danger' : 'badge-neutral'}">${money(sum.debt)}</span></td>
                      <td><span class="badge ${sum.credit > 0 ? 'badge-info' : 'badge-neutral'}">${money(sum.credit)}</span></td>
                      <td>
                        <button class="btn btn-sm btn-info" data-action="pay-supplier" data-id="${s.id}">سداد</button>
                        <button class="btn btn-sm btn-outline" data-action="supplier-statement" data-id="${s.id}">كشف حساب</button>
                      </td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderCash() {
    const allCash = window.SahabaAccounting.getCashSummary('all');
    const filtered = window.SahabaAccounting.getCashSummary(state.cashPeriod);
    const list = [...filtered.transactions].reverse();

    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">الرصيد الحالي بالخزنة</span>
          <span class="kpi-value positive">${money(allCash.balance)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">إجمالي المقبوضات (الفترة)</span>
          <span class="kpi-value info">${money(filtered.totalIn)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">إجمالي المدفوعات (الفترة)</span>
          <span class="kpi-value negative">${money(filtered.totalOut)}</span>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div class="tabs" style="margin-bottom:0;">
            ${[
              ['all', 'الكل'],
              ['today', 'اليوم'],
              ['week', 'أسبوعي'],
              ['month', 'شهري']
            ].map(([k, lbl]) => `<button class="tab-btn ${state.cashPeriod === k ? 'active' : ''}" data-action="set-cash-period" data-val="${k}">${lbl}</button>`).join('')}
          </div>
          <button class="btn btn-primary" data-action="open-cash-modal">+ تسجيل حركة خزنة</button>
        </div>

        ${list.length === 0
          ? '<div class="empty-state">لا توجد حركات في هذه الفترة</div>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>الاتجاه</th><th>المبلغ</th></tr></thead>
              <tbody>
                ${list.map((t) => `
                  <tr>
                    <td>${esc(t.date)}</td>
                    <td><span class="badge ${t.direction === 'in' ? 'badge-success' : 'badge-danger'}">${esc(CASH_TYPE_LABELS[t.type] || t.type)}</span></td>
                    <td>${esc(t.description)}</td>
                    <td>${t.direction === 'in' ? 'وارد (+)' : 'صادر (-)'}</td>
                    <td style="font-weight:700;color:${t.direction === 'in' ? 'var(--primary)' : 'var(--danger)'}">${money(t.amount)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderExpenses() {
    const db = window.SahabaDB.getDB();
    const list = [...db.expenses].reverse();
    const total = list.reduce((a, e) => a + num(e.amount), 0);

    return `
      <div class="card">
        <div class="card-header">
          <div>
            <span class="card-title">المصروفات التشغيلية</span>
            <span class="badge badge-danger" style="margin-right:8px;">الإجمالي: ${money(total)}</span>
          </div>
          <button class="btn btn-primary" data-action="open-add-expense">+ تسجيل مصروف</button>
        </div>
        ${list.length === 0
          ? '<div class="empty-state">لا توجد مصروفات مسجلة</div>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>التاريخ</th><th>التصنيف</th><th>طريقة الدفع</th><th>الوصف</th><th>المبلغ</th></tr></thead>
              <tbody>
                ${list.map((e) => `
                  <tr>
                    <td>${esc(e.date)}</td>
                    <td><span class="badge badge-warning">${esc(e.category)}</span></td>
                    <td>${esc(e.paymentMethod)}</td>
                    <td>${esc(e.description || '-')}</td>
                    <td style="color:var(--danger);font-weight:700;">${money(e.amount)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderAccounting() {
    const ov = window.SahabaAccounting.getFinancialOverview();
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><span class="card-title">قائمة الدخل والأرباح والخسائر</span></div>
          <div class="summary-row"><span>إجمالي المبيعات</span><strong>${money(ov.grossSales)}</strong></div>
          <div class="summary-row"><span>(-) مرتجعات المبيعات</span><strong style="color:var(--danger)">${money(ov.salesReturnsTotal)}</strong></div>
          <div class="summary-row"><span><strong>صافي الإيرادات</strong></span><strong>${money(ov.revenue)}</strong></div>
          <div class="summary-row"><span>(-) تكلفة البضاعة المباعة (COGS)</span><strong style="color:var(--danger)">${money(ov.cogs)}</strong></div>
          <div class="summary-row"><span><strong>مجمل الربح</strong></span><strong style="color:var(--info)">${money(ov.grossProfit)}</strong></div>
          <div class="summary-row"><span>(-) مصروفات التشغيل</span><strong style="color:var(--danger)">${money(ov.totalExpenses)}</strong></div>
          <div class="summary-row"><span>(+) إيرادات أخرى</span><strong style="color:var(--primary)">${money(ov.otherIncome)}</strong></div>
          <div class="summary-row" style="font-size:15px;padding-top:12px;">
            <span><strong>صافي الربح النهائي</strong></span>
            <strong style="color:${ov.netProfit >= 0 ? 'var(--primary)' : 'var(--danger)'}">${money(ov.netProfit)}</strong>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><span class="card-title">تقرير الأصول والالتزامات ورأس المال</span></div>
          <div class="summary-row"><span>رصيد الخزنة النقدي</span><strong>${money(ov.cashBalance)}</strong></div>
          <div class="summary-row"><span>قيمة المخزون الحالي</span><strong>${money(ov.inventoryValue)}</strong></div>
          <div class="summary-row"><span>مستحقات على العملاء (مديونية)</span><strong>${money(ov.customerReceivables)}</strong></div>
          <div class="summary-row"><span>أرصدة دائنة لدى الموردين</span><strong>${money(ov.supplierCredits)}</strong></div>
          <div class="summary-row"><span><strong>إجمالي الأصول</strong></span><strong style="color:var(--primary)">${money(ov.totalAssets)}</strong></div>
          <hr style="border:none;border-top:1px solid var(--border);margin:8px 0;" />
          <div class="summary-row"><span>ديون للموردين</span><strong style="color:var(--danger)">${money(ov.supplierPayables)}</strong></div>
          <div class="summary-row"><span>أرصدة دائنة للعملاء</span><strong style="color:var(--warning)">${money(ov.customerCredits)}</strong></div>
          <div class="summary-row"><span><strong>إجمالي الالتزامات</strong></span><strong style="color:var(--danger)">${money(ov.totalLiabilities)}</strong></div>
          <hr style="border:none;border-top:1px solid var(--border);margin:8px 0;" />
          <div class="summary-row"><span>رأس المال المضاف</span><strong>${money(ov.capitalAdded)}</strong></div>
          <div class="summary-row"><span>(-) المسحوبات الشخصية</span><strong style="color:var(--danger)">${money(ov.ownerDraws)}</strong></div>
          <div class="summary-row"><span><strong>صافي حقوق الملكية (الأصول - الالتزامات)</strong></span><strong style="color:var(--info)">${money(ov.netEquity)}</strong></div>
        </div>
      </div>
    `;
  }

  function renderReturns() {
    const db = window.SahabaDB.getDB();
    const list = db.returns.filter((r) => r.type === state.returnTab).reverse();
    return `
      <div class="card">
        <div class="card-header">
          <div class="tabs" style="margin-bottom:0;">
            <button class="tab-btn ${state.returnTab === 'sale_return' ? 'active' : ''}" data-action="set-return-tab" data-val="sale_return">مرتجعات المبيعات</button>
            <button class="tab-btn ${state.returnTab === 'purchase_return' ? 'active' : ''}" data-action="set-return-tab" data-val="purchase_return">مرتجعات المشتريات</button>
          </div>
          <button class="btn btn-primary" data-action="open-add-return">+ تسجيل مرتجع</button>
        </div>

        ${list.length === 0
          ? '<div class="empty-state">لا توجد مرتجعات مسجلة في هذا القسم</div>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>رقم المرتجع</th><th>التاريخ</th><th>الفاتورة الأصلية</th><th>الطرف</th><th>المنتج والكمية</th><th>الإجمالي</th><th>ملاحظة</th></tr></thead>
              <tbody>
                ${list.map((r) => {
                  const party = r.type === 'sale_return'
                    ? db.customers.find((c) => c.id === r.partyId)
                    : db.suppliers.find((s) => s.id === r.partyId);
                  return `
                    <tr>
                      <td>#${esc(r.returnNo || r.id)}</td>
                      <td>${esc(r.date)}</td>
                      <td>#${esc(r.refInvoiceNo)}</td>
                      <td>${esc(party ? party.name : '-')}</td>
                      <td>${r.items.map((i) => `${esc(i.name)} (${i.qty})`).join('، ')}</td>
                      <td style="font-weight:700;">${money(r.total)}</td>
                      <td>${esc(r.note || '-')}</td>
                    </tr>
                  `;
                }).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  function renderReports() {
    const db = window.SahabaDB.getDB();
    const p = state.reportPeriod;
    const sales = db.sales.filter((s) => isDateInPeriod(s.date, p));
    const purchases = db.purchases.filter((x) => isDateInPeriod(x.date, p));
    const expenses = db.expenses.filter((e) => isDateInPeriod(e.date, p));

    // Product sales aggregation
    const prodStats = {};
    db.products.forEach((pr) => { prodStats[pr.id] = { name: pr.name, qtySold: 0, revenue: 0, stock: pr.qty }; });
    sales.forEach((s) => {
      s.items.forEach((it) => {
        if (!prodStats[it.productId]) prodStats[it.productId] = { name: it.name, qtySold: 0, revenue: 0, stock: 0 };
        prodStats[it.productId].qtySold += num(it.qty);
        prodStats[it.productId].revenue += num(it.total);
      });
    });
    const sortedBest = Object.values(prodStats).sort((a, b) => b.qtySold - a.qtySold);
    const slowMoving = Object.values(prodStats).filter((x) => x.qtySold === 0);

    let body = '';
    if (state.reportTab === 'sales') {
      const tot = sales.reduce((a, s) => a + num(s.total), 0);
      const prof = sales.reduce((a, s) => a + num(s.profit), 0);
      body = `<p style="margin-bottom:10px;">عدد الفواتير: <strong>${sales.length}</strong> | إجمالي المبيعات: <strong>${money(tot)}</strong> | إجمالي الربح: <strong style="color:var(--primary)">${money(prof)}</strong></p>`;
    } else if (state.reportTab === 'purchases') {
      const tot = purchases.reduce((a, x) => a + num(x.total), 0);
      body = `<p style="margin-bottom:10px;">عدد فواتير الشراء: <strong>${purchases.length}</strong> | إجمالي المشتريات: <strong>${money(tot)}</strong></p>`;
    } else if (state.reportTab === 'best') {
      body = `<div class="table-wrap"><table><thead><tr><th>المنتج</th><th>الكمية المباعة</th><th>إجمالي البيع</th><th>المتاح بالمخزون</th></tr></thead><tbody>
        ${sortedBest.map((x) => `<tr><td>${esc(x.name)}</td><td><strong>${x.qtySold}</strong></td><td>${money(x.revenue)}</td><td>${x.stock}</td></tr>`).join('')}
      </tbody></table></div>`;
    } else if (state.reportTab === 'slow') {
      body = slowMoving.length === 0
        ? '<div class="empty-state">جميع المنتجات عليها حركة بيع في هذه الفترة</div>'
        : `<div class="table-wrap"><table><thead><tr><th>المنتج</th><th>المتاح بالمخزون</th><th>الحالة</th></tr></thead><tbody>
            ${slowMoving.map((x) => `<tr><td>${esc(x.name)}</td><td>${x.stock}</td><td><span class="badge badge-warning">بطيء الحركة (0 مبيعات)</span></td></tr>`).join('')}
          </tbody></table></div>`;
    } else if (state.reportTab === 'expenses') {
      const byCat = {};
      expenses.forEach((e) => { byCat[e.category] = (byCat[e.category] || 0) + num(e.amount); });
      const rows = Object.entries(byCat);
      body = rows.length === 0
        ? '<div class="empty-state">لا توجد مصروفات في هذه الفترة</div>'
        : `<div class="table-wrap"><table><thead><tr><th>التصنيف</th><th>الإجمالي</th></tr></thead><tbody>
            ${rows.map(([c, v]) => `<tr><td>${esc(c)}</td><td style="color:var(--danger);font-weight:700;">${money(v)}</td></tr>`).join('')}
          </tbody></table></div>`;
    }

    return `
      <div class="card">
        <div class="card-header">
          <span class="card-title">التقارير التفصيلية</span>
          <div class="tabs" style="margin-bottom:0;">
            ${[['all', 'الكل'], ['today', 'يومي'], ['week', 'أسبوعي'], ['month', 'شهري']].map(([k, l]) =>
              `<button class="tab-btn ${state.reportPeriod === k ? 'active' : ''}" data-action="set-report-period" data-val="${k}">${l}</button>`
            ).join('')}
          </div>
        </div>
        <div class="tabs">
          ${[
            ['sales', 'تقرير المبيعات'],
            ['purchases', 'تقرير المشتريات'],
            ['best', 'الأكثر مبيعاً'],
            ['slow', 'بطيئة الحركة'],
            ['expenses', 'تقرير المصروفات']
          ].map(([k, l]) => `<button class="tab-btn ${state.reportTab === k ? 'active' : ''}" data-action="set-report-tab" data-val="${k}">${l}</button>`).join('')}
        </div>
        ${body}
      </div>
    `;
  }

  function renderSettings() {
    const db = window.SahabaDB.getDB();
    return `
      <div class="grid-2">
        <div class="card">
          <div class="card-header"><span class="card-title">إعدادات النشاط التجاري</span></div>
          <form id="settingsForm">
            <div class="form-group">
              <label class="form-label">اسم المشروع / النشاط التجاري</label>
              <input class="form-control" name="businessName" value="${esc(db.settings.businessName)}" required />
            </div>
            <div class="form-group">
              <label class="form-label">اسم المسؤول / المالك</label>
              <input class="form-control" name="ownerName" value="${esc(db.settings.ownerName || '')}" />
            </div>
            <div class="form-grid">
              <div class="form-group">
                <label class="form-label">العملة</label>
                <input class="form-control" name="currency" value="${esc(db.settings.currency)}" required />
              </div>
              <div class="form-group">
                <label class="form-label">حد تنبيه المخزون الافتراضي</label>
                <input type="number" class="form-control" name="lowStockDefault" value="${num(db.settings.lowStockDefault)}" min="0" required />
              </div>
            </div>
            <button type="submit" class="btn btn-primary">حفظ الإعدادات</button>
          </form>
        </div>

        <div class="card">
          <div class="card-header"><span class="card-title">النسخ الاحتياطي وإدارة البيانات</span></div>
          <p style="color:var(--text-muted);margin-bottom:14px;">احتفظ بنسخة احتياطية JSON من جميع بياناتك أو استعدها في أي وقت.</p>
          <div style="display:flex;flex-direction:column;gap:10px;">
            <button class="btn btn-primary" data-action="export-json">تصدير نسخة احتياطية (JSON)</button>
            <label class="btn btn-info" style="cursor:pointer;">
              استيراد نسخة احتياطية (JSON)
              <input type="file" accept=".json" id="importJsonInput" style="display:none;" />
            </label>
            <button class="btn btn-outline" data-action="reset-sample">استعادة البيانات التجريبية</button>
            <button class="btn btn-danger" data-action="reset-empty">تصفير البرنامج وبدء مشروع فارغ</button>
          </div>
        </div>
      </div>
    `;
  }

  // Modals
  function openProductModal(productId = null) {
    const db = window.SahabaDB.getDB();
    const p = productId ? db.products.find((x) => x.id === productId) : null;
    openModal(
      p ? 'تعديل منتج' : 'إضافة منتج جديد',
      `<form id="productForm" data-id="${p ? p.id : ''}">
        <div class="form-grid">
          <div class="form-group"><label class="form-label">اسم المنتج</label><input class="form-control" name="name" value="${esc(p ? p.name : '')}" required /></div>
          <div class="form-group"><label class="form-label">كود المنتج</label><input class="form-control" name="code" value="${esc(p ? p.code : '')}" placeholder="تلقائي إذا ترك فارغاً" /></div>
          <div class="form-group"><label class="form-label">سعر الشراء</label><input type="number" step="0.01" class="form-control" name="buyPrice" value="${p ? p.buyPrice : 0}" required /></div>
          <div class="form-group"><label class="form-label">سعر البيع</label><input type="number" step="0.01" class="form-control" name="sellPrice" value="${p ? p.sellPrice : 0}" required /></div>
          ${p ? '' : `<div class="form-group"><label class="form-label">الكمية الافتتاحية</label><input type="number" step="1" class="form-control" name="qty" value="0" min="0" /></div>`}
          <div class="form-group"><label class="form-label">حد التنبيه عند الانخفاض</label><input type="number" step="1" class="form-control" name="minQty" value="${p ? p.minQty : db.settings.lowStockDefault}" min="0" /></div>
        </div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button>
       <button class="btn btn-primary" data-action="submit-product-form">حفظ</button>`
    );
  }

  function openAdjustStockModal(productId) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    openModal(
      `تسوية / جرد: ${p.name}`,
      `<form id="adjustForm" data-id="${p.id}">
        <p style="margin-bottom:10px;">الكمية الحالية المسجلة: <strong>${p.qty}</strong></p>
        <div class="form-group">
          <label class="form-label">الكمية الفعلية بعد الجرد (أو أدخل التعديل)</label>
          <input type="number" class="form-control" name="actualQty" value="${p.qty}" min="0" required />
        </div>
        <div class="form-group">
          <label class="form-label">السبب / ملاحظة</label>
          <input class="form-control" name="note" value="تسوية جرد مخزون" />
        </div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button>
       <button class="btn btn-primary" data-action="submit-adjust-form">اعتماد التسوية</button>`
    );
  }

  function openProductHistoryModal(productId) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    const moves = db.stockMovements.filter((m) => m.productId === productId).reverse();
    openModal(
      `سجل حركات: ${p.name}`,
      moves.length === 0
        ? '<div class="empty-state">لا توجد حركات مسجلة لهذا المنتج</div>'
        : `<div class="table-wrap"><table><thead><tr><th>التاريخ</th><th>العملية</th><th>التغيير</th><th>التكلفة</th><th>ملاحظة</th></tr></thead><tbody>
            ${moves.map((m) => `<tr><td>${esc(m.date)}</td><td>${esc(MOVEMENT_LABELS[m.type] || m.type)}</td><td style="font-weight:700;color:${m.qtyChange >= 0 ? 'var(--primary)' : 'var(--danger)'}">${m.qtyChange > 0 ? '+' : ''}${m.qtyChange}</td><td>${money(m.unitCost)}</td><td>${esc(m.note)}</td></tr>`).join('')}
          </tbody></table></div>`,
      `<button class="btn btn-secondary" data-action="close-modal">إغلاق</button>`
    );
  }

  let draftItems = [];
  function openSaleModal() {
    const db = window.SahabaDB.getDB();
    if (db.customers.length === 0 || db.products.length === 0) {
      toast('أضف عميلاً ومنتجاً واحداً على الأقل أولاً', 'error');
      return;
    }
    const firstProd = db.products[0];
    draftItems = [{ productId: firstProd.id, qty: 1, price: firstProd.sellPrice }];
    renderSaleModalBody();
  }

  function renderSaleModalBody() {
    const db = window.SahabaDB.getDB();
    const subtotal = draftItems.reduce((a, it) => a + num(it.qty) * num(it.price), 0);
    openModal(
      'إنشاء فاتورة بيع جديدة',
      `<form id="saleForm">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">العميل</label>
            <select class="form-control" name="customerId">
              ${db.customers.map((c) => `<option value="${c.id}">${esc(c.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">التاريخ</label>
            <input type="date" class="form-control" name="date" value="${today()}" required />
          </div>
        </div>
        <div style="margin:10px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong>المنتجات</strong>
            <button type="button" class="btn btn-sm btn-outline" data-action="add-sale-row">+ إضافة صنف</button>
          </div>
          <div id="saleItemsList">
            ${draftItems.map((it, idx) => `
              <div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:6px;margin-bottom:6px;align-items:center;">
                <select class="form-control sale-prod" data-idx="${idx}">
                  ${db.products.map((p) => `<option value="${p.id}" ${p.id === it.productId ? 'selected' : ''}>${esc(p.name)} (متاح: ${p.qty})</option>`).join('')}
                </select>
                <input type="number" class="form-control sale-qty" data-idx="${idx}" value="${it.qty}" min="1" placeholder="الكمية" />
                <input type="number" step="0.01" class="form-control sale-price" data-idx="${idx}" value="${it.price}" min="0" placeholder="السعر" />
                <button type="button" class="btn btn-sm btn-danger" data-action="remove-sale-row" data-idx="${idx}">×</button>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label class="form-label">الخصم</label><input type="number" step="0.01" class="form-control" name="discount" id="saleDiscount" value="0" min="0" /></div>
          <div class="form-group"><label class="form-label">المدفوع للخزنة</label><input type="number" step="0.01" class="form-control" name="paid" id="salePaid" value="${subtotal}" min="0" /></div>
        </div>
        <div class="form-group"><label class="form-label">ملاحظة</label><input class="form-control" name="note" /></div>
        <div class="summary-row"><span>الإجمالي الفرعي:</span><strong id="saleSubtotalLbl">${money(subtotal)}</strong></div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button>
       <button class="btn btn-primary" data-action="submit-sale-form">حفظ الفاتورة</button>`
    );
  }

  function openPurchaseModal() {
    const db = window.SahabaDB.getDB();
    if (db.suppliers.length === 0 || db.products.length === 0) {
      toast('أضف مورداً ومنتجاً واحداً على الأقل أولاً', 'error');
      return;
    }
    const firstProd = db.products[0];
    draftItems = [{ productId: firstProd.id, qty: 1, price: firstProd.buyPrice }];
    renderPurchaseModalBody();
  }

  function renderPurchaseModalBody() {
    const db = window.SahabaDB.getDB();
    const total = draftItems.reduce((a, it) => a + num(it.qty) * num(it.price), 0);
    openModal(
      'إنشاء فاتورة شراء جديدة',
      `<form id="purchaseForm">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">المورد</label>
            <select class="form-control" name="supplierId">
              ${db.suppliers.map((s) => `<option value="${s.id}">${esc(s.name)}</option>`).join('')}
            </select>
          </div>
          <div class="form-group">
            <label class="form-label">التاريخ</label>
            <input type="date" class="form-control" name="date" value="${today()}" required />
          </div>
        </div>
        <div style="margin:10px 0;">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <strong>المنتجات المشتراة</strong>
            <button type="button" class="btn btn-sm btn-outline" data-action="add-pur-row">+ إضافة صنف</button>
          </div>
          <div>
            ${draftItems.map((it, idx) => `
              <div style="display:grid;grid-template-columns:2fr 1fr 1fr auto;gap:6px;margin-bottom:6px;align-items:center;">
                <select class="form-control pur-prod" data-idx="${idx}">
                  ${db.products.map((p) => `<option value="${p.id}" ${p.id === it.productId ? 'selected' : ''}>${esc(p.name)}</option>`).join('')}
                </select>
                <input type="number" class="form-control pur-qty" data-idx="${idx}" value="${it.qty}" min="1" />
                <input type="number" step="0.01" class="form-control pur-price" data-idx="${idx}" value="${it.price}" min="0" />
                <button type="button" class="btn btn-sm btn-danger" data-action="remove-pur-row" data-idx="${idx}">×</button>
              </div>
            `).join('')}
          </div>
        </div>
        <div class="form-grid">
          <div class="form-group"><label class="form-label">المدفوع من الخزنة</label><input type="number" step="0.01" class="form-control" name="paid" id="purPaid" value="${total}" min="0" /></div>
          <div class="form-group"><label class="form-label">ملاحظة</label><input class="form-control" name="note" /></div>
        </div>
        <div class="summary-row"><span>إجمالي الفاتورة:</span><strong id="purTotalLbl">${money(total)}</strong></div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button>
       <button class="btn btn-primary" data-action="submit-purchase-form">حفظ الفاتورة</button>`
    );
  }

  function openCustomerModal() {
    openModal('إضافة عميل جديد', `
      <form id="customerForm">
        <div class="form-group"><label class="form-label">اسم العميل</label><input class="form-control" name="name" required /></div>
        <div class="form-group"><label class="form-label">رقم الهاتف</label><input class="form-control" name="phone" /></div>
        <div class="form-group"><label class="form-label">العنوان</label><input class="form-control" name="address" /></div>
        <div class="form-group"><label class="form-label">رصيد افتتاحي (مديونية سابقة)</label><input type="number" step="0.01" class="form-control" name="openingBalance" value="0" /></div>
      </form>
    `, `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-customer-form">حفظ</button>`);
  }

  function openSupplierModal() {
    openModal('إضافة مورد جديد', `
      <form id="supplierForm">
        <div class="form-group"><label class="form-label">اسم المورد</label><input class="form-control" name="name" required /></div>
        <div class="form-group"><label class="form-label">رقم الهاتف</label><input class="form-control" name="phone" /></div>
        <div class="form-group"><label class="form-label">العنوان</label><input class="form-control" name="address" /></div>
        <div class="form-group"><label class="form-label">رصيد افتتاحي (مديونية سابقة)</label><input type="number" step="0.01" class="form-control" name="openingBalance" value="0" /></div>
      </form>
    `, `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-supplier-form">حفظ</button>`);
  }

  function openPartyPaymentModal(kind, partyId) {
    const db = window.SahabaDB.getDB();
    const isCust = kind === 'customer';
    const sum = isCust ? window.SahabaAccounting.getCustomerSummary(partyId) : window.SahabaAccounting.getSupplierSummary(partyId);
    if (!sum) return;
    const name = isCust ? sum.customer.name : sum.supplier.name;
    openModal(
      isCust ? `تحصيل من العميل: ${name}` : `سداد للمورد: ${name}`,
      `<form id="partyPayForm" data-kind="${kind}" data-id="${partyId}">
        <p style="margin-bottom:10px;">المديونية الحالية: <strong>${money(sum.debt)}</strong></p>
        <div class="form-group"><label class="form-label">المبلغ</label><input type="number" step="0.01" class="form-control" name="amount" value="${sum.debt > 0 ? sum.debt : ''}" min="0.01" required /></div>
        <div class="form-group"><label class="form-label">التاريخ</label><input type="date" class="form-control" name="date" value="${today()}" required /></div>
        <div class="form-group"><label class="form-label">ملاحظة</label><input class="form-control" name="description" value="${isCust ? 'تحصيل دفعة من العميل ' + name : 'سداد دفعة للمورد ' + name}" /></div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-party-pay">تأكيد</button>`
    );
  }

  function openStatementModal(kind, partyId) {
    const db = window.SahabaDB.getDB();
    const isCust = kind === 'customer';
    const sum = isCust ? window.SahabaAccounting.getCustomerSummary(partyId) : window.SahabaAccounting.getSupplierSummary(partyId);
    if (!sum) return;
    const name = isCust ? sum.customer.name : sum.supplier.name;
    const txs = db.cashTransactions.filter((t) => t.partyId === partyId);
    const invs = isCust ? db.sales.filter((s) => s.customerId === partyId) : db.purchases.filter((p) => p.supplierId === partyId);

    openModal(
      `كشف حساب: ${name}`,
      `
        <div class="summary-row"><span>إجمالي الفواتير:</span><strong>${money(sum.totalPurchases)}</strong></div>
        <div class="summary-row"><span>إجمالي المدفوع:</span><strong>${money(sum.totalPaid)}</strong></div>
        <div class="summary-row"><span>المرتجعات:</span><strong>${money(sum.totalReturns)}</strong></div>
        <div class="summary-row"><span>المديونية الحالية:</span><strong style="color:var(--danger)">${money(sum.debt)}</strong></div>
        <div class="summary-row"><span>رصيد دائن:</span><strong style="color:var(--info)">${money(sum.credit)}</strong></div>
        <h4 style="margin:12px 0 6px;">الفواتير</h4>
        ${invs.length === 0 ? '<p style="color:var(--text-muted)">لا توجد فواتير</p>' : `<ul>${invs.map((i) => `<li>#${i.invoiceNo} - ${i.date} - الإجمالي: ${money(i.total)} - المتبقي: ${money(i.remaining)}</li>`).join('')}</ul>`}
        <h4 style="margin:12px 0 6px;">حركات الخزنة المرتبطة</h4>
        ${txs.length === 0 ? '<p style="color:var(--text-muted)">لا توجد حركات مالية</p>' : `<ul>${txs.map((t) => `<li>${t.date} - ${esc(t.description)}: ${money(t.amount)}</li>`).join('')}</ul>`}
      `,
      `<button class="btn btn-secondary" data-action="close-modal">إغلاق</button>`
    );
  }

  function openCashModal() {
    openModal('تسجيل حركة خزنة', `
      <form id="cashForm">
        <div class="form-group">
          <label class="form-label">نوع العملية</label>
          <select class="form-control" name="type">
            <option value="capital_in">إضافة رأس مال (وارد)</option>
            <option value="other_income">إيرادات أخرى (وارد)</option>
            <option value="owner_draw">مسحوبات شخصية (صادر)</option>
            <option value="customer_refund">رد أموال لعميل (صادر)</option>
            <option value="supplier_refund">استلام مستحقات من مورد (وارد)</option>
          </select>
        </div>
        <div class="form-grid">
          <div class="form-group"><label class="form-label">المبلغ</label><input type="number" step="0.01" class="form-control" name="amount" min="0.01" required /></div>
          <div class="form-group"><label class="form-label">التاريخ</label><input type="date" class="form-control" name="date" value="${today()}" required /></div>
        </div>
        <div class="form-group"><label class="form-label">البيان / الوصف</label><input class="form-control" name="description" required /></div>
      </form>
    `, `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-cash-form">تسجيل</button>`);
  }

  function openExpenseModal() {
    openModal('تسجيل مصروف جديد', `
      <form id="expenseForm">
        <div class="form-grid">
          <div class="form-group">
            <label class="form-label">التصنيف</label>
            <select class="form-control" name="category">
              <option value="مواصلات">مواصلات</option>
              <option value="شحن">شحن</option>
              <option value="تغليف">تغليف</option>
              <option value="تسويق">تسويق</option>
              <option value="إيجار">إيجار</option>
              <option value="مصروفات تشغيل">مصروفات تشغيل</option>
              <option value="مصروفات أخرى">مصروفات أخرى</option>
            </select>
          </div>
          <div class="form-group"><label class="form-label">المبلغ</label><input type="number" step="0.01" class="form-control" name="amount" min="0.01" required /></div>
          <div class="form-group"><label class="form-label">التاريخ</label><input type="date" class="form-control" name="date" value="${today()}" required /></div>
          <div class="form-group"><label class="form-label">طريقة الدفع</label><select class="form-control" name="paymentMethod"><option value="نقدي">نقدي (الخزنة)</option><option value="تحويل بنكي">تحويل بنكي</option></select></div>
        </div>
        <div class="form-group"><label class="form-label">الوصف</label><input class="form-control" name="description" /></div>
      </form>
    `, `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-expense-form">حفظ المصروف</button>`);
  }

  function openReturnModal() {
    const db = window.SahabaDB.getDB();
    const isSale = state.returnTab === 'sale_return';
    const invs = isSale ? db.sales : db.purchases;
    if (invs.length === 0) {
      toast('لا توجد فواتير متاحة لعمل مرتجع عليها', 'error');
      return;
    }
    const firstInv = invs[0];
    openModal(
      isSale ? 'تسجيل مرتجع مبيعات' : 'تسجيل مرتجع مشتريات',
      `<form id="returnForm" data-type="${state.returnTab}">
        <div class="form-group">
          <label class="form-label">الفاتورة الأصلية</label>
          <select class="form-control" name="refInvoiceId" id="retInvoiceSelect">
            ${invs.map((i) => `<option value="${i.id}">فاتورة #${i.invoiceNo} (${i.date}) - ${money(i.total)}</option>`).join('')}
          </select>
        </div>
        <div class="form-group">
          <label class="form-label">المنتج</label>
          <select class="form-control" name="productId" id="retProductSelect">
            ${firstInv.items.map((it) => `<option value="${it.productId}">${esc(it.name)} (الكمية بالفاتورة: ${it.qty})</option>`).join('')}
          </select>
        </div>
        <div class="form-grid">
          <div class="form-group"><label class="form-label">الكمية المرتجعة</label><input type="number" class="form-control" name="qty" value="1" min="1" required /></div>
          <div class="form-group"><label class="form-label">التاريخ</label><input type="date" class="form-control" name="date" value="${today()}" required /></div>
        </div>
        <div class="form-group"><label class="form-label">سبب المرتجع</label><input class="form-control" name="note" /></div>
      </form>`,
      `<button class="btn btn-secondary" data-action="close-modal">إلغاء</button><button class="btn btn-primary" data-action="submit-return-form">تسجيل المرتجع</button>`
    );
  }

  function openInvoiceDetail(kind, id) {
    const db = window.SahabaDB.getDB();
    const inv = kind === 'sale' ? db.sales.find((s) => s.id === id) : db.purchases.find((p) => p.id === id);
    if (!inv) return;
    openModal(
      `${kind === 'sale' ? 'فاتورة بيع' : 'فاتورة شراء'} #${inv.invoiceNo}`,
      `
        <p style="margin-bottom:8px;">التاريخ: <strong>${inv.date}</strong></p>
        <div class="table-wrap"><table>
          <thead><tr><th>المنتج</th><th>الكمية</th><th>السعر</th><th>الإجمالي</th></tr></thead>
          <tbody>${inv.items.map((i) => `<tr><td>${esc(i.name)}</td><td>${i.qty}</td><td>${money(i.price)}</td><td>${money(i.total)}</td></tr>`).join('')}</tbody>
        </table></div>
        <div style="margin-top:10px;">
          <div class="summary-row"><span>الإجمالي:</span><strong>${money(inv.total)}</strong></div>
          <div class="summary-row"><span>المدفوع:</span><strong>${money(inv.paid)}</strong></div>
          <div class="summary-row"><span>المتبقي:</span><strong>${money(inv.remaining)}</strong></div>
        </div>
      `,
      `<button class="btn btn-secondary" data-action="close-modal">إغلاق</button>`
    );
  }

  window.SahabaPages = {
    state,
    draftItemsRef: () => draftItems,
    setDraftItems: (items) => { draftItems = items; },
    renderInventory,
    renderSales,
    renderPurchases,
    renderCustomers,
    renderSuppliers,
    renderCash,
    renderExpenses,
    renderAccounting,
    renderReturns,
    renderReports,
    renderSettings,
    openProductModal,
    openAdjustStockModal,
    openProductHistoryModal,
    openSaleModal,
    renderSaleModalBody,
    openPurchaseModal,
    renderPurchaseModalBody,
    openCustomerModal,
    openSupplierModal,
    openPartyPaymentModal,
    openStatementModal,
    openCashModal,
    openExpenseModal,
    openReturnModal,
    openInvoiceDetail
  };
})();
