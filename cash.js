
"use strict";

/* =========================================
   SAHABA V3
   Cash Management Engine
   ========================================= */

window.Sahaba = window.Sahaba || {};

(function () {

  const H = window.Sahaba.helpers;

  if (!H) {
    throw new Error("helpers.js غير محمل");
  }

  function getDB() {
    return window.Sahaba.database.load();
  }

  function save(db) {
    window.Sahaba.database.save(db);
  }

  function round(value) {
    return H.roundMoney(value);
  }

  function amount(value) {
    return H.positiveNumber(value, "المبلغ");
  }

  // حساب رصيد الخزنة من سجل الحركات
  function getBalance(db) {
    const database = db || getDB();

    const openingCash = H.validNumber(
      database.openingBalances.cash || 0
    );

    const transactions = database.cashTransactions;

    const balance = transactions.reduce(function (total, item) {
      const value = H.validNumber(item.amount || 0);

      if (item.direction === "in") {
        return total + value;
      }

      if (item.direction === "out") {
        return total - value;
      }

      return total;
    }, openingCash);

    return round(balance);
  }

  // إضافة حركة نقدية
  function addMovement(data, db) {
    const database = db || getDB();

    const value = amount(data.amount);

    if (data.direction !== "in" && data.direction !== "out") {
      throw new Error("نوع الحركة النقدية غير صحيح");
    }

    const description = H.validText(
      data.description,
      "وصف الحركة"
    );

    const movement = {
      id: H.createId("CASH"),
      type: H.validText(data.type, "نوع العملية"),
      direction: data.direction,
      amount: value,
      description,
      referenceId: data.referenceId || null,
      referenceType: data.referenceType || null,
      date: data.date || H.currentDateTime(),
      createdAt: H.currentDateTime()
    };

    if (
      movement.direction === "out" &&
      getBalance(database) < value
    ) {
      throw new Error("رصيد الخزنة غير كافٍ");
    }

    database.cashTransactions.push(movement);

    if (!db) {
      save(database);
    }

    return movement;
  }

  // إضافة رأس مال جديد
  function addCapital(value, description) {
    const db = getDB();

    const movement = addMovement({
      type: "capital_injection",
      direction: "in",
      amount: value,
      description: description || "إضافة رأس مال جديد"
    }, db);

    save(db);

    return movement;
  }

  // سحب شخصي من المشروع
  function addPersonalWithdrawal(value, description) {
    const db = getDB();

    const movement = addMovement({
      type: "personal_withdrawal",
      direction: "out",
      amount: value,
      description: description || "سحب شخصي"
    }, db);

    save(db);

    return movement;
  }

  // تسجيل مصروف نقدي
  function addExpense(value, description, category) {
    const db = getDB();

    const expenseAmount = amount(value);

    if (getBalance(db) < expenseAmount) {
      throw new Error("رصيد الخزنة غير كافٍ لدفع المصروف");
    }

    const expense = {
      id: H.createId("EXP"),
      amount: expenseAmount,
      description: H.validText(description, "وصف المصروف"),
      category: String(category || "عام"),
      date: H.currentDateTime(),
      createdAt: H.currentDateTime()
    };

    const movement = addMovement({
      type: "expense",
      direction: "out",
      amount: expenseAmount,
      description: expense.description,
      referenceId: expense.id,
      referenceType: "expense"
    }, db);

    expense.cashMovementId = movement.id;

    db.expenses.push(expense);

    save(db);

    return expense;
  }

  // تحصيل مبلغ من عميل
  function collectFromCustomer(data) {
    const db = getDB();

    const customer = H.findById(
      db.customers,
      data.customerId
    );

    if (!customer) {
      throw new Error("العميل غير موجود");
    }

    const value = amount(data.amount);

    const customerSales = db.sales.filter(function (sale) {
      return sale.customerId === customer.id;
    });

    const salesTotal = customerSales.reduce(function (sum, sale) {
      return sum + H.validNumber(sale.total || 0);
    }, 0);

    const salesPaid = customerSales.reduce(function (sum, sale) {
      return sum + H.validNumber(sale.paid || 0);
    }, 0);

    const previousCollections = db.collections
      .filter(function (item) {
        return item.customerId === customer.id;
      })
      .reduce(function (sum, item) {
        return sum + H.validNumber(item.amount || 0);
      }, 0);

    const availableDebt = round(
      salesTotal - salesPaid - previousCollections
    );

    if (value > availableDebt) {
      throw new Error("المبلغ أكبر من المديونية المتاحة");
    }

    const collection = {
      id: H.createId("COL"),
      customerId: customer.id,
      customerName: customer.name,
      amount: value,
      notes: String(data.notes || ""),
      date: H.currentDateTime(),
      createdAt: H.currentDateTime()
    };

    const movement = addMovement({
      type: "customer_collection",
      direction: "in",
      amount: value,
      description: "تحصيل من العميل: " + customer.name,
      referenceId: collection.id,
      referenceType: "collection"
    }, db);

    collection.cashMovementId = movement.id;

    db.collections.push(collection);

    save(db);

    return collection;
  }

  // دفع مبلغ لمورد
  function paySupplier(data) {
    const db = getDB();

    const supplier = H.findById(
      db.suppliers,
      data.supplierId
    );

    if (!supplier) {
      throw new Error("المورد غير موجود");
    }

    const value = amount(data.amount);

    const purchases = db.purchases.filter(function (purchase) {
      return purchase.supplierId === supplier.id;
    });

    const purchasesTotal = purchases.reduce(function (sum, item) {
      return sum + H.validNumber(item.total || 0);
    }, 0);

    const purchasesPaid = purchases.reduce(function (sum, item) {
      return sum + H.validNumber(item.paid || 0);
    }, 0);

    const previousPayments = db.cashTransactions
      .filter(function (item) {
        return item.type === "supplier_payment" &&
          item.referenceId === supplier.id;
      })
      .reduce(function (sum, item) {
        return sum + H.validNumber(item.amount || 0);
      }, 0);

    const availableDebt = round(
      purchasesTotal - purchasesPaid - previousPayments
    );

    if (value > availableDebt) {
      throw new Error("المبلغ أكبر من مديونية المورد");
    }

    if (getBalance(db) < value) {
      throw new Error("رصيد الخزنة غير كافٍ");
    }

    const movement = addMovement({
      type: "supplier_payment",
      direction: "out",
      amount: value,
      description: "دفع للمورد: " + supplier.name,
      referenceId: supplier.id,
      referenceType: "supplier"
    }, db);

    save(db);

    return movement;
  }

  // تسجيل إيراد نقدي آخر
  function addOtherIncome(value, description) {
    const db = getDB();

    const movement = addMovement({
      type: "other_income",
      direction: "in",
      amount: value,
      description: H.validText(description, "وصف الإيراد")
    }, db);

    save(db);

    return movement;
  }

  // سجل النقدية
  function getCashHistory(db) {
    const database = db || getDB();

    return H.sortNewest(
      database.cashTransactions,
      "date"
    );
  }

  // تقرير الخزنة
  function getCashReport(db) {
    const database = db || getDB();

    const transactions = database.cashTransactions;

    const totalIn = round(
      transactions.reduce(function (sum, item) {
        return item.direction === "in"
          ? sum + H.validNumber(item.amount || 0)
          : sum;
      }, 0)
    );

    const totalOut = round(
      transactions.reduce(function (sum, item) {
        return item.direction === "out"
          ? sum + H.validNumber(item.amount || 0)
          : sum;
      }, 0)
    );

    return {
      openingCash: H.validNumber(
        database.openingBalances.cash || 0
      ),
      totalIn,
      totalOut,
      currentBalance: getBalance(database),
      transactionsCount: transactions.length
    };
  }

  window.Sahaba.cash = {
    getBalance,
    addMovement,
    addCapital,
    addPersonalWithdrawal,
    addExpense,
    collectFromCustomer,
    paySupplier,
    addOtherIncome,
    getCashHistory,
    getCashReport
  };

})();
