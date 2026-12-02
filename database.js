
"use strict";

/* =========================================
   SAHABA V3
   Database Engine
   Version: 3.0
   ========================================= */

window.Sahaba = window.Sahaba || {};

(function () {
  const DB_KEY = "SAHABA_V3_DATABASE";
  const DB_VERSION = 3;

  // إنشاء قاعدة بيانات جديدة
  function createDatabase() {
    return {
      version: DB_VERSION,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),

      // البيانات الأساسية
      products: [],
      customers: [],
      suppliers: [],

      // العمليات التجارية
      sales: [],
      purchases: [],
      salesReturns: [],
      purchaseReturns: [],

      // المصروفات والتحصيلات
      expenses: [],
      collections: [],

      // حركة النقدية
      cashTransactions: [],

      // حركة المخزون
      inventoryAdjustments: [],

      // الأرصدة الافتتاحية
      openingBalances: {
        cash: 0,
        capital: 0,
        customers: 0,
        suppliers: 0,
        inventory: 0
      },

      // إعدادات البرنامج
      settings: {
        businessName: "SAHABA",
        currency: "EGP",
        language: "ar",
        theme: "dark",
        lowStockLimit: 5
      }
    };
  }

  // التأكد من سلامة شكل البيانات
  function validateDatabase(db) {
    if (!db || typeof db !== "object" || Array.isArray(db)) {
      throw new Error("بيانات قاعدة البيانات غير صحيحة");
    }

    const requiredArrays = [
      "products",
      "customers",
      "suppliers",
      "sales",
      "purchases",
      "salesReturns",
      "purchaseReturns",
      "expenses",
      "collections",
      "cashTransactions",
      "inventoryAdjustments"
    ];

    requiredArrays.forEach(function (key) {
      if (!Array.isArray(db[key])) {
        throw new Error("يوجد خطأ في قسم: " + key);
      }
    });

    if (
      !db.openingBalances ||
      typeof db.openingBalances !== "object"
    ) {
      throw new Error("بيانات الأرصدة الافتتاحية غير صحيحة");
    }

    if (
      !db.settings ||
      typeof db.settings !== "object"
    ) {
      throw new Error("إعدادات البرنامج غير صحيحة");
    }

    return true;
  }

  // قراءة قاعدة البيانات
  function loadDatabase() {
    try {
      const raw = localStorage.getItem(DB_KEY);

      // أول تشغيل
      if (!raw) {
        const freshDB = createDatabase();
        saveDatabase(freshDB);
        return freshDB;
      }

      const db = JSON.parse(raw);

      validateDatabase(db);

      // التأكد من توافق الإصدار
      if (db.version !== DB_VERSION) {
        throw new Error(
          "إصدار قاعدة البيانات غير متوافق. احتفظ بنسخة احتياطية قبل التحديث."
        );
      }

      return db;

    } catch (error) {
      console.error("SAHABA Database Error:", error);
      throw error;
    }
  }

  // حفظ قاعدة البيانات
  function saveDatabase(db) {
    try {
      validateDatabase(db);

      const dataToSave = {
        ...db,
        version: DB_VERSION,
        updatedAt: new Date().toISOString()
      };

      const serialized = JSON.stringify(dataToSave);

      localStorage.setItem(DB_KEY, serialized);

      return true;

    } catch (error) {
      console.error("SAHABA Save Error:", error);

      if (error && error.name === "QuotaExceededError") {
        throw new Error(
          "مساحة التخزين ممتلئة. صدّر نسخة احتياطية قبل المتابعة."
        );
      }

      throw new Error(
        "تعذر حفظ البيانات: " + error.message
      );
    }
  }

  // إنشاء نسخة احتياطية نصية
  function exportDatabase() {
    const db = loadDatabase();

    return JSON.stringify(db, null, 2);
  }

  // استيراد نسخة احتياطية
  function importDatabase(jsonText) {
    let importedDB;

    try {
      importedDB = JSON.parse(jsonText);
    } catch (error) {
      throw new Error("ملف النسخة الاحتياطية غير صالح");
    }

    validateDatabase(importedDB);

    if (importedDB.version !== DB_VERSION) {
      throw new Error(
        "إصدار النسخة الاحتياطية غير متوافق مع إصدار البرنامج"
      );
    }

    saveDatabase(importedDB);

    return true;
  }

  // حذف قاعدة البيانات وإعادة إنشائها
  function resetDatabase() {
    const freshDB = createDatabase();
    saveDatabase(freshDB);
    return freshDB;
  }

  // فحص توفر التخزين
  function checkStorage() {
    try {
      const testKey = DB_KEY + "_TEST";
      localStorage.setItem(testKey, "OK");
      localStorage.removeItem(testKey);
      return true;
    } catch (error) {
      return false;
    }
  }

  // إتاحة الوظائف لباقي ملفات التطبيق
  window.Sahaba.database = {
    key: DB_KEY,
    version: DB_VERSION,
    create: createDatabase,
    validate: validateDatabase,
    load: loadDatabase,
    save: saveDatabase,
    export: exportDatabase,
    import: importDatabase,
    reset: resetDatabase,
    checkStorage: checkStorage
  };

})();
