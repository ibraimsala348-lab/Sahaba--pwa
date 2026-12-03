(function () {
  const { money, esc, CASH_TYPE_LABELS } = window.SahabaHelpers;

  function renderSalesPurchasesSVG(salesTotal, purchasesTotal, expensesTotal, profitTotal) {
    const vals = [
      { label: 'المبيعات', value: Math.max(0, salesTotal), color: '#059669' },
      { label: 'المشتريات', value: Math.max(0, purchasesTotal), color: '#2563eb' },
      { label: 'المصروفات', value: Math.max(0, expensesTotal), color: '#d97706' },
      { label: 'صافي الربح', value: Math.max(0, profitTotal), color: '#0f172a' }
    ];
    const maxVal = Math.max(100, ...vals.map((v) => v.value));
    const bars = vals.map((v, idx) => {
      const h = Math.round((v.value / maxVal) * 120);
      const x = 30 + idx * 95;
      const y = 140 - h;
      return `
        <g>
          <rect x="${x}" y="${y}" width="46" height="${h}" rx="6" fill="${v.color}"></rect>
          <text x="${x + 23}" y="${y - 6}" text-anchor="middle" font-size="11" font-weight="700" fill="#334155">${Math.round(v.value).toLocaleString('en-US')}</text>
          <text x="${x + 23}" y="160" text-anchor="middle" font-size="11.5" font-weight="600" fill="#475569">${v.label}</text>
        </g>
      `;
    }).join('');
    return `
      <svg viewBox="0 0 420 175" style="width:100%;height:auto;max-height:210px;display:block;">
        <line x1="15" y1="140" x2="405" y2="140" stroke="#e2e8f0" stroke-width="1.5"></line>
        ${bars}
      </svg>
    `;
  }

  function render() {
    const db = window.SahabaDB.getDB();
    const ov = window.SahabaAccounting.getFinancialOverview();
    const lowStock = db.products.filter((p) => p.qty <= p.minQty);
    const totalPurchases = db.purchases.reduce((a, b) => a + Number(b.total || 0), 0);
    const recentCash = [...db.cashTransactions].slice(-6).reverse();

    return `
      <div class="kpi-grid">
        <div class="kpi-card">
          <span class="kpi-label">رصيد الخزنة الحالي</span>
          <span class="kpi-value positive">${money(ov.cashBalance)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">قيمة المخزون الموجود</span>
          <span class="kpi-value info">${money(ov.inventoryValue)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">إجمالي المبيعات (صافي)</span>
          <span class="kpi-value">${money(ov.revenue)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">صافي الربح</span>
          <span class="kpi-value ${ov.netProfit >= 0 ? 'positive' : 'negative'}">${money(ov.netProfit)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">عدد المنتجات</span>
          <span class="kpi-value">${db.products.length}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">منتجات منخفضة المخزون</span>
          <span class="kpi-value ${lowStock.length > 0 ? 'warning' : 'positive'}">${lowStock.length}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">إجمالي ديون العملاء</span>
          <span class="kpi-value info">${money(ov.customerReceivables)}</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-label">إجمالي ديون الموردين</span>
          <span class="kpi-value negative">${money(ov.supplierPayables)}</span>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <span class="card-title">ملخص حركة البيع والشراء والأرباح</span>
            <button class="btn btn-sm btn-primary" data-action="quick-sale">+ فاتورة بيع</button>
          </div>
          ${renderSalesPurchasesSVG(ov.revenue, totalPurchases, ov.totalExpenses, ov.netProfit)}
        </div>

        <div class="card">
          <div class="card-header">
            <span class="card-title">تنبيهات المخزون المنخفض</span>
            <button class="btn btn-sm btn-outline" data-nav="inventory">إدارة المخزون</button>
          </div>
          ${lowStock.length === 0
            ? '<div class="empty-state">كل المنتجات متوفرة بكميات آمنة</div>'
            : `<div class="table-wrap"><table><thead><tr><th>المنتج</th><th>المتاح</th><th>حد التنبيه</th></tr></thead><tbody>
                ${lowStock.map((p) => `<tr><td>${esc(p.name)}</td><td><span class="badge badge-danger">${p.qty}</span></td><td>${p.minQty}</td></tr>`).join('')}
               </tbody></table></div>`
          }
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <span class="card-title">آخر العمليات المالية بالخزنة</span>
          <button class="btn btn-sm btn-outline" data-nav="cash">عرض الخزنة</button>
        </div>
        ${recentCash.length === 0
          ? '<div class="empty-state">لا توجد عمليات مالية بعد</div>'
          : `<div class="table-wrap"><table>
              <thead><tr><th>التاريخ</th><th>النوع</th><th>البيان</th><th>المبلغ</th></tr></thead>
              <tbody>
                ${recentCash.map((t) => `
                  <tr>
                    <td>${esc(t.date)}</td>
                    <td><span class="badge ${t.direction === 'in' ? 'badge-success' : 'badge-danger'}">${esc(CASH_TYPE_LABELS[t.type] || t.type)}</span></td>
                    <td>${esc(t.description)}</td>
                    <td style="font-weight:700;color:${t.direction === 'in' ? 'var(--primary)' : 'var(--danger)'}">${t.direction === 'in' ? '+' : '-'}${money(t.amount)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table></div>`
        }
      </div>
    `;
  }

  window.SahabaDashboard = { render };
})();
