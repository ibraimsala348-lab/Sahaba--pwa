
/* ==========================================
   SAHABA 1.0
   BUSINESS MANAGEMENT SYSTEM
========================================== */

const STORAGE_KEY = "sahaba_database_v1";

const defaultData = {
  products: [],
  sales: [],
  purchases: [],
  cashTransactions: []
};

let db = loadDatabase();

/* ==========================================
   DATABASE
========================================== */

function loadDatabase() {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return structuredClone(defaultData);

    const parsed = JSON.parse(saved);

    return {
      products: Array.isArray(parsed.products) ? parsed.products : [],
      sales: Array.isArray(parsed.sales) ? parsed.sales : [],
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      cashTransactions: Array.isArray(parsed.cashTransactions)
        ? parsed.cashTransactions
        : []
    };
  } catch (error) {
    console.error("Database loading error:", error);
    return structuredClone(defaultData);
  }
}

function saveDatabase() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    return true;
  } catch (error) {
    alert("تعذر حفظ البيانات. تأكد من وجود مساحة كافية.");
    console.error(error);
    return false;
  }
}

function makeId() {
  return Date.now().toString(36) +
    Math.random().toString(36).slice(2, 8);
}

function today() {
  return new Date().toISOString();
}

function money(value) {
  return Number(value || 0).toLocaleString("ar-EG", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  });
}

