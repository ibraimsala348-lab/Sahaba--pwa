
"use strict";

/* =========================================
   SAHABA V2.1
   Database & Accounting Engine
   ========================================= */

const DB_KEY = "SAHABA_V2_DATABASE";
const DB_VERSION = 2;

const $ = id => document.getElementById(id);

function createDatabase() {
  return {
    version: DB_VERSION,
    createdAt: new Date().toISOString(),
    products: [],
    sales: [],
    purchases: [],
    expenses: [],
    cashTransactions: [],
    collections: [],
    supplierPayments: [],
    stockMovements: [],
    personalWithdrawals: []
  };
}

let db;
let dbReady = false;

/* =========================================
   DATABASE SAFETY
   ========================================= */

function loadDatabase() {
  try {
    const saved = localStorage.getItem(DB_KEY);

    if (!saved) {
      db = createDatabase();
      dbReady = true;
      return;
    }

    const data = JSON.parse(saved);

    if (!data || data.version !== DB_VERSION) {
      throw new Error("إصدار قاعدة البيانات غير متوافق");
    }

    const requiredArrays = [
      "products", "sales", "purchases", "expenses",
      "cashTransactions", "collections",
      "supplierPayments", "stockMovements"
    ];

    for (const key of requiredArrays) {
      if (data[key] !== undefined && !Array.isArray(data[key])) {
        throw new Error("بيانات غير سليمة داخل: " + key);
      }
    }

    db = {
      ...createDatabase(),
      ...data,
      personalWithdrawals: Array.isArray(data.personalWithdrawals)
        ? data.personalWithdrawals
        : []
    };

    dbReady = true;

  } catch (error) {
    console.error(error);
    db = createDatabase();
    dbReady = false;

    setTimeout(() => {
      alert(
        "تعذر قراءة قاعدة البيانات بأمان.\n" +
        "تم إيقاف الحفظ لحماية بياناتك القديمة.\n" +
        "لا تحذف بيانات المتصفح."
      );
    }, 100);
  }
}

function saveDatabase() {
  if (!dbReady) {
    throw new Error("الحفظ متوقف لحماية قاعدة البيانات");
  }

  localStorage.setItem(DB_KEY, JSON.stringify(db));
  return true;
}

function createId(prefix) {
  return prefix + "-" +
    Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 9);
}

function validNumber(value, name) {
  if (value === "" || value === null || value === undefined) {
    throw new Error("أدخل " + name);
  }

  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(name + " يجب أن يكون رقمًا غير سالب");
  }

  return number;
}

function roundMoney(value) {
  return Math.round((Number(value) + Number.EPSILON) * 100) / 100;
}

