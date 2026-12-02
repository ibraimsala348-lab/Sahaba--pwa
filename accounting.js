
"use strict";

/* =========================================
   SAHABA V3
   Accounting Engine
   Weighted Average Cost
   ========================================= */

window.Sahaba = window.Sahaba || {};

(function () {

  const H = window.Sahaba.helpers;

  if (!H) {
    throw new Error("يجب تحميل helpers.js قبل accounting.js");
  }

  // تقريب جميع النتائج المالية
  function round(value) {
    return H.roundMoney(value);
  }

  // التأكد من وجود قاعدة بيانات
  function getDB(db) {
    const database = db || window.Sahaba.database.load();
    window.Sahaba.database.validate(database);
    return database;
  }

  // الحصول على إجمالي قيمة عناصر العملية
  function calculateItemsTotal(items) {
    if (!Array.isArray(items)) return 0;

    return round(items.reduce(function (total, item) {
      const quantity = H.validNumber(item.quantity, "الكمية");
      const price = H.validNumber(item.price, "السعر");

      return total + quantity * price;
    }, 0));
  }

  // حساب إجمالي المبيعات
  function getGrossSales(db) {
    const database = getDB(db);

    return round(database.sales.reduce(function (total, sale) {
      return total + H.validNumber(sale.total || 0);
    }, 0));
  }

  // حساب مرتجعات المبيعات
  function getSalesReturns(db) {
    const database = getDB(db);

    return round(database.salesReturns.reduce(function (total, item) {
      return total + H.validNumber(item.total || 0);
    }, 0));
  }

  // صافي المبيعات
  function getNetSales(db) {
    return round(getGrossSales(db) - getSalesReturns(db));
  }

  // إجمالي المشتريات
  function getGrossPurchases(db) {
    const database = getDB(db);

    return round(database.purchases.reduce(function (total, purchase) {
      return total + H.validNumber(purchase.total || 0);
    }, 0));
  }

  // مرتجعات المشتريات
  function getPurchaseReturns(db) {
    const database = getDB(db);

    return round(database.purchaseReturns.reduce(function (total, item) {
      return total + H.validNumber(item.total || 0);
    }, 0));
  }

  // تكلفة البضاعة المباعة
  function getCostOfGoodsSold(db) {
    const database = getDB(db);

    const salesCost = database.sales.reduce(function (total, sale) {
      return total + H.validNumber(sale.costTotal || 0);
    }, 0);

    const returnedCost = database.salesReturns.reduce(function (total, item) {
      return total + H.validNumber(item.costTotal || 0);
    }, 0);

    return round(salesCost - returnedCost);
  }

  // المصروفات التشغيلية
  function getExpenses(db) {
    const database = getDB(db);

    return round(database.expenses.reduce(function (total, expense) {
      return total + H.validNumber(expense.amount || 0);
    }, 0));
  }

  // مجمل الربح
  function getGrossProfit(db) {
    return round(getNetSales(db) - getCostOfGoodsSold(db));
  }

  // صافي الربح
  function getNetProfit(db) {
    return round(getGrossProfit(db) - getExpenses(db));
  }

  // إجمالي المبالغ المحصلة من العملاء
  function getCollections(db) {
    const database = getDB(db);

    return round(database.collections.reduce(function (total, item) {
      return total + H.validNumber(item.amount || 0);
    }, 0));
  }

  // إجمالي النقدية الداخلة من المبيعات المدفوعة مباشرة
  function getDirectSalePayments(db) {
    const database = getDB(db);

    return round(database.sales.reduce(function (total, sale) {
      return total + H.validNumber(sale.paid || 0);
    }, 0));
  }

  // إجمالي مدفوعات المشتريات
  function getPurchasePayments(db) {
    const database = getDB(db);

    return round(database.purchases.reduce(function (total, purchase) {
      return total + H.validNumber(purchase.paid || 0);
    }, 0));
  }

  // إجمالي المبالغ المدفوعة للموردين
  function getSupplierPayments(db) {
    const database = getDB(db);

    return round(database.cashTransactions.reduce(function (total, item) {
      if (item.type !== "supplier_payment") return total;
      return total + H.validNumber(item.amount || 0);
    }, 0));
  }

  // ديون العملاء
  function getCustomerDebts(db) {
    const database = getDB(db);

    const salesDebts = database.sales.reduce(function (total, sale) {
      return total + Math.max(
        0,
        H.validNumber(sale.total || 0) -
        H.validNumber(sale.paid || 0)
      );
    }, 0);

    const collections = database.collections.reduce(function (total, item) {
      return total + H.validNumber(item.amount || 0);
    }, 0);

    const returns = database.salesReturns.reduce(function (total, item) {
      return total + H.validNumber(item.total || 0);
    }, 0);

    return round(Math.max(0, salesDebts - collections - returns));
  }

  // ديون الموردين
  function getSupplierDebts(db) {
    const database = getDB(db);

    const purchasesDebts = database.purchases.reduce(function (total, item) {
      return total + Math.max(
        0,
        H.validNumber(item.total || 0) -
        H.validNumber(item.paid || 0)
      );
    }, 0);

    const payments = database.cashTransactions.reduce(function (total, item) {
      if (item.type !== "supplier_payment") return total;
      return total + H.validNumber(item.amount || 0);
    }, 0);

    const returns = database.purchaseReturns.reduce(function (total, item) {
      return total + H.validNumber(item.total || 0);
    }, 0);

    return round(Math.max(0, purchasesDebts - payments - returns));
  }

  // تكلفة المخزون الحالية
  function getInventoryValue(db) {
    const database = getDB(db);

    return round(database.products.reduce(function (total, product) {
      const quantity = H.validNumber(product.stock || 0);
      const cost = H.validNumber(product.averageCost || 0);

      return total + quantity * cost;
    }, 0));
  }

  // إجمالي عدد الوحدات في المخزون
  function getInventoryQuantity(db) {
    const database = getDB(db);

    return round(database.products.reduce(function (total, product) {
      return total + H.validNumber(product.stock || 0);
    }, 0));
  }

  // رأس المال الافتتاحي المسجل
  function getOpeningCapital(db) {
    const database = getDB(db);

    return H.validNumber(
      database.openingBalances.capital || 0
    );
  }

  // السحوبات الشخصية
  function getPersonalWithdrawals(db) {
    const database = getDB(db);

    return round(database.cashTransactions.reduce(function (total, item) {
      if (item.type !== "personal_withdrawal") return total;
      return total + H.validNumber(item.amount || 0);
    }, 0));
  }

  // ملخص مالي شامل
  function getFinancialSummary(db) {
    const database = getDB(db);

    const grossSales = getGrossSales(database);
    const salesReturns = getSalesReturns(database);
    const netSales = getNetSales(database);
    const costOfGoodsSold = getCostOfGoodsSold(database);
    const grossProfit = getGrossProfit(database);
    const expenses = getExpenses(database);
    const netProfit = getNetProfit(database);

    return {
      grossSales,
      salesReturns,
      netSales,
      costOfGoodsSold,
      grossProfit,
      expenses,
      netProfit,

      grossPurchases: getGrossPurchases(database),
      purchaseReturns: getPurchaseReturns(database),

      inventoryValue: getInventoryValue(database),
      inventoryQuantity: getInventoryQuantity(database),

      customerDebts: getCustomerDebts(database),
      supplierDebts: getSupplierDebts(database),

      openingCapital: getOpeningCapital(database),
      personalWithdrawals: getPersonalWithdrawals(database)
    };
  }

  // إتاحة المحرك لباقي ملفات البرنامج
  window.Sahaba.accounting = {
    calculateItemsTotal,

    getGrossSales,
    getSalesReturns,
    getNetSales,

    getGrossPurchases,
    getPurchaseReturns,

    getCostOfGoodsSold,
    getExpenses,
    getGrossProfit,
    getNetProfit,

    getCollections,
    getDirectSalePayments,
    getPurchasePayments,
    getSupplierPayments,

    getCustomerDebts,
    getSupplierDebts,

    getInventoryValue,
    getInventoryQuantity,

    getOpeningCapital,
    getPersonalWithdrawals,

    getFinancialSummary
  };

})();
