
"use strict";

/* =========================================
   SAHABA V3
   Inventory Management Engine
   Weighted Average Cost
   ========================================= */

window.Sahaba = window.Sahaba || {};

(function () {

  const H = window.Sahaba.helpers;

  if (!H) {
    throw new Error("helpers.js غير محمل");
  }

  function getDB(db) {
    const database = db || window.Sahaba.database.load();
    window.Sahaba.database.validate(database);
    return database;
  }

  function round(value) {
    return H.roundMoney(value);
  }

  function findProduct(db, productId) {
    const product = H.findById(db.products, productId);

    if (!product) {
      throw new Error("المنتج غير موجود");
    }

    return product;
  }

  function normalizeProduct(product) {
    if (!product || typeof product !== "object") {
      throw new Error("بيانات المنتج غير صحيحة");
    }

    product.stock = H.validNumber(product.stock || 0, "المخزون");
    product.averageCost = H.validNumber(
      product.averageCost || 0,
      "متوسط التكلفة"
    );

    return product;
  }

  // إضافة منتج جديد
  function addProduct(data, db) {
    const database = getDB(db);

    const name = H.validText(data.name, "اسم المنتج");

    const exists = database.products.some(function (product) {
      return product.name.trim().toLowerCase() === name.toLowerCase();
    });

    if (exists) {
      throw new Error("هذا المنتج مسجل بالفعل");
    }

    const product = {
      id: H.createId("PRD"),
      name,
      sku: String(data.sku || "").trim(),
      category: String(data.category || "").trim(),

      stock: 0,
      averageCost: 0,

      sellingPrice: H.validNumber(
        data.sellingPrice || 0,
        "سعر البيع"
      ),

      minStock: H.validNumber(
        data.minStock || 0,
        "حد التنبيه"
      ),

      unit: String(data.unit || "قطعة"),
      notes: String(data.notes || ""),
      createdAt: H.currentDateTime()
    };

    database.products.push(product);

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return product;
  }

  // تحديث متوسط التكلفة المرجح عند دخول بضاعة
  function addStock(productId, quantity, unitCost, db) {
    const database = getDB(db);
    const product = normalizeProduct(
      findProduct(database, productId)
    );

    const qty = H.positiveNumber(quantity, "الكمية");
    const cost = H.validNumber(unitCost, "تكلفة الوحدة");

    const oldQuantity = product.stock;
    const oldCost = product.averageCost;

    const oldValue = oldQuantity * oldCost;
    const newValue = qty * cost;

    const totalQuantity = oldQuantity + qty;

    product.averageCost = round(
      (oldValue + newValue) / totalQuantity
    );

    product.stock = round(totalQuantity);

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return {
      productId,
      addedQuantity: qty,
      stockAfter: product.stock,
      averageCost: product.averageCost,
      inventoryValue: round(
        product.stock * product.averageCost
      )
    };
  }

  // إخراج بضاعة من المخزون وحساب تكلفتها
  function removeStock(productId, quantity, db) {
    const database = getDB(db);
    const product = normalizeProduct(
      findProduct(database, productId)
    );

    const qty = H.positiveNumber(quantity, "الكمية");

    if (qty > product.stock) {
      throw new Error("الكمية المطلوبة أكبر من المخزون المتاح");
    }

    const unitCost = product.averageCost;
    const costTotal = round(qty * unitCost);

    product.stock = round(product.stock - qty);

    if (product.stock === 0) {
      product.averageCost = 0;
    }

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return {
      productId,
      removedQuantity: qty,
      unitCost,
      costTotal,
      stockAfter: product.stock
    };
  }

  // إرجاع بضاعة من عميل إلى المخزون
  function returnFromCustomer(
    productId,
    quantity,
    originalUnitCost,
    db
  ) {
    const database = getDB(db);
    const product = normalizeProduct(
      findProduct(database, productId)
    );

    const qty = H.positiveNumber(quantity, "الكمية");

    const returnedCost = H.validNumber(
      originalUnitCost,
      "تكلفة الوحدة الأصلية"
    );

    const oldValue = product.stock * product.averageCost;
    const addedValue = qty * returnedCost;
    const newQuantity = product.stock + qty;

    product.stock = round(newQuantity);
    product.averageCost = round(
      (oldValue + addedValue) / newQuantity
    );

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return {
      productId,
      returnedQuantity: qty,
      returnedCost,
      stockAfter: product.stock,
      averageCost: product.averageCost
    };
  }

  // إرجاع بضاعة إلى المورد
  function returnToSupplier(productId, quantity, db) {
    const database = getDB(db);
    const product = normalizeProduct(
      findProduct(database, productId)
    );

    const qty = H.positiveNumber(quantity, "الكمية");

    if (qty > product.stock) {
      throw new Error("لا يمكن إرجاع كمية أكبر من المخزون");
    }

    const unitCost = product.averageCost;
    const totalCost = round(qty * unitCost);

    product.stock = round(product.stock - qty);

    if (product.stock === 0) {
      product.averageCost = 0;
    }

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return {
      productId,
      returnedQuantity: qty,
      unitCost,
      totalCost,
      stockAfter: product.stock
    };
  }

  // تسوية المخزون بالزيادة أو النقص
  function adjustStock(
    productId,
    newQuantity,
    reason,
    db
  ) {
    const database = getDB(db);
    const product = normalizeProduct(
      findProduct(database, productId)
    );

    const target = H.validNumber(newQuantity, "الكمية الجديدة");
    const oldQuantity = product.stock;
    const difference = round(target - oldQuantity);

    if (difference === 0) {
      throw new Error("لا يوجد اختلاف في كمية المخزون");
    }

    const adjustment = {
      id: H.createId("ADJ"),
      productId,
      productName: product.name,
      oldQuantity,
      newQuantity: target,
      difference,
      unitCost: product.averageCost,
      value: round(Math.abs(difference) * product.averageCost),
      reason: H.validText(reason, "سبب التسوية"),
      date: H.currentDateTime()
    };

    product.stock = target;

    if (product.stock === 0) {
      product.averageCost = 0;
    }

    database.inventoryAdjustments.push(adjustment);

    if (!db) {
      window.Sahaba.database.save(database);
    }

    return adjustment;
  }

  // تفاصيل منتج واحد
  function getProductStock(productId, db) {
    const database = getDB(db);
    const product = findProduct(database, productId);

    return {
      id: product.id,
      name: product.name,
      stock: H.validNumber(product.stock || 0),
      averageCost: H.validNumber(product.averageCost || 0),
      sellingPrice: H.validNumber(product.sellingPrice || 0),
      inventoryValue: round(
        product.stock * product.averageCost
      ),
      minStock: H.validNumber(product.minStock || 0),
      isLowStock:
        product.stock <= H.validNumber(product.minStock || 0)
    };
  }

  // المنتجات التي وصلت إلى حد التنبيه
  function getLowStockProducts(db) {
    const database = getDB(db);

    return database.products
      .filter(function (product) {
        return H.validNumber(product.stock || 0) <=
          H.validNumber(product.minStock || 0);
      })
      .map(function (product) {
        return getProductStock(product.id, database);
      });
  }

  // تقرير المخزون
  function getInventoryReport(db) {
    const database = getDB(db);

    const products = database.products.map(function (product) {
      return getProductStock(product.id, database);
    });

    const totalQuantity = round(
      products.reduce(function (sum, item) {
        return sum + item.stock;
      }, 0)
    );

    const totalValue = round(
      products.reduce(function (sum, item) {
        return sum + item.inventoryValue;
      }, 0)
    );

    return {
      products,
      productCount: products.length,
      totalQuantity,
      totalValue,
      lowStockCount: products.filter(function (item) {
        return item.isLowStock;
      }).length
    };
  }

  // إتاحة وظائف المخزون لباقي التطبيق
  window.Sahaba.inventory = {
    addProduct,
    addStock,
    removeStock,
    returnFromCustomer,
    returnToSupplier,
    adjustStock,
    getProductStock,
    getLowStockProducts,
    getInventoryReport
  };

})();