function money(value) {
  return roundMoney(value).toLocaleString("ar-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " ج.م";
}

function today() {
  const d = new Date();

  return [
    d.getFullYear(),
    String(d.getMonth() + 1).padStart(2, "0"),
    String(d.getDate()).padStart(2, "0")
  ].join("-");
}

function dateLabel(value) {
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return "—";

  return d.toLocaleDateString("ar-EG");
}

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

function findProduct(id) {
  return db.products.find(p => p.id === id);
}

function findSale(id) {
  return db.sales.find(s => s.id === id);
}

function findPurchase(id) {
  return db.purchases.find(p => p.id === id);
}

/* =========================================
   SAFE TRANSACTIONS
   ========================================= */

function commitChange(changeFunction) {
  if (!dbReady) {
    alert("قاعدة البيانات غير جاهزة للحفظ.");
    return false;
  }

  const snapshot = JSON.stringify(db);

  try {
    changeFunction();
    saveDatabase();
    refreshApp();
    return true;

  } catch (error) {
    db = JSON.parse(snapshot);
    console.error(error);
    alert(error.message || "حدث خطأ أثناء العملية");
    return false;
  }
}

/* =========================================
   CASH LEDGER
   ========================================= */

function getCashBalance() {
  return roundMoney(db.cashTransactions.reduce((sum, item) => {
    return sum + (
      item.type === "in"
        ? Number(item.amount)
        : -Number(item.amount)
    );
  }, 0));
}

function addCashTransaction(type, amount, note, referenceId = null) {
  amount = roundMoney(amount);

  if (amount <= 0) {
    throw new Error("المبلغ يجب أن يكون أكبر من صفر");
  }

  db.cashTransactions.push({
    id: createId("CASH"),
    type,
    amount,
    note: String(note || ""),
    referenceId,
    date: new Date().toISOString()
  });
}

function checkCash(amount) {
  if (amount > getCashBalance()) {
    throw new Error(
      "رصيد الخزينة غير كافٍ.\n" +
      "الرصيد الحالي: " + money(getCashBalance())
    );
  }
}

function addCapital(amount, note) {
  return commitChange(() => {
    amount = validNumber(amount, "مبلغ رأس المال");

    if (amount <= 0) throw new Error("أدخل مبلغًا أكبر من صفر");

    addCashTransaction("in", amount, note || "توريد رأس مال");
  });
}

function addPersonalWithdrawal(amount, note) {
  return commitChange(() => {
    amount = validNumber(amount, "مبلغ السحب الشخصي");

    if (amount <= 0) throw new Error("أدخل مبلغًا أكبر من صفر");

    checkCash(amount);

    const item = {
      id: createId("WD"),
      amount: roundMoney(amount),
      note: String(note || "سحب شخصي"),
      date: new Date().toISOString()
    };

    db.personalWithdrawals.push(item);

    addCashTransaction(
      "out",
      amount,
      "سحب شخصي",
      item.id
    );
  });
}

/* =========================================
   PRODUCTS
   ========================================= */

function addProduct(data) {
  return commitChange(() => {
    const name = String(data.name || "").trim();
    const code = String(data.code || "").trim();

    const cost = validNumber(data.cost, "تكلفة الوحدة");
    const price = validNumber(data.price, "سعر البيع");
    const quantity = validNumber(data.quantity, "الكمية");
    const minimum = validNumber(data.minimum || 0, "حد التنبيه");

    if (!name) throw new Error("اكتب اسم الصنف");

    if (db.products.some(p => code && p.code === code)) {
      throw new Error("كود الصنف مستخدم بالفعل");
    }

    const product = {
      id: createId("PRD"),
      name,
      code,
      cost: roundMoney(cost),
      price: roundMoney(price),
      quantity,
      minimum,
      createdAt: new Date().toISOString()
    };

    db.products.push(product);

    if (quantity > 0) {
      db.stockMovements.push({
        id: createId("STK"),
        productId: product.id,
        type: "opening",
        quantity,
        unitCost: cost,
        date: new Date().toISOString(),
        note: "مخزون افتتاحي"
      });
    }
  });
}

function updateProduct(id, data) {
  return commitChange(() => {
    const product = findProduct(id);

    if (!product) throw new Error("الصنف غير موجود");

    const name = String(data.name || "").trim();
    const code = String(data.code || "").trim();
    const price = validNumber(data.price, "سعر البيع");
    const minimum = validNumber(data.minimum || 0, "حد التنبيه");

    if (!name) throw new Error("اسم الصنف مطلوب");

    if (db.products.some(p => p.id !== id && code && p.code === code)) {
      throw new Error("كود الصنف مستخدم بالفعل");
    }

    product.name = name;
    product.code = code;
    product.price = roundMoney(price);
    product.minimum = minimum;
  });
}

/* =========================================
   PURCHASES
   ========================================= */

function addPurchase(data) {
  return commitChange(() => {
    const product = findProduct(data.productId);

    if (!product) throw new Error("اختر صنفًا صحيحًا");

    const quantity = validNumber(data.quantity, "الكمية");
    const cost = validNumber(data.cost, "تكلفة الوحدة");
    const paid = roundMoney(validNumber(data.paid, "المبلغ المدفوع"));
    const supplier = String(data.supplier || "").trim();

    if (quantity <= 0 || cost <= 0) {
      throw new Error("الكمية والتكلفة يجب أن تكونا أكبر من صفر");
    }

    const total = roundMoney(quantity * cost);

    if (paid > total) {
      throw new Error("المدفوع أكبر من قيمة الفاتورة");
    }

    if (paid > 0) checkCash(paid);

    if (paid < total && !supplier) {
      throw new Error("اكتب اسم المورد عند وجود مبلغ متبقٍ");
    }

    const oldQuantity = product.quantity;
    const oldValue = oldQuantity * product.cost;
    const newValue = quantity * cost;
    const newQuantity = oldQuantity + quantity;

    const averageCost = roundMoney(
      (oldValue + newValue) / newQuantity
    );

    const purchase = {
      id: createId("PUR"),
      productId: product.id,
      productName: product.name,
      quantity,
      unitCost: roundMoney(cost),
      total,
      paid,
      remaining: roundMoney(total - paid),
      supplier,
      date: new Date().toISOString()
    };

    product.quantity = newQuantity;
    product.cost = averageCost;

    db.purchases.push(purchase);

    db.stockMovements.push({
      id: createId("STK"),
      productId: product.id,
      type: "purchase",
      quantity,
      unitCost: cost,
      date: purchase.date,
      referenceId: purchase.id
    });

    if (paid > 0) {
      addCashTransaction(
        "out",
        paid,
        "شراء بضاعة: " + product.name,
        purchase.id
      );
    }
  });
}

/* =========================================
   SALES
   ========================================= */

function addSale(data) {
  return commitChange(() => {
    const product = findProduct(data.productId);

    if (!product) throw new Error("اختر صنفًا صحيحًا");

    const quantity = validNumber(data.quantity, "الكمية");
    const price = validNumber(data.price, "سعر البيع");
    const paid = roundMoney(validNumber(data.paid, "المبلغ المحصل"));
    const customer = String(data.customer || "").trim();

    if (quantity <= 0 || price <= 0) {
      throw new Error("الكمية والسعر يجب أن يكونا أكبر من صفر");
    }

    if (quantity > product.quantity) {
      throw new Error("الكمية المطلوبة أكبر من المخزون");
    }

    const total = roundMoney(quantity * price);

    if (paid > total) {
      throw new Error("المبلغ المحصل أكبر من قيمة الفاتورة");
    }

    if (paid < total && !customer) {
      throw new Error("اكتب اسم العميل عند وجود مبلغ آجل");
    }

    const costAtSale = product.cost;
    const costTotal = roundMoney(quantity * costAtSale);

    const sale = {
      id: createId("SAL"),
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: roundMoney(price),
      unitCost: costAtSale,
      total,
      costTotal,
      paid,
      remaining: roundMoney(total - paid),
      customer,
      date: new Date().toISOString()
    };

    product.quantity = roundNumber(product.quantity - quantity, 3);

    db.sales.push(sale);

    db.stockMovements.push({
      id: createId("STK"),
      productId: product.id,
      type: "sale",
      quantity: -quantity,
      unitCost: costAtSale,
      date: sale.date,
      referenceId: sale.id
    });

    if (paid > 0) {
      addCashTransaction(
        "in",
        paid,
        "تحصيل مبيعات: " + product.name,
        sale.id
      );
    }
  });
}

function roundNumber(value, decimals = 3) {
  const factor = Math.pow(10, decimals);
  return Math.round((value + Number.EPSILON) * factor) / factor;
}

/* =========================================
   CUSTOMER COLLECTIONS
   ========================================= */

function addCollection(data) {
  return commitChange(() => {
    const sale = findSale(data.saleId);
    const amount = roundMoney(validNumber(data.amount, "مبلغ التحصيل"));

    if (!sale) throw new Error("فاتورة البيع غير موجودة");
    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");
    if (amount > sale.remaining) throw new Error("المبلغ أكبر من الدين المتبقي");

    sale.paid = roundMoney(sale.paid + amount);
    sale.remaining = roundMoney(sale.remaining - amount);

    db.collections.push({
      id: createId("COL"),
      saleId: sale.id,
      amount,
      date: new Date().toISOString()
    });

    addCashTransaction("in", amount, "تحصيل من عميل", sale.id);
  });
}

/* =========================================
   SUPPLIER PAYMENTS
   ========================================= */

function addSupplierPayment(data) {
  return commitChange(() => {
    const purchase = findPurchase(data.purchaseId);
    const amount = roundMoney(validNumber(data.amount, "مبلغ السداد"));

    if (!purchase) throw new Error("فاتورة الشراء غير موجودة");
    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");
    if (amount > purchase.remaining) throw new Error("المبلغ أكبر من دين المورد");

    checkCash(amount);

    purchase.paid = roundMoney(purchase.paid + amount);
    purchase.remaining = roundMoney(purchase.remaining - amount);

    db.supplierPayments.push({
      id: createId("PAY"),
      purchaseId: purchase.id,
      amount,
      date: new Date().toISOString()
    });

    addCashTransaction("out", amount, "سداد مورد", purchase.id);
  });
}

/* =========================================
   EXPENSES
   ========================================= */

function addExpense(data) {
  return commitChange(() => {
    const amount = roundMoney(validNumber(data.amount, "مبلغ المصروف"));

    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");

    checkCash(amount);

    const expense = {
      id: createId("EXP"),
      category: String(data.category || "عام").trim(),
      note: String(data.note || "").trim(),
      amount,
      date: new Date().toISOString()
    };

    db.expenses.push(expense);

    addCashTransaction(
      "out",
      amount,
      "مصروف: " + expense.category,
      expense.id
    );
  });
}

/* =========================================
   ACCOUNTING
   ========================================= */

function getTotalSales() {
  return roundMoney(db.sales.reduce((sum, s) => sum + s.total, 0));
}

function getCostOfGoodsSold() {
  return roundMoney(db.sales.reduce((sum, s) => sum + s.costTotal, 0));
}

function getTotalExpenses() {
  return roundMoney(db.expenses.reduce((sum, e) => sum + e.amount, 0));
}

function getGrossProfit() {
  return roundMoney(getTotalSales() - getCostOfGoodsSold());
}

function getNetProfit() {
  return roundMoney(getGrossProfit() - getTotalExpenses());
}

function getStockValue() {
  return roundMoney(db.products.reduce((sum, p) => {
    return sum + p.quantity * p.cost;
  }, 0));
}

function getCustomerDebts() {
  return roundMoney(db.sales.reduce((sum, s) => sum + s.remaining, 0));
}

function getSupplierDebts() {
  return roundMoney(db.purchases.reduce((sum, p) => sum + p.remaining, 0));
}

function getLowStockCount() {
  return db.products.filter(p => p.quantity <= p.minimum).length;
}

function getTotalCapital() {
  return roundMoney(
    db.cashTransactions
      .filter(t => t.type === "in" && !t.referenceId)
      .reduce((sum, t) => sum + t.amount, 0)
  );
}

function getTotalWithdrawals() {
  return roundMoney(
    db.personalWithdrawals.reduce((sum, w) => sum + w.amount, 0)
  );
}

/* =========================================
   DASHBOARD
   ========================================= */

function setText(id, value) {
  const element = $(id);
  if (element) element.textContent = value;
}

function updateDashboard() {
  setText("cashBalance", money(getCashBalance()));
  setText("stockValue", money(getStockValue()));
  setText("totalSales", money(getTotalSales()));
  setText("netProfit", money(getNetProfit()));
  setText("productCount", db.products.length);
  setText("lowStockCount", getLowStockCount());
  setText("todayDate", dateLabel(today()));

  const operations = [
    ...db.sales.map(x => ({
      label: "بيع " + x.productName,
      date: x.date,
      amount: x.total
    })),
    ...db.purchases.map(x => ({
      label: "شراء " + x.productName,
      date: x.date,
      amount: x.total
    })),
    ...db.expenses.map(x => ({
      label: "مصروف " + x.category,
      date: x.date,
      amount: x.amount
    })),
    ...db.personalWithdrawals.map(x => ({
      label: "سحب شخصي",
      date: x.date,
      amount: x.amount
    }))
  ];

  operations.sort((a, b) => new Date(b.date) - new Date(a.date));

  const container = $("recentOperations");

  if (container) {
    container.innerHTML = operations.length
      ? operations.slice(0, 5).map(x => `
          <p>
            ${escapeHTML(x.label)}
            <strong>${money(x.amount)}</strong>
          </p>
        `).join("")
      : '<div class="empty-state">لا توجد عمليات مسجلة</div>';
  }
}

/* =========================================
   FORM HELPERS
   ========================================= */

function formData(form) {
  return Object.fromEntries(new FormData(form).entries());
}

function bindForm(id, callback, afterSuccess) {
  const form = $(id);
  if (!form) return;

  form.addEventListener("submit", event => {
    event.preventDefault();

    if (callback(formData(form)) && afterSuccess) {
      afterSuccess();
    }
  });
}

function productOptions() {
  return db.products.map(p => `
    <option value="${p.id}">
      ${escapeHTML(p.name)} - المتاح: ${p.quantity}
    </option>
  `).join("");
}

function tableRows(items, columns, emptyMessage) {
  if (!items.length) {
    return `<tr><td colspan="${columns.length}">${emptyMessage}</td></tr>`;
  }

  return items.map(item => `
    <tr>
      ${columns.map(column => `<td>${column(item)}</td>`).join("")}
    </tr>
  `).join("");
}

/* =========================================
   PRODUCTS DISPLAY
   ========================================= */

function renderProducts() {
  const container = $("productsContent");
  if (!container) return;

  container.innerHTML = `
    <form id="productForm" class="data-form">
      <h3>إضافة صنف جديد</h3>
      <input name="name" placeholder="اسم الصنف" required>
      <input name="code" placeholder="كود الصنف">
      <input name="cost" type="number" min="0" step="0.01" placeholder="تكلفة الوحدة" required>
      <input name="price" type="number" min="0" step="0.01" placeholder="سعر البيع" required>
      <input name="quantity" type="number" min="0" step="0.001" placeholder="الكمية الافتتاحية" required>
      <input name="minimum" type="number" min="0" step="0.001" placeholder="حد التنبيه">
      <button class="btn btn-primary" type="submit">حفظ الصنف</button>
    </form>

    <h3>قائمة الأصناف</h3>
    <div class="table-wrap">
      <table>
        <thead><tr>
          <th>الصنف</th><th>الكود</th><th>التكلفة</th>
          <th>سعر البيع</th><th>الكمية</th><th>قيمة المخزون</th>
        </tr></thead>
        <tbody>
          ${tableRows(db.products, [
            p => escapeHTML(p.name),
            p => escapeHTML(p.code),
            p => money(p.cost),
            p => money(p.price),
            p => p.quantity,
            p => money(p.quantity * p.cost)
          ], "لا توجد أصناف")}
        </tbody>
      </table>
    </div>
  `;

  bindForm("productForm", addProduct, renderProducts);
}

/* =========================================
   SALES DISPLAY
   ========================================= */

function renderSales() {
  const container = $("salesContent");
  if (!container) return;

  container.innerHTML = `
    <form id="saleForm" class="data-form">
      <h3>تسجيل عملية بيع</h3>
      <select name="productId" required>
        <option value="">اختر الصنف</option>
        ${productOptions()}
      </select>
      <input name="quantity" type="number" min="0.001" step="0.001" placeholder="الكمية" required>
      <input name="price" type="number" min="0.01" step="0.01" placeholder="سعر بيع الوحدة" required>
      <input name="paid" type="number" min="0" step="0.01" placeholder="المبلغ المحصل الآن" required>
      <input name="customer" placeholder="اسم العميل">
      <bu