function numberValue(value) {
  return Number(value || 0);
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

function showDate(value) {
  return new Date(value).toLocaleDateString("ar-EG");
}

/* ==========================================
   NAVIGATION
========================================== */

function openPage(pageId) {
  const page = document.getElementById(pageId);

  if (!page) return;

  document.querySelectorAll(".page").forEach(item => {
    item.classList.remove("active");
  });

  page.classList.add("active");

  document.querySelectorAll(".nav-btn").forEach(button => {
    button.classList.toggle(
      "active",
      button.dataset.page === pageId
    );
  });

  window.scrollTo({ top: 0, behavior: "smooth" });
}

document.querySelectorAll(".nav-btn").forEach(button => {
  button.addEventListener("click", () => {
    openPage(button.dataset.page);
  });
});

/* ==========================================
   FINANCIAL CALCULATIONS
========================================== */

function getCashBalance() {
  return db.cashTransactions.reduce((balance, item) => {
    if (item.type === "deposit" || item.type === "sale") {
      return balance + item.amount;
    }

    return balance - item.amount;
  }, 0);
}

function getStockValue() {
  return db.products.reduce((total, product) => {
    return total + product.quantity * product.cost;
  }, 0);
}

function getTotalSales() {
  return db.sales.reduce((total, sale) => {
    return total + sale.total;
  }, 0);
}

function getTotalProfit() {
  return db.sales.reduce((total, sale) => {
    return total + sale.profit;
  }, 0);
}

/* ==========================================
   DASHBOARD
========================================== */

function renderDashboard() {
  document.getElementById("cashBalance").textContent =
    money(getCashBalance());

  document.getElementById("stockValue").textContent =
    money(getStockValue());

  document.getElementById("totalSales").textContent =
    money(getTotalSales());

  document.getElementById("netProfit").textContent =
    money(getTotalProfit());

  document.getElementById("productCount").textContent =
    db.products.length;

  const lowStock = db.products.filter(product =>
    product.quantity <= product.minimum
  ).length;

  document.getElementById("lowStockCount").textContent =
    lowStock;

  document.getElementById("cashBalancePage").textContent =
    money(getCashBalance()) + " جنيه";

  renderRecentOperations();
}

function renderRecentOperations() {
  const container = document.getElementById("recentOperations");

  const operations = [
    ...db.sales.map(item => ({
      title: "عملية بيع - " + item.productName,
      amount: item.total,
      date: item.date,
      type: "sale"
    })),

    ...db.purchases.map(item => ({
      title: "شراء - " + item.productName,
      amount: item.total,
      date: item.date,
      type: "purchase"
    })),

    ...db.cashTransactions
      .filter(item => !["sale", "purchase"].includes(item.type))
      .map(item => ({
        title: item.note,
        amount: item.amount,
        date: item.date,
        type: item.type
      }))
  ];

  operations.sort((a, b) =>
    new Date(b.date) - new Date(a.date)
  );

  const recent = operations.slice(0, 6);

  if (!recent.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد عمليات حتى الآن.</div>';
    return;
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>العملية</th>
            <th>المبلغ</th>
            <th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${recent.map(item => `
            <tr>
              <td>${escapeHTML(item.title)}</td>
              <td>${money(item.amount)} ج</td>
              <td>${showDate(item.date)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ==========================================
   PRODUCTS
========================================== */

const productForm = document.getElementById("productForm");

productForm.addEventListener("submit", event => {
  event.preventDefault();

  const name = document.getElementById("productName").value.trim();
  const code = document.getElementById("productCode").value.trim();
  const cost = numberValue(document.getElementById("productCost").value);
  const price = numberValue(document.getElementById("productPrice").value);
  const quantity = numberValue(document.getElementById("productQuantity").value);
  const minimum = numberValue(document.getElementById("productMinimum").value);

  if (!name || cost < 0 || price < 0 || quantity < 0 || minimum < 0) {
    alert("راجع بيانات الصنف.");
    return;
  }

  const duplicate = db.products.some(product =>
    product.name.toLowerCase() === name.toLowerCase()
  );

  if (duplicate) {
    alert("هذا الصنف موجود بالفعل.");
    return;
  }

  db.products.push({
    id: makeId(),
    name,
    code,
    cost,
    price,
    quantity,
    minimum,
    createdAt: today()
  });

  if (!saveDatabase()) return;

  productForm.reset();
  document.getElementById("productQuantity").value = 0;
  document.getElementById("productMinimum").value = 2;

  refreshApp();
  alert("تم حفظ الصنف بنجاح.");
});

function renderProducts() {
  const container = document.getElementById("productsList");
  const search = document.getElementById("productSearch").value
    .trim().toLowerCase();

  const products = db.products.filter(product =>
    product.name.toLowerCase().includes(search) ||
    product.code.toLowerCase().includes(search)
  );

  if (!products.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد أصناف مسجلة.</div>';
    return;
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>الشراء</th>
            <th>البيع</th>
            <th>الحالة</th>
            <th>إجراء</th>
          </tr>
        </thead>
        <tbody>
          ${products.map(product => `
            <tr>
              <td>
                <strong>${escapeHTML(product.name)}</strong>
                <br>
                <small>${escapeHTML(product.code)}</small>
              </td>
              <td>${product.quantity}</td>
              <td>${money(product.cost)}</td>
              <td>${money(product.price)}</td>
              <td>
                ${product.quantity <= product.minimum
                  ? '<span style="color:#ffb454">مخزون منخفض</span>'
                  : '<span style="color:#28d89a">متوفر</span>'}
              </td>
              <td>
                <button class="delete-product"
                  data-id="${product.id}"
                  style="background:#49222c;color:#ff8791;padding:7px 10px;border-radius:7px">
                  حذف
                </button>
              </td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

document.getElementById("productSearch").addEventListener("input", renderProducts);

document.getElementById("productsList").addEventListener("click", event => {
  const button = event.target.closest(".delete-product");
  if (!button) return;

  const product = db.products.find(item => item.id === button.dataset.id);
  if (!product) return;

  const used = db.sales.some(item => item.productId === product.id) ||
    db.purchases.some(item => item.productId === product.id);

  if (used) {
    alert("لا يمكن حذف صنف مرتبط بعمليات سابقة.");
    return;
  }

  if (!confirm("هل تريد حذف الصنف؟")) return;

  db.products = db.products.filter(item => item.id !== product.id);

  if (saveDatabase()) refreshApp();
});

/* ==========================================
   PRODUCT SELECTS
========================================== */

function renderProductOptions() {
  const options = db.products.map(product => `
    <option value="${product.id}">
      ${escapeHTML(product.name)} - المتاح ${product.quantity}
    </option>
  `).join("");

  const emptyOption = '<option value="">اختر الصنف</option>';

  document.getElementById("saleProduct").innerHTML =
    emptyOption + options;

  document.getElementById("purchaseProduct").innerHTML =
    emptyOption + options;
}

/* ==========================================
   SALES
========================================== */

document.getElementById("saleForm").addEventListener("submit", event => {
  event.preventDefault();

  const productId = document.getElementById("saleProduct").value;
  const quantity = numberValue(document.getElementById("saleQuantity").value);
  const price = numberValue(document.getElementById("salePrice").value);
  const customer = document.getElementById("saleCustomer").value.trim();

  const product = db.products.find(item => item.id === productId);

  if (!product || quantity <= 0 || price < 0) {
    alert("راجع بيانات عملية البيع.");
    return;
  }

  if (quantity > product.quantity) {
    alert("الكمية المطلوبة أكبر من المخزون المتاح.");
    return;
  }

  const total = quantity * price;
  const costTotal = quantity * product.cost;
  const profit = total - costTotal;

  const sale = {
    id: makeId(),
    productId,
    productName: product.name,
    quantity,
    price,
    total,
    unitCost: product.cost,
    costTotal,
    profit,
    customer,
    date: today()
  };

  product.quantity -= quantity;
  db.sales.push(sale);

  db.cashTransactions.push({
    id: makeId(),
    type: "sale",
    amount: total,
    note: "مبيعات " + product.name,
    date: sale.date
  });

  if (!saveDatabase()) return;

  event.target.reset();
  refreshApp();
  alert("تم تسجيل البيع بنجاح.");
});

function renderSales() {
  const container = document.getElementById("salesList");

  if (!db.sales.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد مبيعات مسجلة.</div>';
    return;
  }

  const items = [...db.sales].reverse();

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>الإجمالي</th>
            <th>الربح</th>
            <th>العميل</th>
            <th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${items.map(item => `
            <tr>
              <td>${escapeHTML(item.productName)}</td>
              <td>${item.quantity}</td>
              <td>${money(item.total)}</td>
              <td>${money(item.profit)}</td>
              <td>${escapeHTML(item.customer || "-")}</td>
              <td>${showDate(item.date)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ==========================================
   PURCHASES
========================================== */

document.getElementById("purchaseForm").addEventListener("submit", event => {
  event.preventDefault();

  const productId = document.getElementById("purchaseProduct").value;
  const quantity = numberValue(document.getElementById("purchaseQuantity").value);
  const cost = numberValue(document.getElementById("purchaseCost").value);
  const supplier = document.getElementById("purchaseSupplier").value.trim();

  const product = db.products.find(item => item.id === productId);

  if (!product || quantity <= 0 || cost < 0) {
    alert("راجع بيانات المشتريات.");
    return;
  }

  const total = quantity * cost;

  if (getCashBalance() < total) {
    alert("السيولة الحالية لا تكفي. سجل توريد السيولة أولاً.");
    return;
  }

  const oldQuantity = product.quantity;
  const newQuantity = oldQuantity + quantity;

  product.cost = newQuantity > 0
    ? ((oldQuantity * product.cost) + total) / newQuantity
    : cost;

  product.quantity = newQuantity;

  const purchase = {
    id: makeId(),
    productId,
    productName: product.name,
    quantity,
    cost,
    total,
    supplier,
    date: today()
  };

  db.purchases.push(purchase);

  db.cashTransactions.push({
    id: makeId(),
    type: "purchase",
    amount: total,
    note: "شراء " + product.name,
    date: purchase.date
  });

  if (!saveDatabase()) return;

  event.target.reset();
  refreshApp();
  alert("تم تسجيل المشتريات بنجاح.");
});

function renderPurchases() {
  const container = document.getElementById("purchasesList");

  if (!db.purchases.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد مشتريات مسجلة.</div>';
    return;
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>سعر الوحدة</th>
            <th>الإجمالي</th>
            <th>المورد</th>
            <th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${[...db.purchases].reverse().map(item => `
            <tr>
              <td>${escapeHTML(item.productName)}</td>
              <td>${item.quantity}</td>
              <td>${money(item.cost)}</td>
              <td>${money(item.total)}</td>
              <td>${escapeHTML(item.supplier || "-")}</td>
              <td>${showDate(item.date)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ==========================================
   CASH MANAGEMENT
========================================== */

document.getElementById("cashForm").addEventListener("submit", event => {
  event.preventDefault();

  const type = document.getElementById("cashType").value;
  const amount = numberValue(document.getElementById("cashAmount").value);
  const note = document.getElementById("cashNote").value.trim();

  if (amount <= 0 || !note) {
    alert("أدخل مبلغاً صحيحاً وبيان الحركة.");
    return;
  }

  if ((type === "withdrawal" || type === "expense") &&
      amount > getCashBalance()) {
    alert("المبلغ أكبر من السيولة المتاحة.");
    return;
  }

  db.cashTransactions.push({
    id: makeId(),
    type,
    amount,
    note,
    date: today()
  });

  if (!saveDatabase()) return;

  event.target.reset();
  refreshApp();
  alert("تم تسجيل الحركة المالية.");
});

function renderCash() {
  const container = document.getElementById("cashList");

  if (!db.cashTransactions.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد حركات مالية.</div>';
    return;
  }

  const names = {
    deposit: "توريد",
    withdrawal: "سحب",
    expense: "مصروف",
    sale: "مبيعات",
    purchase: "مشتريات"
  };

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>نوع الحركة</th>
            <th>البيان</th>
            <th>المبلغ</th>
            <th>التاريخ</th>
          </tr>
        </thead>
        <tbody>
          ${[...db.cashTransactions].reverse().map(item => `
            <tr>
              <td>${names[item.type] || "حركة مالية"}</td>
              <td>${escapeHTML(item.note)}</td>
              <td>${money(item.amount)}</td>
              <td>${showDate(item.date)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ==========================================
   REPORTS
========================================== */

document.getElementById("generateReport").addEventListener("click", () => {
  const period = document.getElementById("reportPeriod").value;
  const now = new Date();

  let start = new Date(0);

  if (period === "day") {
    start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }

  if (period === "week") {
    start = new Date(now);
    start.setDate(start.getDate() - 7);
  }

  if (period === "month") {
    start = new Date(now);
    start.setDate(start.getDate() - 30);
  }

  const sales = db.sales.filter(item =>
    new Date(item.date) >= start
  );

  const purchases = db.purchases.filter(item =>
    new Date(item.date) >= start
  );

  const salesTotal = sales.reduce((sum, item) => sum + item.total, 0);
  const purchasesTotal = purchases.reduce((sum, item) => sum + item.total, 0);
  const profit = sales.reduce((sum, item) => sum + item.profit, 0);

  document.getElementById("reportResult").innerHTML = `
    <h3>نتيجة التقرير</h3>
    <p>إجمالي المبيعات: <strong>${money(salesTotal)} جنيه</strong></p>
    <p>إجمالي المشتريات: <strong>${money(purchasesTotal)} جنيه</strong></p>
    <p>الربح الإجمالي المحسوب من المبيعات: <strong>${money(profit)} جنيه</strong></p>
    <p>عدد عمليات البيع: <strong>${sales.length}</strong></p>
    <p>عدد عمليات الشراء: <strong>${purchases.length}</strong></p>
    <p>السيولة الحالية: <strong>${money(getCashBalance())} جنيه</strong></p>
  `;
});

function renderInventoryReport() {
  const container = document.getElementById("inventoryReport");

  if (!db.products.length) {
    container.innerHTML =
      '<div class="empty-state">لا توجد أصناف للجرد.</div>';
    return;
  }

  container.innerHTML = `
    <div class="table-wrapper">
      <table>
        <thead>
          <tr>
            <th>الصنف</th>
            <th>الكمية</th>
            <th>متوسط التكلفة</th>
            <th>قيمة المخزون</th>
          </tr>
        </thead>
        <tbody>
          ${db.products.map(product => `
            <tr>
              <td>${escapeHTML(product.name)}</td>
              <td>${product.quantity}</td>
              <td>${money(product.cost)}</td>
              <td>${money(product.quantity * product.cost)}</td>
            </tr>
          `).join("")}
        </tbody>
      </table>
    </div>
  `;
}

/* ==========================================
   BACKUP AND RESTORE
========================================== */

document.getElementById("exportBackup").addEventListener("click", () => {
  const backup = {
    app: "SAHABA",
    version: "1.0",
    exportedAt: today(),
    data: db
  };

  const file = new Blob(
    [JSON.stringify(backup, null, 2)],
    { type: "application/json" }
  );

  const url = URL.createObjectURL(file);
  const link = document.createElement("a");

  link.href = url;
  link.download = "SAHABA-Backup-" +
    new Date().toISOString().slice(0, 10) + ".json";

  link.click();
  URL.revokeObjectURL(url);
});

document.getElementById("restoreBackup").addEventListener("click", async () => {
  const input = document.getElementById("importBackup");
  const file = input.files[0];

  if (!file) {
    alert("اختر ملف النسخة الاحتياطية أولاً.");
    return;
  }

  if (!confirm("سيتم استبدال البيانات الحالية بالنسخة المختارة. هل تريد المتابعة؟")) {
    return;
  }

  try {
    const text = await file.text();
    const backup = JSON.parse(text);
    const restored = backup.data || backup;

    if (
      !Array.isArray(restored.products) ||
      !Array.isArray(restored.sales) ||
      !Array.isArray(restored.purchases) ||
      !Array.isArray(restored.cashTransactions)
    ) {
      throw new Error("Invalid backup");
    }

    db = restored;

    if (!saveDatabase()) return;

    refreshApp();
    input.value = "";
    alert("تمت استعادة النسخة الاحتياطية.");
  } catch (error) {
    alert("ملف النسخة الاحتياطية غير صالح.");
    console.error(error);
  }
});

/* ==========================================
   CONNECTION AND DATE
========================================== */

function updateConnectionStatus() {
  const status = document.getElementById("connectionStatus");

  if (!status) return;

  status.textContent = navigator.onLine
    ? "متصل بالإنترنت"
    : "يعمل دون إنترنت";
}

window.addEventListener("online", updateConnectionStatus);
window.addEventListener("offline", updateConnectionStatus);

function updateDate() {
  const element = document.getElementById("todayDate");

  if (element) {
    element.textContent = new Date().toLocaleDateString("ar-EG", {
      weekday: "long",
      day: "numeric",
      month: "long",
      year: "numeric"
    });
  }
}

/* ==========================================
   REFRESH APPLICATION
========================================== */

function refreshApp() {
  renderDashboard();
  renderProducts();
  renderProductOptions();
  renderSales();
  renderPurchases();
  renderCash();
  renderInventoryReport();
  updateConnectionStatus();
  updateDate();
}

/* ==========================================
   START APPLICATION
========================================== */

refreshApp();
