(function () {
  const { uid, today, num, round2 } = window.SahabaHelpers;

  function createSale({ date, customerId, items, discount, paid, note }) {
    const db = window.SahabaDB.getDB();
    if (!customerId) return { ok: false, error: 'اختر العميل أولاً' };
    if (!items || items.length === 0) return { ok: false, error: 'أضف منتجاً واحداً على الأقل' };

    // Validate stock first
    for (const it of items) {
      const p = db.products.find((x) => x.id === it.productId);
      if (!p) return { ok: false, error: 'منتج غير موجود' };
      if (num(it.qty) <= 0) return { ok: false, error: 'الكمية يجب أن تكون أكبر من صفر' };
      if (p.qty < num(it.qty)) {
        return { ok: false, error: `الكمية المتاحة من (${p.name}) هي ${p.qty} فقط` };
      }
    }

    const invoiceNo = String(db.counters.sale++);
    const saleId = uid('sal');
    const saleDate = date || today();
    let subtotal = 0;
    let cogs = 0;
    const finalItems = [];

    for (const it of items) {
      const res = window.SahabaInventory.applySaleStock(
        it.productId, it.qty, saleId, `فاتورة بيع #${invoiceNo}`, saleDate
      );
      if (!res.ok) return res;
      const p = db.products.find((x) => x.id === it.productId);
      const lineTotal = round2(num(it.qty) * num(it.price));
      const lineCogs = round2(num(it.qty) * num(res.unitCost));
      subtotal += lineTotal;
      cogs += lineCogs;
      finalItems.push({
        productId: p.id,
        name: p.name,
        qty: num(it.qty),
        price: num(it.price),
        unitCost: num(res.unitCost),
        total: lineTotal
      });
    }

    subtotal = round2(subtotal);
    const disc = Math.max(0, round2(num(discount)));
    const total = Math.max(0, round2(subtotal - disc));
    const paidAmt = Math.min(total, Math.max(0, round2(num(paid))));
    const remaining = round2(total - paidAmt);
    const profit = round2(total - cogs);

    const sale = {
      id: saleId,
      invoiceNo,
      date: saleDate,
      customerId,
      items: finalItems,
      subtotal,
      discount: disc,
      total,
      paid: paidAmt,
      remaining,
      cogs: round2(cogs),
      profit,
      note: note || ''
    };

    db.sales.push(sale);
    if (paidAmt > 0) {
      window.SahabaCash.recordCash({
        date: saleDate,
        type: 'sale_payment',
        amount: paidAmt,
        partyId: customerId,
        refId: saleId,
        description: `دفعة فاتورة بيع #${invoiceNo}`
      }, true);
    }

    window.SahabaDB.save(db);
    return { ok: true, sale };
  }

  function createPurchase({ date, supplierId, items, paid, note }) {
    const db = window.SahabaDB.getDB();
    if (!supplierId) return { ok: false, error: 'اختر المورد أولاً' };
    if (!items || items.length === 0) return { ok: false, error: 'أضف منتجاً واحداً على الأقل' };

    for (const it of items) {
      if (num(it.qty) <= 0 || num(it.price) < 0) {
        return { ok: false, error: 'تأكد من صحة الكميات وأسعار الشراء' };
      }
    }

    const invoiceNo = String(db.counters.purchase++);
    const purId = uid('pur');
    const purDate = date || today();
    let total = 0;
    const finalItems = [];

    for (const it of items) {
      const p = db.products.find((x) => x.id === it.productId);
      if (!p) return { ok: false, error: 'منتج غير موجود' };
      const lineTotal = round2(num(it.qty) * num(it.price));
      total += lineTotal;
      finalItems.push({
        productId: p.id,
        name: p.name,
        qty: num(it.qty),
        price: num(it.price),
        total: lineTotal
      });
    }

    total = round2(total);
    const paidAmt = Math.min(total, Math.max(0, round2(num(paid))));
    const remaining = round2(total - paidAmt);

    if (paidAmt > 0) {
      const cashBal = window.SahabaAccounting.getCashSummary('all').balance;
      if (paidAmt > cashBal) {
        return { ok: false, error: `رصيد الخزنة الحالي (${window.SahabaHelpers.money(cashBal)}) لا يكفي لدفع ${window.SahabaHelpers.money(paidAmt)}` };
      }
    }

    for (const it of finalItems) {
      window.SahabaInventory.applyPurchaseStock(
        it.productId, it.qty, it.price, purId, `فاتورة شراء #${invoiceNo}`, purDate
      );
    }

    const purchase = {
      id: purId,
      invoiceNo,
      date: purDate,
      supplierId,
      items: finalItems,
      total,
      paid: paidAmt,
      remaining,
      note: note || ''
    };
    db.purchases.push(purchase);

    if (paidAmt > 0) {
      window.SahabaCash.recordCash({
        date: purDate,
        type: 'purchase_payment',
        amount: paidAmt,
        partyId: supplierId,
        refId: purId,
        description: `دفعة فاتورة شراء #${invoiceNo}`
      }, true);
    }

    window.SahabaDB.save(db);
    return { ok: true, purchase };
  }

  function createReturn({ type, refInvoiceId, productId, qty, note, date }) {
    const db = window.SahabaDB.getDB();
    const q = num(qty);
    if (q <= 0) return { ok: false, error: 'الكمية المرتجعة يجب أن تكون أكبر من صفر' };

    const retDate = date || today();
    const retId = uid('ret');

    if (type === 'sale_return') {
      const sale = db.sales.find((s) => s.id === refInvoiceId);
      if (!sale) return { ok: false, error: 'فاتورة البيع غير موجودة' };
      const item = sale.items.find((i) => i.productId === productId);
      if (!item) return { ok: false, error: 'المنتج غير موجود في هذه الفاتورة' };

      const alreadyReturned = db.returns
        .filter((r) => r.type === 'sale_return' && r.refInvoiceId === sale.id)
        .reduce((sum, r) => {
          const ri = r.items.find((x) => x.productId === productId);
          return sum + (ri ? num(ri.qty) : 0);
        }, 0);

      if (q > num(item.qty) - alreadyReturned) {
        return { ok: false, error: `الحد الأقصى المتاح للإرجاع هو ${num(item.qty) - alreadyReturned}` };
      }

      const lineTotal = round2(q * num(item.price));
      window.SahabaInventory.applySaleReturnStock(
        productId, q, item.unitCost, retId, `مرتجع مبيعات من فاتورة #${sale.invoiceNo}`, retDate
      );

      db.returns.push({
        id: retId,
        returnNo: String(db.counters.return++),
        date: retDate,
        type: 'sale_return',
        refInvoiceId: sale.id,
        refInvoiceNo: sale.invoiceNo,
        partyId: sale.customerId,
        items: [{ productId, name: item.name, qty: q, price: item.price, unitCost: item.unitCost, total: lineTotal }],
        total: lineTotal,
        note: note || ''
      });
      window.SahabaDB.save(db);
      return { ok: true };
    } else {
      const pur = db.purchases.find((p) => p.id === refInvoiceId);
      if (!pur) return { ok: false, error: 'فاتورة الشراء غير موجودة' };
      const item = pur.items.find((i) => i.productId === productId);
      if (!item) return { ok: false, error: 'المنتج غير موجود في هذه الفاتورة' };

      const alreadyReturned = db.returns
        .filter((r) => r.type === 'purchase_return' && r.refInvoiceId === pur.id)
        .reduce((sum, r) => {
          const ri = r.items.find((x) => x.productId === productId);
          return sum + (ri ? num(ri.qty) : 0);
        }, 0);

      if (q > num(item.qty) - alreadyReturned) {
        return { ok: false, error: `الحد الأقصى المتاح للإرجاع هو ${num(item.qty) - alreadyReturned}` };
      }

      const res = window.SahabaInventory.applyPurchaseReturnStock(
        productId, q, item.price, retId, `مرتجع مشتريات من فاتورة #${pur.invoiceNo}`, retDate
      );
      if (!res.ok) return res;

      const lineTotal = round2(q * num(item.price));
      db.returns.push({
        id: retId,
        returnNo: String(db.counters.return++),
        date: retDate,
        type: 'purchase_return',
        refInvoiceId: pur.id,
        refInvoiceNo: pur.invoiceNo,
        partyId: pur.supplierId,
        items: [{ productId, name: item.name, qty: q, price: item.price, total: lineTotal }],
        total: lineTotal,
        note: note || ''
      });
      window.SahabaDB.save(db);
      return { ok: true };
    }
  }

  window.SahabaTransactions = {
    createSale,
    createPurchase,
    createReturn
  };
})();
