
"use strict";

/* =========================================
   SAHABA V2
   Core Database & Accounting Engine
   ========================================= */

const DB_KEY = "SAHABA_V2_DATABASE";

const createDatabase = () => ({
  version: 2,
  createdAt: new Date().toISOString(),

  products: [],
  sales: [],
  purchases: [],
  expenses: [],
  cashTransactions: [],
  collections: [],
  supplierPayments: [],
  stockMovements: []
});

let db = loadDatabase();

/* =========================================
   DATABASE
   ========================================= */

function loadDatabase() {
  try {
    const saved = localStorage.getItem(DB_KEY);

    if (!saved) {
      return createDatabase();
    }

    const data = JSON.parse(saved);

    if (!data || data.version !== 2) {
      throw new Error("إصدار قاعدة البيانات غير صحيح");
    }

    return {
      ...createDatabase(),
      ...data
    };

  } catch (error) {
    console.error("Database loading error:", error);
    alert("تعذر قراءة قاعدة البيانات. لم يتم حذف البيانات القديمة.");
    return createDatabase();
  }
}

function saveDatabase() {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
    return true;
  } catch (error) {
    console.error("Database saving error:", error);
    alert("فشل حفظ البيانات. تأكد من مساحة التخزين.");
    return false;
  }
}

function createId(prefix) {
  return prefix + "-" +
    Date.now().toString(36) + "-" +
    Math.random().toString(36).slice(2, 8);
}

function validNumber(value, fieldName) {
  const number = Number(value);

  if (!Number.isFinite(number) || number < 0) {
    throw new Error(fieldName + " يجب أن يكون رقمًا صحيحًا غير سالب");
  }

  return number;
}

