(function () {
  const { num, round2 } = window.SahabaHelpers;

  function getCustomerSummary(customerId) {
    const db = window.SahabaDB.getDB();
    const customer = db.customers.find((c) => c.id === customerId);
    if (!customer) return null;

    const sales = db.sales.filter((s) => s.customerId === customerId);
    const returns = db.returns.filter((r) => r.type === 'sale_return' && r.partyId === customerId);
    const collections = db.cashTransactions.filter((t) => t.type === 'customer_collection' && t.partyId === customerId);
    const refunds = db.cashTransactions.filter((t) => t.type === 'customer_refund' && t.partyId === customerId);

    const totalPurchases = round2(sales.reduce((acc, s) => acc + num(s.total), 0));
    const totalPaidAtSale = round2(sales.reduce((acc, s) => acc + num(s.paid), 0));
    const totalCollections = round2(collections.reduce((acc, t) => acc + num(t.amount), 0));
    const totalReturns = round2(returns.reduce((acc, r) => acc + num(r.total), 0));
    const totalRefunds = round2(refunds.reduce((acc, t) => acc + num(t.amount), 0));
    const totalPaid = round2(totalPaidAtSale + totalCollections);

    const netBalance = round2(
      num(customer.openingBalance) + totalPurchases - totalPaid - totalReturns + totalRefunds
    );

    return {
      customer,
      totalPurchases,
      totalPaid,
      totalCollections,
      totalReturns,
      totalRefunds,
      netBalance,
      debt: netBalance > 0 ? netBalance : 0,
      credit: netBalance < 0 ? round2(Math.abs(netBalance)) : 0
    };
  }

  function getSupplierSummary(supplierId) {
    const db = window.SahabaDB.getDB();
    const supplier = db.suppliers.find((s) => s.id === supplierId);
    if (!supplier) return null;

    const purchases = db.purchases.filter((p) => p.supplierId === supplierId);
    const returns = db.returns.filter((r) => r.type === 'purchase_return' && r.partyId === supplierId);
    const payments = db.cashTransactions.filter((t) => t.type === 'supplier_payment' && t.partyId === supplierId);
    const refunds = db.cashTransactions.filter((t) => t.type === 'supplier_refund' && t.partyId === supplierId);

    const totalPurchases = round2(purchases.reduce((acc, p) => acc + num(p.total), 0));
    const totalPaidAtPurchase = round2(purchases.reduce((acc, p) => acc + num(p.paid), 0));
    const totalPayments = round2(payments.reduce((acc, t) => acc + num(t.amount), 0));
    const totalReturns = round2(returns.reduce((acc, r) => acc + num(r.total), 0));
    const totalRefunds = round2(refunds.reduce((acc, t) => acc + num(t.amount), 0));
    const totalPaid = round2(totalPaidAtPurchase + totalPayments);

    const netBalance = round2(
      num(supplier.openingBalance) + totalPurchases - totalPaid - totalReturns + totalRefunds
    );

    return {
      supplier,
      totalPurchases,
      totalPaid,
      totalPayments,
      totalReturns,
      totalRefunds,
      netBalance,
      debt: netBalance > 0 ? netBalance : 0,
      credit: netBalance < 0 ? round2(Math.abs(netBalance)) : 0
    };
  }

  function getCashSummary(period = 'all') {
    const db = window.SahabaDB.getDB();
    const tx = db.cashTransactions.filter((t) => window.SahabaHelpers.isDateInPeriod(t.date, period));
    const totalIn = round2(tx.filter((t) => t.direction === 'in').reduce((a, b) => a + num(b.amount), 0));
    const totalOut = round2(tx.filter((t) => t.direction === 'out').reduce((a, b) => a + num(b.amount), 0));
    return {
      transactions: tx,
      totalIn,
      totalOut,
      balance: round2(totalIn - totalOut)
    };
  }

  function getFinancialOverview() {
    const db = window.SahabaDB.getDB();
    const cashAll = getCashSummary('all');

    const inventoryValue = round2(
      db.products.reduce((acc, p) => acc + num(p.qty) * num(p.avgCost), 0)
    );

    const grossSales = round2(db.sales.reduce((acc, s) => acc + num(s.total), 0));
    const salesReturnsTotal = round2(
      db.returns.filter((r) => r.type === 'sale_return').reduce((acc, r) => acc + num(r.total), 0)
    );
    const revenue = round2(grossSales - salesReturnsTotal);

    const grossCOGS = round2(db.sales.reduce((acc, s) => acc + num(s.cogs), 0));
    const returnedCOGS = round2(
      db.returns
        .filter((r) => r.type === 'sale_return')
        .reduce((acc, r) => acc + r.items.reduce((s, it) => s + num(it.qty) * num(it.unitCost), 0), 0)
    );
    const cogs = round2(Math.max(0, grossCOGS - returnedCOGS));
    const grossProfit = round2(revenue - cogs);

    const totalExpenses = round2(db.expenses.reduce((acc, e) => acc + num(e.amount), 0));
    const otherIncome = round2(
      db.cashTransactions.filter((t) => t.type === 'other_income').reduce((acc, t) => acc + num(t.amount), 0)
    );
    const netProfit = round2(grossProfit - totalExpenses + otherIncome);

    let customerReceivables = 0;
    let customerCredits = 0;
    db.customers.forEach((c) => {
      const s = getCustomerSummary(c.id);
      if (s) {
        customerReceivables += s.debt;
        customerCredits += s.credit;
      }
    });

    let supplierPayables = 0;
    let supplierCredits = 0;
    db.suppliers.forEach((sup) => {
      const s = getSupplierSummary(sup.id);
      if (s) {
        supplierPayables += s.debt;
        supplierCredits += s.credit;
      }
    });

    const capitalAdded = round2(
      db.cashTransactions.filter((t) => t.type === 'capital_in').reduce((acc, t) => acc + num(t.amount), 0)
    );
    const ownerDraws = round2(
      db.cashTransactions.filter((t) => t.type === 'owner_draw').reduce((acc, t) => acc + num(t.amount), 0)
    );
    const netCapital = round2(capitalAdded - ownerDraws);

    const totalAssets = round2(cashAll.balance + inventoryValue + customerReceivables + supplierCredits);
    const totalLiabilities = round2(supplierPayables + customerCredits);

    return {
      cashBalance: cashAll.balance,
      cashIn: cashAll.totalIn,
      cashOut: cashAll.totalOut,
      inventoryValue,
      grossSales,
      salesReturnsTotal,
      revenue,
      cogs,
      grossProfit,
      totalExpenses,
      otherIncome,
      netProfit,
      customerReceivables: round2(customerReceivables),
      customerCredits: round2(customerCredits),
      supplierPayables: round2(supplierPayables),
      supplierCredits: round2(supplierCredits),
      capitalAdded,
      ownerDraws,
      netCapital,
      totalAssets,
      totalLiabilities,
      netEquity: round2(totalAssets - totalLiabilities)
    };
  }

  window.SahabaAccounting = {
    getCustomerSummary,
    getSupplierSummary,
    getCashSummary,
    getFinancialOverview
  };
})();
