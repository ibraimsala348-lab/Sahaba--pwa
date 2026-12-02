
"use strict";

/* =========================================
   SAHABA V3
   Backup & Restore Module
   ========================================= */

(function () {
  window.Sahaba = window.Sahaba || {};

  const database = window.Sahaba.database;

  function exportBackup() {
    try {
      const db = database.load();

      const backup = {
        app: "SAHABA",
        version: 3,
        exportedAt: new Date().toISOString(),
        data: db
      };

      const content = JSON.stringify(backup, null, 2);

      const blob = new Blob(
        [content],
        { type: "application/json;charset=utf-8" }
      );

      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");

      const date = new Date().toISOString().slice(0, 10);

      link.href = url;
      link.download = "SAHABA-Backup-" + date + ".json";

      document.body.appendChild(link);
      link.click();
      link.remove();

      URL.revokeObjectURL(url);

      return {
        success: true,
        message: "تم إنشاء ملف النسخة الاحتياطية."
      };

    } catch (error) {
      console.error("Backup export error:", error);

      return {
        success: false,
        message: "تعذر إنشاء النسخة الاحتياطية."
      };
    }
  }

  function validateBackup(backup) {
    if (!backup || typeof backup !== "object") {
      throw new Error("ملف النسخة الاحتياطية غير صالح.");
    }

    if (backup.app !== "SAHABA") {
      throw new Error("الملف لا يخص برنامج SAHABA.");
    }

    if (backup.version !== 3) {
      throw new Error("إصدار النسخة الاحتياطية غير متوافق.");
    }

    if (!backup.data || typeof backup.data !== "object") {
      throw new Error("بيانات النسخة الاحتياطية غير موجودة.");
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
      "inventoryAdjustments",
      "openingBalances"
    ];

    requiredArrays.forEach(function (key) {
      if (!Array.isArray(backup.data[key])) {
        throw new Error("بيانات غير صحيحة داخل: " + key);
      }
    });

    if (!backup.data.settings || typeof backup.data.settings !== "object") {
      throw new Error("إعدادات النسخة الاحتياطية غير صحيحة.");
    }

    return true;
  }

  async function importBackup(file) {
    try {
      if (!file) {
        throw new Error("لم يتم اختيار ملف.");
      }

      if (file.size > 10 * 1024 * 1024) {
        throw new Error("حجم الملف أكبر من الحد المسموح.");
      }

      const content = await file.text();
      const backup = JSON.parse(content);

      validateBackup(backup);

      const confirmed = window.confirm(
        "تنبيه: استعادة النسخة ستستبدل البيانات الحالية بالكامل. هل تريد المتابعة؟"
      );

      if (!confirmed) {
        return {
          success: false,
          message: "تم إلغاء الاستعادة."
        };
      }

      database.save(backup.data);

      return {
        success: true,
        message: "تمت استعادة النسخة الاحتياطية بنجاح."
      };

    } catch (error) {
      console.error("Backup import error:", error);

      return {
        success: false,
        message: error.message || "تعذرت استعادة النسخة الاحتياطية."
      };
    }
  }

  function createFileInput() {
    const input = document.createElement("input");

    input.type = "file";
    input.accept = ".json,application/json";
    input.style.display = "none";

    document.body.appendChild(input);

    return input;
  }

  function chooseBackupFile() {
    return new Promise(function (resolve) {
      const input = createFileInput();

      input.addEventListener("change", function () {
        const file = input.files && input.files[0];

        input.remove();
        resolve(file || null);
      }, { once: true });

      input.addEventListener("cancel", function () {
        input.remove();
        resolve(null);
      }, { once: true });

      input.click();
    });
  }

  async function restoreFromFile() {
    const file = await chooseBackupFile();

    if (!file) {
      return {
        success: false,
        message: "لم يتم اختيار ملف."
      };
    }

    return importBackup(file);
  }

  window.Sahaba.backup = {
    exportBackup: exportBackup,
    validateBackup: validateBackup,
    importBackup: importBackup,
    chooseBackupFile: chooseBackupFile,
    restoreFromFile: restoreFromFile
  };

})();
