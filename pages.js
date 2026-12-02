
"use strict";

/* =========================================
   SAHABA V3
   Pages Module
   ========================================= */

(function () {
  window.Sahaba = window.Sahaba || {};

  const helpers = window.Sahaba.helpers;
  const database = window.Sahaba.database;

  const pageDefinitions = {
    products: {
      title: "المنتجات",
      description: "إدارة المنتجات والأسعار والمخزون",
      target: "productsContent"
    },
    sales: {
      title: "المبيعات",
      description: "إدارة فواتير البيع وتسجيل المدفوعات",
      target: "salesContent"
    },
    purchases: {
      title: "المشتريات",
      description: "إدارة فواتير الشراء والموردين",
      target: "purchasesContent"
    },
    customers: {
      title: "العملاء",
      description: "إدارة بيانات العملاء ومتابعة أرصدتهم",
      target: "customersContent"
    },
    suppliers: {
      title: "الموردون",
      description: "إدارة بيانات الموردين ومتابعة مستحقاتهم",
      target: "suppliersContent"
    },
    cash: {
      title: "الخزينة",
      description: "متابعة السيولة وحركة الأموال",
      target: "cashContent"
    },
    expenses: {
      title: "المصروفات",
      description: "تسجيل ومراجعة المصروفات",
      target: "expensesContent"
    },
    accounting: {
      title: "الحسابات",
      description: "عرض الملخصات والحسابات المالية",
      target: "accountingContent"
    },
    reports: {
      title: "التقارير",
      description: "تقارير المبيعات والأرباح والمخزون",
      target: "reportsContent"
    },
    inventory: {
      title: "إدارة المخزون",
      description: "متابعة الكميات والجرد والتسويات",
      target: "inventoryContent"
    },
    returns: {
      title: "المرتجعات",
      description: "إدارة مرتجعات البيع والشراء",
      target: "returnsContent"
    },
    backup: {
      title: "النسخ الاحتياطي",
      description: "تصدير واستيراد بيانات البرنامج",
      target: "backupContent"
    },
    settings: {
      title: "الإعدادات",
      description: "إعدادات وإدارة البرنامج",
      target: "settingsContent"
    }
  };

  function getElement(id) {
    return document.getElementById(id);
  }

  function createElement(tag, className, text) {
    const element = document.createElement(tag);

    if (className) {
      element.className = className;
    }

    if (text !== undefined && text !== null) {
      element.textContent = String(text);
    }

    return element;
  }

  function createEmptyState(message) {
    const container = createElement("div", "empty-state");

    const icon = createElement("div", "empty-state-icon", "◇");
    const title = createElement("h3", "", "لا توجد بيانات بعد");
    const description = createElement("p", "", message);

    container.appendChild(icon);
    container.appendChild(title);
    container.appendChild(description);

    return container;
  }

  function createPageHeader(title, description) {
    const header = createElement("div", "section-header");

    const info = createElement("div", "section-header-info");
    info.appendChild(createElement("h2", "", title));
    info.appendChild(createElement("p", "", description));

    header.appendChild(info);

    return header;
  }

  function createPanel(title, description) {
    const panel = createElement("section", "panel");

    panel.appendChild(createElement("h3", "panel-title", title));

    if (description) {
      panel.appendChild(
        createElement("p", "panel-description", description)
      );
    }

    return panel;
  }

  function renderGenericPage(key, db) {
    const definition = pageDefinitions[key];

    if (!definition) return false;

    const target = getElement(definition.target);

    if (!target) return false;

    target.innerHTML = "";

    target.appendChild(
      createPageHeader(definition.title, definition.description)
    );

    const panel = createPanel(
      definition.title,
      "سيتم تفعيل أدوات إدارة هذه الصفحة وربطها بقاعدة البيانات في مرحلة التكامل."
    );

    panel.appendChild(
      createEmptyState("لم يتم تسجيل بيانات في هذه الصفحة بعد.")
    );

    target.appendChild(panel);

    return true;
  }

  function renderAll(db) {
    db = db || database.load();

    Object.keys(pageDefinitions).forEach(function (key) {
      renderGenericPage(key, db);
    });

    return true;
  }

  function showPage(pageKey) {
    const allPages = document.querySelectorAll(".page");
    const allLinks = document.querySelectorAll("[data-page]");

    allPages.forEach(function (page) {
      page.classList.remove("active");
    });

    allLinks.forEach(function (link) {
      link.classList.remove("active");
    });

    const targetPage = getElement(pageKey + "Page");
    const activeLink = document.querySelector(
      '[data-page="' + pageKey + '"]'
    );

    if (targetPage) {
      targetPage.classList.add("active");
    }

    if (activeLink) {
      activeLink.classList.add("active");
    }

    const definition = pageDefinitions[pageKey];

    if (definition) {
      const title = getElement("pageTitle");

      if (title) {
        title.textContent = definition.title;
      }
    }

    return Boolean(targetPage);
  }

  window.Sahaba.pages = {
    definitions: pageDefinitions,
    createElement: createElement,
    createEmptyState: createEmptyState,
    createPanel: createPanel,
    renderGenericPage: renderGenericPage,
    renderAll: renderAll,
    showPage: showPage
  };

})();
