
"use strict";

/* =========================================
   SAHABA V3
   Dashboard Module
   ========================================= */

(function () {
  window.Sahaba = window.Sahaba || {};

  const helpers = window.Sahaba.helpers;
  const accounting = window.Sahaba.accounting;
  const inventory = window.Sahaba.inventory;
  const cash = window.Sahaba.cash;
  const database = window.Sahaba.database;

  function getDatabase() {
    if (!database || typeof database.load !== "function") {
      throw new Error("Database module is not available.");
    }

    return database.load();
  }

  function getDashboardData(db) {
    db = db || getDatabase();

    const financial = accounting.getFinancialSummary(db);
    const stock = inventory.getInventoryReport(db);
    const cashReport = cash.getCashReport(db);

    const totalSales = accounting.getNetSales(db);
    const netProfit = accounting.getNetProfit(db);
    const customerDebts = accounting.getCustomerDebts(db);
    const supplierDebts = accounting.getSupplierDebts(db);

    const products = db.products || [];
    const lowStock = inventory.getLowStockProducts(db);

    return {
      cashBalance: cashReport.balance || 0,
      stockValue: stock.totalValue || 0,
      totalSales: totalSales || 0,
      netProfit: netProfit || 0,

      productCount: products.length,
      lowStockCount: lowStock.length,

      customerDebts: customerDebts || 0,
      supplierDebts: supplierDebts || 0,

      financial: financial,
      stock: stock,
      cash: cashReport,

      recentOperations: getRecentOperations(db)
    };
  }

  function getRecentOperations(db) {
    const operations = [];

    (db.sales || []).forEach(function (item) {
      operations.push({
        type: "sale",
        title: "فاتورة بيع",
        date: item.date || item.createdAt,
        amount: Number(item.total) || 0,
        reference: item.invoiceNumber || item.id
      });
    });

    (db.purchases || []).forEach(function (item) {
      operations.push({
        type: "purchase",
        title: "فاتورة شراء",
        date: item.date || item.createdAt,
        amount: Number(item.total) || 0,
        reference: item.invoiceNumber || item.id
      });
    });

    (db.expenses || []).forEach(function (item) {
      operations.push({
        type: "expense",
        title: "مصروف",
        date: item.date || item.createdAt,
        amount: Number(item.amount) || 0,
        reference: item.description || item.id
      });
    });

    (db.collections || []).forEach(function (item) {
      operations.push({
        type: "collection",
        title: "تحصيل من عميل",
        date: item.date || item.createdAt,
        amount: Number(item.amount) || 0,
        reference: item.customerName || item.customerId || item.id
      });
    });

    operations.sort(function (a, b) {
      return new Date(b.date || 0) - new Date(a.date || 0);
    });

    return operations.slice(0, 8);
  }

  function setText(id, value) {
    const element = document.getElementById(id);

    if (!element) return;

    element.textContent = value;
  }

  function formatMoney(value) {
    if (helpers && typeof helpers.money === "function") {
      return helpers.money(value);
    }

    return Number(value || 0).toFixed(2) + " ج.م";
  }

  function formatDate(value) {
    if (!value) return "—";

    if (helpers && typeof helpers.formatDate === "function") {
      return helpers.formatDate(value);
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleDateString("ar-EG");
  }

  function renderRecentOperations(operations) {
    const container = document.getElementById("recentOperations");

    if (!container) return;

    if (!operations || operations.length === 0) {
      container.textContent = "لا توجد عمليات مسجلة حتى الآن.";
      return;
    }

    container.innerHTML = "";

    operations.forEach(function (operation) {
      const row = document.createElement("div");
      row.className = "recent-operation";

      const info = document.createElement("div");
      info.className = "recent-operation-info";

      const title = document.createElement("strong");
      title.textContent = operation.title;

      const reference = document.createElement("span");
      reference.textContent = String(operation.reference || "بدون رقم");

      info.appendChild(title);
      info.appendChild(reference);

      const details = document.createElement("div");
      details.className = "recent-operation-details";

      const amount = document.createElement("strong");
      amount.textContent = formatMoney(operation.amount);

      const date = document.createElement("span");
      date.textContent = formatDate(operation.date);

      details.appendChild(amount);
      details.appendChild(date);

      row.appendChild(info);
      row.appendChild(details);

      container.appendChild(row);
    });
  }

  function renderSummary(data) {
    const container = document.getElementById("dashboardSummary");

    if (!container) return;

    const messages = [];

    if (data.lowStockCount > 0) {
      messages.push(
        "يوجد " + data.lowStockCount +
        " منتج يحتاج إلى مراجعة المخزون."
      );
    }

    if (data.customerDebts > 0) {
      messages.push(
        "إجمالي المبالغ المستحقة من العملاء: " +
        formatMoney(data.customerDebts)
      );
    }

    if (data.supplierDebts > 0) {
      messages.push(
        "إجمالي المبالغ المستحقة للموردين: " +
        formatMoney(data.supplierDebts)
      );
    }

    if (messages.length === 0) {
      messages.push("لا توجد تنبيهات حالية في لوحة التحكم.");
    }

    container.textContent = messages.join(" ");
  }

  function render(db) {
    try {
      const data = getDashboardData(db);

      setText("cashBalance", formatMoney(data.cashBalance));
      setText("stockValue", formatMoney(data.stockValue));
      setText("totalSales", formatMoney(data.totalSales));
      setText("netProfit", formatMoney(data.netProfit));

      setText("productCount", data.productCount);
      setText("lowStockCount", data.lowStockCount);

      setText("customerDebts", formatMoney(data.customerDebts));
      setText("supplierDebts", formatMoney(data.supplierDebts));

      renderRecentOperations(data.recentOperations);
      renderSummary(data);

      return data;

    } catch (error) {
      console.error("SAHABA Dashboard Error:", error);

      renderSummary({
        lowStockCount: 0,
        customerDebts: 0,
        supplierDebts: 0
      });

      return null;
    }
  }

  window.Sahaba.dashboard = {
    getDashboardData: getDashboardData,
    getRecentOperations: getRecentOperations,
    render: render
  };

})();
