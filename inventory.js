(function () {
  const { uid, today, num, round2 } = window.SahabaHelpers;

  function addProduct(data) {
    const db = window.SahabaDB.getDB();
    const qty = Math.max(0, num(data.qty));
    const buyPrice = Math.max(0, num(data.buyPrice));
    const product = {
      id: uid('p'),
      code: (data.code || '').trim() || ('PRD-' + (db.products.length + 101)),
      name: data.name.trim(),
      buyPrice,
      sellPrice: Math.max(0, num(data.sellPrice)),
      qty,
      minQty: Math.max(0, num(data.minQty || db.settings.lowStockDefault)),
      avgCost: buyPrice,
      createdAt: today()
    };
    db.products.push(product);
    if (qty > 0) {
      db.stockMovements.push({
        id: uid('m'),
        date: today(),
        productId: product.id,
        productName: product.name,
        type: 'initial',
        qtyChange: qty,
        unitCost: buyPrice,
        refId: product.id,
        note: 'رصيد افتتاحي للمنتج'
      });
    }
    window.SahabaDB.save(db);
    return product;
  }

  function updateProduct(id, data) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === id);
    if (!p) return null;
    p.code = (data.code || p.code).trim();
    p.name = data.name.trim();
    p.buyPrice = Math.max(0, num(data.buyPrice));
    p.sellPrice = Math.max(0, num(data.sellPrice));
    p.minQty = Math.max(0, num(data.minQty));
    window.SahabaDB.save(db);
    return p;
  }

  function adjustStock(productId, deltaQty, note = 'تسوية مخزون') {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return { ok: false, error: 'المنتج غير موجود' };
    const delta = num(deltaQty);
    if (delta === 0) return { ok: false, error: 'الكمية لا يمكن أن تكون صفراً' };
    if (p.qty + delta < 0) return { ok: false, error: 'لا يمكن أن تصبح الكمية أقل من صفر' };

    p.qty = round2(p.qty + delta);
    db.stockMovements.push({
      id: uid('m'),
      date: today(),
      productId: p.id,
      productName: p.name,
      type: 'adjustment',
      qtyChange: delta,
      unitCost: p.avgCost,
      refId: null,
      note: note || (delta > 0 ? 'زيادة مخزون' : 'عجز مخزون')
    });
    window.SahabaDB.save(db);
    return { ok: true, product: p };
  }

  function applyPurchaseStock(productId, qtyAdded, unitPrice, refId, note, date) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    const q = Math.max(0, num(qtyAdded));
    const price = Math.max(0, num(unitPrice));
    const oldVal = num(p.qty) * num(p.avgCost);
    const newVal = q * price;
    const totalQty = round2(num(p.qty) + q);
    p.avgCost = totalQty > 0 ? round2((oldVal + newVal) / totalQty) : price;
    p.buyPrice = price;
    p.qty = totalQty;

    db.stockMovements.push({
      id: uid('m'),
      date: date || today(),
      productId: p.id,
      productName: p.name,
      type: 'purchase',
      qtyChange: q,
      unitCost: price,
      refId,
      note
    });
  }

  function applySaleStock(productId, qtySold, refId, note, date) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return { ok: false, error: 'منتج غير موجود' };
    const q = Math.max(0, num(qtySold));
    if (p.qty < q) return { ok: false, error: `الكمية المتاحة من (${p.name}) هي ${p.qty} فقط` };
    const unitCost = num(p.avgCost);
    p.qty = round2(p.qty - q);

    db.stockMovements.push({
      id: uid('m'),
      date: date || today(),
      productId: p.id,
      productName: p.name,
      type: 'sale',
      qtyChange: -q,
      unitCost,
      refId,
      note
    });
    return { ok: true, unitCost };
  }

  function applySaleReturnStock(productId, qtyRet, origUnitCost, refId, note, date) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return;
    const q = Math.max(0, num(qtyRet));
    const oldVal = num(p.qty) * num(p.avgCost);
    const retVal = q * num(origUnitCost);
    const totalQty = round2(num(p.qty) + q);
    p.avgCost = totalQty > 0 ? round2((oldVal + retVal) / totalQty) : num(origUnitCost);
    p.qty = totalQty;

    db.stockMovements.push({
      id: uid('m'),
      date: date || today(),
      productId: p.id,
      productName: p.name,
      type: 'sale_return',
      qtyChange: q,
      unitCost: num(origUnitCost),
      refId,
      note
    });
  }

  function applyPurchaseReturnStock(productId, qtyRet, origBuyPrice, refId, note, date) {
    const db = window.SahabaDB.getDB();
    const p = db.products.find((x) => x.id === productId);
    if (!p) return { ok: false, error: 'منتج غير موجود' };
    const q = Math.max(0, num(qtyRet));
    if (p.qty < q) return { ok: false, error: `الكمية المتاحة بالمخزون من (${p.name}) أقل من المرتجع` };
    const newTotalVal = Math.max(0, num(p.qty) * num(p.avgCost) - q * num(origBuyPrice));
    const newQty = round2(num(p.qty) - q);
    p.avgCost = newQty > 0 ? round2(newTotalVal / newQty) : num(origBuyPrice);
    p.qty = newQty;

    db.stockMovements.push({
      id: uid('m'),
      date: date || today(),
      productId: p.id,
      productName: p.name,
      type: 'purchase_return',
      qtyChange: -q,
      unitCost: num(origBuyPrice),
      refId,
      note
    });
    return { ok: true };
  }

  window.SahabaInventory = {
    addProduct,
    updateProduct,
    adjustStock,
    applyPurchaseStock,
    applySaleStock,
    applySaleReturnStock,
    applyPurchaseReturnStock
  };
})();
