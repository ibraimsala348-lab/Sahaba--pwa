(function () {
  const { uid, today, num, round2 } = window.SahabaHelpers;

  const IN_TYPES = ['capital_in', 'sale_payment', 'customer_collection', 'other_income', 'supplier_refund'];

  function recordCash({ date, type, amount, partyId = null, refId = null, description = '' }, skipSave = false) {
    const db = window.SahabaDB.getDB();
    const amt = round2(num(amount));
    if (amt <= 0) return { ok: false, error: 'المبلغ يجب أن يكون أكبر من صفر' };

    const direction = IN_TYPES.includes(type) ? 'in' : 'out';
    if (direction === 'out') {
      const currentBal = window.SahabaAccounting.getCashSummary('all').balance;
      if (amt > currentBal) {
        return { ok: false, error: `رصيد الخزنة الحالي (${window.SahabaHelpers.money(currentBal)}) غير كافٍ لهذه العملية` };
      }
    }

    const entry = {
      id: uid('ch'),
      date: date || today(),
      type,
      direction,
      amount: amt,
      partyId,
      refId,
      description: description || window.SahabaHelpers.CASH_TYPE_LABELS[type] || 'حركة خزنة'
    };
    db.cashTransactions.push(entry);
    if (!skipSave) window.SahabaDB.save(db);
    return { ok: true, entry };
  }

  function addExpense({ date, category, amount, paymentMethod, description }) {
    const db = window.SahabaDB.getDB();
    const amt = round2(num(amount));
    if (amt <= 0) return { ok: false, error: 'مبلغ المصروف يجب أن يكون أكبر من صفر' };

    const expId = uid('ex');
    const cashRes = recordCash({
      date: date || today(),
      type: 'expense',
      amount: amt,
      refId: expId,
      description: `مصروف (${category}): ${description || '-'}`
    }, true);
    if (!cashRes.ok) return cashRes;

    db.expenses.push({
      id: expId,
      date: date || today(),
      category,
      amount: amt,
      paymentMethod: paymentMethod || 'نقدي',
      description: description || ''
    });
    window.SahabaDB.save(db);
    return { ok: true };
  }

  window.SahabaCash = {
    recordCash,
    addExpense
  };
})();