function money(value) {
  return Number(value || 0).toLocaleString("ar-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  }) + " ج.م";
}

function today() {
  const date = new Date();

  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");

  return `${year}-${month}-${day}`;
}

function dateLabel(value) {
  return new Date(value).toLocaleDateString("ar-EG");
}

/* =========================================
   DATABASE TRANSACTIONS
   ========================================= */

function commitChange(changeFunction) {
  const oldData = JSON.stringify(db);

  try {
    changeFunction();

    if (!saveDatabase()) {
      db = JSON.parse(oldData);
      return false;
    }

    refreshApp();
    return true;

  } catch (error) {
    db = JSON.parse(oldData);
    alert(error.message || "حدث خطأ أثناء تنفيذ العملية");
    return false;
  }
}

/* =========================================
   PRODUCTS
   ========================================= */

function findProduct(id) {
  return db.products.find(product => product.id === id);
}

function addProduct(data) {
  return commitChange(() => {
    const name = String(data.name || "").trim();
    const code = String(data.code || "").trim();

    const cost = validNumber(data.cost, "سعر التكلفة");
    const price = validNumber(data.price, "سعر البيع");
    const quantity = validNumber(data.quantity, "الكمية");
    const minimum = validNumber(data.minimum || 0, "حد التنبيه");

    if (!name) throw new Error("اكتب اسم الصنف");
    if (price < cost) {
      throw new Error("سعر البيع أقل من التكلفة. راجع السعر قبل الحفظ");
    }

    if (db.products.some(p => code && p.code === code)) {
      throw new Error("كود الصنف مستخدم بالفعل");
    }

    const product = {
      id: createId("PRD"),
      name,
      code,
      cost,
      price,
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
        date: today(),
        note: "رصيد مخزون افتتاحي"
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
    product.price = price;
    product.minimum = minimum;
  });
}

/* =========================================
   CASH LEDGER
   ========================================= */

function addCashTransaction(type, amount, note, referenceId = null) {
  db.cashTransactions.push({
    id: createId("CASH"),
    type,
    amount,
    note: note || "",
    referenceId,
    date: new Date().toISOString()
  });
}

function getCashBalance() {
  return db.cashTransactions.reduce((balance, item) => {
    if (item.type === "in") return balance + item.amount;
    if (item.type === "out") return balance - item.amount;
    return balance;
  }, 0);
}

function addCapital(amount, note) {
  return commitChange(() => {
    amount = validNumber(amount, "مبلغ رأس المال");

    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");

    addCashTransaction("in", amount, note || "توريد رأس مال");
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
    const paid = validNumber(data.paid || 0, "المبلغ المدفوع");

    if (quantity <= 0 || cost <= 0) {
      throw new Error("الكمية والتكلفة يجب أن تكونا أكبر من صفر");
    }

    const total = quantity * cost;

    if (paid > total) {
      throw new Error("المبلغ المدفوع أكبر من قيمة الفاتورة");
    }

    const oldValue = product.quantity * product.cost;
    const newValue = quantity * cost;
    const newQuantity = product.quantity + quantity;

    const newAverageCost = newQuantity > 0
      ? (oldValue + newValue) / newQuantity
      : 0;

    const purchase = {
      id: createId("PUR"),
      productId: product.id,
      productName: product.name,
      quantity,
      unitCost: cost,
      total,
      paid,
      remaining: total - paid,
      supplier: String(data.supplier || "").trim(),
      date: new Date().toISOString()
    };

    product.quantity = newQuantity;
    product.cost = newAverageCost;

    db.purchases.push(purchase);

    db.stockMovements.push({
      id: createId("STK"),
      productId: product.id,
      type: "purchase",
      quantity,
      unitCost: cost,
      date: today(),
      referenceId: purchase.id
    });

    if (paid > 0) {
      addCashTransaction(
        "out",
        paid,
        "سداد مشتريات: " + product.name,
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
    const paid = validNumber(data.paid || 0, "المبلغ المحصل");

    if (quantity <= 0 || price <= 0) {
      throw new Error("الكمية والسعر يجب أن يكونا أكبر من صفر");
    }

    if (quantity > product.quantity) {
      throw new Error("الكمية المطلوبة أكبر من المخزون المتاح");
    }

    const total = quantity * price;

    if (paid > total) {
      throw new Error("المبلغ المحصل أكبر من قيمة البيع");
    }

    const costAtSale = product.cost;
    const costTotal = quantity * costAtSale;

    const sale = {
      id: createId("SAL"),
      productId: product.id,
      productName: product.name,
      quantity,
      unitPrice: price,
      unitCost: costAtSale,
      total,
      costTotal,
      paid,
      remaining: total - paid,
      customer: String(data.customer || "").trim(),
      date: new Date().toISOString()
    };

    product.quantity -= quantity;

    db.sales.push(sale);

    db.stockMovements.push({
      id: createId("STK"),
      productId: product.id,
      type: "sale",
      quantity: -quantity,
      unitCost: costAtSale,
      date: today(),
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

/* =========================================
   CUSTOMER COLLECTIONS
   ========================================= */

function addCollection(data) {
  return commitChange(() => {
    const amount = validNumber(data.amount, "مبلغ التحصيل");
    const sale = db.sales.find(s => s.id === data.saleId);

    if (!sale) throw new Error("فاتورة البيع غير موجودة");
    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");
    if (amount > sale.remaining) {
      throw new Error("المبلغ أكبر من دين العميل المتبقي");
    }

    sale.paid += amount;
    sale.remaining -= amount;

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
    const amount = validNumber(data.amount, "مبلغ السداد");
    const purchase = db.purchases.find(p => p.id === data.purchaseId);

    if (!purchase) throw new Error("فاتورة الشراء غير موجودة");
    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");
    if (amount > purchase.remaining) {
      throw new Error("المبلغ أكبر من المستحق للمورد");
    }

    purchase.paid += amount;
    purchase.remaining -= amount;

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
    const amount = validNumber(data.amount, "مبلغ المصروف");

    if (amount <= 0) throw new Error("المبلغ يجب أن يكون أكبر من صفر");

    if (amount > getCashBalance()) {
      throw new Error("رصيد الخزينة غير كافٍ");
    }

    const expense = {
      id: createId("EXP"),
      category: String(data.category || "عام"),
      note: String(data.note || "").trim(),
      amount,
      date: new Date().toISOString()
    };

    db.expenses.push(expense);

    addCashTransaction("out", amount, "مصروف: " + expense.category, expense.id);
  });
}

/* =========================================
   ACCOUNTING CALCULATIONS
   ========================================= */

function getTotalSales() {
  return db.sales.reduce((sum, sale) => sum + sale.total, 0);
}

function getCostOfGoodsSold() {
  return db.sales.reduce((sum, sale) => sum + sale.costTotal, 0);
}

function getTotalExpenses() {
  return db.expenses.reduce((sum, expense) => sum + expense.amount, 0);
}

function getGrossProfit() {
  return getTotalSales() - getCostOfGoodsSold();
}

function getNetProfit() {
  return getGrossProfit() - getTotalExpenses();
}

function getStockValue() {
  return db.products.reduce((sum, product) => {
    return sum + product.quantity * product.cost;
  }, 0);
}

function getCustomerDebts() {
  return db.sales.reduce((sum, sale) => sum + sale.remaining, 0);
}

function getSupplierDebts() {
  return db.purchases.reduce((sum, purchase) => {
    return sum + purchase.remaining;
  }, 0);
}

function getLowStockCount() {
  return db.products.filter(product => {
    return product.quantity <= product.minimum;
  }).length;
}

/* =========================================
   DASHBOARD
   ========================================= */

function updateDashboard() {
  setText("cashBalance", money(getCashBalance()));
  setText("stockValue", money(getStockValue()));
  setText("totalSales", money(getTotalSales()));
  setText("netProfit", money(getNetProfit()));
  setText("productCount", db.products.length);
  setText("lowStockCount", getLowStockCount());
  setText("todayDate", dateLabel(today()));

  const operations = [
    ...db.sales.map(item => ({
      label: "بيع " + item.productName,
      date: item.date,
      amount: item.total
    })),

    ...db.purchases.map(item => ({
      label: "شراء " + item.productName,
      date: item.date,
      amount: item.total
    })),

    ...db.expenses.map(item => ({
      label: "مصروف " + item.category,
      date: item.date,
      amount: item.amount
    }))
  ];

  operations.sort((a, b) => new Date(b.date) - new Date(a.date));

  const recent = document.getElementById("recentOperations");

  if (recent) {
    recent.innerHTML = operations.length
      ? operations.slice(0, 5).map(item => `
          <p>
            ${escapeHTML(item.label)}
            <strong>${money(item.amount)}</strong>
          </p>
        `).join("")
      : '<div class="empty-state">لا توجد عمليات مسجلة</div>';
  }
}

function setText(id, value) {
  const element = document.getElementById(id);
  if (element) element.textContent = value;
}

/* =========================================
   SECURITY HELPERS
   ========================================= */

function escapeHTML(value) {
  return String(value ?? "").replace(/[&<>"']/g, char => ({
    "&": "&amp;",
    "<": "&lt;",
    ">": "&gt;",
    '"': "&quot;",
    "'": "&#039;"
  })[char]);
}

/* =========================================
   NAVIGATION
   ========================================= */

function setupNavigation() {
  document.querySelectorAll(".nav-btn").forEach(button => {
    button.addEventListener("click", () => {
      const pageId = button.dataset.page;

      document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.classList.remove("active");
      });

      document.querySelectorAll(".page").forEach(page => {
        page.classList.remove("active");
      });

      button.classList.add("active");

      const page = document.getElementById(pageId);
      if (page) page.classList.add("active");

      setText("pageTitle", button.textContent.trim());
    });
  });
}

/* =========================================
   PRODUCT DISPLAY
   ========================================= */

function renderProducts() {
  const container = document.getElementById("productsContent");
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
        <thead>
          <tr>
            <th>الصنف</th>
            <th>التكلفة المتوسطة</th>
            <th>سعر البيع</th>
            <th>الكمية</th>
            <th>قيمة المخزون</th>
          </tr>
        </thead>
        <tbody>
          ${db.products.map(product => `
            <tr>
              <td>${escapeHTML(product.name)}</td>
              <td>${money(product.cost)}</td>
              <td>${money(product.price)}</td>
              <td>${product.quantity}</td>
              <td>${money(product.quantity * product.cost)}</td>
            </tr>
          `).join("") || `
            <tr><td colspan="5">لا توجد أصناف حتى الآن</td></tr>
          `}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById("productForm").addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());

    if (addProduct(data)) renderProducts();
  });
}

/* =========================================
   SALES DISPLAY
   ========================================= */

function renderSales() {
  const container = document.getElementById("salesContent");
  if (!container) return;

  container.innerHTML = `
    <form id="saleForm" class="data-form">
      <h3>تسجيل عملية بيع</h3>
      <select name="productId" required>
        <option value="">اختر الصنف</option>
        ${db.products.map(p => `
          <option value="${p.id}">${escapeHTML(p.name)} - المتاح: ${p.quantity}</option>
        `).join("")}
      </select>
      <input name="quantity" type="number" min="0.001" step="0.001" placeholder="الكمية" required>
      <input name="price" type="number" min="0.01" step="0.01" placeholder="سعر بيع الوحدة" required>
      <input name="paid" type="number" min="0" step="0.01" placeholder="المبلغ المحصل الآن" required>
      <input name="customer" placeholder="اسم العميل">
      <button class="btn btn-primary" type="submit">تسجيل البيع</button>
    </form>

    <h3>سجل المبيعات</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>الصنف</th><th>الكمية</th><th>الإجمالي</th>
            <th>المحصل</th><th>المتبقي</th><th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${db.sales.map(s => `
            <tr>
              <td>${escapeHTML(s.productName)}</td>
              <td>${s.quantity}</td>
              <td>${money(s.total)}</td>
              <td>${money(s.paid)}</td>
              <td>${money(s.remaining)}</td>
              <td>${dateLabel(s.date)}</td>
            </tr>
          `).join("") || '<tr><td colspan="6">لا توجد مبيعات</td></tr>'}
        </tbody>
      </table>
    </div>
  `;

  document.getElementById("saleForm").addEventListener("submit", event => {
    event.preventDefault();
    const data = Object.fromEntries(new FormData(event.target).entries());

    if (addSale(data)) renderSales();
  });
}

/* =========================================
   PURCHASE DISPLAY
   ========================================= */

function renderPurchases() {
  const container = document.getElementById("purchasesContent");
  if (!container) return;

  container.innerHTML = `
    <form id="purchaseForm" class="data-form">
      <h3>تسجيل عملية شراء</h3>
      <select name="productId" required>
        <option value="">اختر الصنف</option>
        ${db.products.map(p => `
          <option value="${p.id}">${escapeHTML(p.name)}</option>
        `).join("")}
      </select>
      <input name="quantity" type="number" min="0.001" step="0.001" placeholder="الكمية" required>
      <input name="cost" type="number" min="0.01" step="0.01" placeholder="تكلفة الوحدة" required>
      <input name="paid" type="number" min="0" step="0.01" placeholder="المبلغ المدفوع الآن" required>
      <input name="supplier" placeholder="اسم المورد">
      <button class="btn btn-primary" type="submit">تسجيل الشراء</button>
    </form>

    <h3>سجل المشتريات</h3>
    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>الصنف</th><th>الكمية</th><th>الإجمالي</th>
            <th>المدفوع</th><th>المتبقي</th><th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${db.purchases.map(p => `
  