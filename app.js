
"use strict";

/* =========================================
   SAHABA V3
   Main Application Controller
   ========================================= */

(function () {
  window.Sahaba = window.Sahaba || {};

  const database = window.Sahaba.database;
  const dashboard = window.Sahaba.dashboard;
  const pages = window.Sahaba.pages;

  let currentPage = "dashboard";

  function notify(message, type) {
    const area = document.getElementById("notificationArea");

    if (!area) {
      console.log(message);
      return;
    }

    const notification = document.createElement("div");

    notification.className =
      "notification " + (type || "info");

    notification.textContent = message;

    area.appendChild(notification);

    window.setTimeout(function () {
      notification.classList.add("show");
    }, 10);

    window.setTimeout(function () {
      notification.classList.remove("show");

      window.setTimeout(function () {
        notification.remove();
      }, 300);

    }, 3000);
  }

  function loadDatabase() {
    try {
      return database.load();
    } catch (error) {
      console.error("Database loading error:", error);

      notify("حدث خطأ أثناء تحميل البيانات.", "error");

      return null;
    }
  }

  function updateDate() {
    const element = document.getElementById("todayDate");

    if (!element) return;

    element.textContent = new Date().toLocaleDateString("ar-EG", {
      weekday: "long",
      year: "numeric",
      month: "long",
      day: "numeric"
    });
  }

  function refreshDashboard() {
    if (!dashboard || typeof dashboard.render !== "function") {
      return;
    }

    dashboard.render();
  }

  function refreshPages() {
    if (!pages || typeof pages.renderAll !== "function") {
      return;
    }

    pages.renderAll();
  }

  function navigateTo(pageKey) {
    if (pageKey === "dashboard") {
      currentPage = "dashboard";

      if (pages) {
        pages.showPage("dashboard");
      }

      refreshDashboard();
      closeSidebar();

      return;
    }

    if (!pages || !pages.definitions[pageKey]) {
      notify("الصفحة المطلوبة غير موجودة.", "error");
      return;
    }

    currentPage = pageKey;

    pages.showPage(pageKey);

    closeSidebar();
  }

  function setupNavigation() {
    const links = document.querySelectorAll("[data-page]");

    links.forEach(function (link) {
      link.addEventListener("click", function () {
        const pageKey = link.getAttribute("data-page");

        navigateTo(pageKey);
      });
    });
  }

  function openSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");

    if (sidebar) sidebar.classList.add("open");
    if (overlay) overlay.classList.add("active");
  }

  function closeSidebar() {
    const sidebar = document.getElementById("sidebar");
    const overlay = document.getElementById("sidebarOverlay");

    if (sidebar) sidebar.classList.remove("open");
    if (overlay) overlay.classList.remove("active");
  }

  function setupSidebar() {
    const toggle = document.getElementById("menuToggle");
    const overlay = document.getElementById("sidebarOverlay");

    if (toggle) {
      toggle.addEventListener("click", openSidebar);
    }

    if (overlay) {
      overlay.addEventListener("click", closeSidebar);
    }
  }

  function setupGlobalEvents() {
    document.addEventListener("keydown", function (event) {
      if (event.key === "Escape") {
        closeSidebar();
      }
    });
  }

  function setupApp() {
    const db = loadDatabase();

    if (!db) return;

    updateDate();

    refreshPages();
    refreshDashboard();

    setupNavigation();
    setupSidebar();
    setupGlobalEvents();

    navigateTo("dashboard");

    console.log("SAHABA V3 initialized successfully.");
  }

  function getCurrentPage() {
    return currentPage;
  }

  window.Sahaba.app = {
    initialize: setupApp,
    navigateTo: navigateTo,
    refreshDashboard: refreshDashboard,
    refreshPages: refreshPages,
    notify: notify,
    openSidebar: openSidebar,
    closeSidebar: closeSidebar,
    getCurrentPage: getCurrentPage
  };

  document.addEventListener("DOMContentLoaded", setupApp);

})();
