
"use strict";

/* =========================================
   SAHABA V3
   Helpers & Validation Engine
   Version: 3.0
   ========================================= */

window.Sahaba = window.Sahaba || {};

(function () {

  // تحويل القيمة إلى رقم والتحقق منها
  function toNumber(value) {
    if (typeof value === "string") {
      value = value.trim().replace(/,/g, "");
    }

    if (value === "" || value === null || value === undefined) {
      return 0;
    }

    const number = Number(value);

    if (!Number.isFinite(number)) {
      throw new Error("القيمة المدخلة ليست رقمًا صحيحًا");
    }

    return number;
  }

  // رقم غير سالب
  function validNumber(value, fieldName = "القيمة") {
    const number = toNumber(value);

    if (number < 0) {
      throw new Error(fieldName + " لا يمكن أن تكون سالبة");
    }

    return number;
  }

  // رقم موجب أكبر من صفر
  function positiveNumber(value, fieldName = "القيمة") {
    const number = validNumber(value, fieldName);

    if (number <= 0) {
      throw new Error(fieldName + " يجب أن تكون أكبر من صفر");
    }

    return number;
  }

  // التحقق من النص
  function validText(value, fieldName = "النص") {
    const text = String(value ?? "").trim();

    if (!text) {
      throw new Error(fieldName + " مطلوب");
    }

    return text;
  }

  // تنسيق العملة
  function money(value) {
    const number = toNumber(value);

    return new Intl.NumberFormat("ar-EG", {
      style: "currency",
      currency: "EGP",
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(number);
  }

  // تنسيق الأرقام
  function numberFormat(value, decimals = 2) {
    const number = toNumber(value);

    return new Intl.NumberFormat("ar-EG", {
      minimumFractionDigits: 0,
      maximumFractionDigits: decimals
    }).format(number);
  }

  // إنشاء رقم تعريفي فريد
  function createId(prefix = "ID") {
    const random = Math.random().toString(36).slice(2, 8);
    const time = Date.now().toString(36);

    return prefix + "-" + time + "-" + random;
  }

  // التاريخ الحالي
  function today() {
    const date = new Date();

    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return year + "-" + month + "-" + day;
  }

  // الوقت الحالي
  function currentDateTime() {
    return new Date().toISOString();
  }

  // تنسيق التاريخ
  function formatDate(value) {
    if (!value) return "-";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      return "-";
    }

    return new Intl.DateTimeFormat("ar-EG", {
      year: "numeric",
      month: "2-digit",
      day: "2-digit"
    }).format(date);
  }

  // التحقق من صحة التاريخ
  function validDate(value, fieldName = "التاريخ") {
    if (!value) {
      throw new Error(fieldName + " مطلوب");
    }

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) {
      throw new Error(fieldName + " غير صحيح");
    }

    return value;
  }

  // حماية النص عند استخدامه داخل HTML
  function escapeHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, function (char) {
      const entities = {
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#39;"
      };

      return entities[char];
    });
  }

  // حساب النسبة المئوية
  function percentage(part, total) {
    const p = validNumber(part, "الجزء");
    const t = validNumber(total, "الإجمالي");

    if (t === 0) return 0;

    return (p / t) * 100;
  }

  // التقريب إلى منزلتين عشريتين
  function roundMoney(value) {
    const number = validNumber(value);

    return Math.round((number + Number.EPSILON) * 100) / 100;
  }

  // البحث عن عنصر باستخدام المعرف
  function findById(items, id) {
    if (!Array.isArray(items)) return null;

    return items.find(function (item) {
      return item && item.id === id;
    }) || null;
  }

  // ترتيب العمليات من الأحدث للأقدم
  function sortNewest(items, dateField = "date") {
    if (!Array.isArray(items)) return [];

    return [...items].sort(function (a, b) {
      return new Date(b[dateField] || 0) -
             new Date(a[dateField] || 0);
    });
  }

  // نسخ عميق للبيانات
  function cloneData(data) {
    return JSON.parse(JSON.stringify(data));
  }

  // إتاحة الأدوات لباقي الملفات
  window.Sahaba.helpers = {
    toNumber,
    validNumber,
    positiveNumber,
    validText,
    money,
    numberFormat,
    createId,
    today,
    currentDateTime,
    formatDate,
    validDate,
    escapeHTML,
    percentage,
    roundMoney,
    findById,
    sortNewest,
    cloneData
  };

})();
