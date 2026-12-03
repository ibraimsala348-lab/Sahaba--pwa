(function () {
  const STORAGE_KEY = 'sahaba_v4_db';
  let memoryFallback = null;

  function todayStr(offsetDays = 0) {
    const d = new Date();
    d.setDate(d.getDate() + offsetDays);
    return d.toISOString().slice(0, 10);
  }

  function createEmptyDB() {
    return {
      version: '4.0',
      settings: {
        businessName: 'متجر سحابة التجاري',
        ownerName: 'صاحب المشروع',
        currency: 'ج.م',
        lowStockDefault: 5
      },
      products: [],
      stockMovements: [],
      customers: [],
      suppliers: [],
      sales: [],
      purchases: [],
      returns: [],
      expenses: [],
      cashTransactions: [],
      counters: {
        sale: 1001,
        purchase: 2001,
        return: 3001
      }
    };
  }

  function createSampleDB() {
    const d0 = todayStr(0);
    const d1 = todayStr(-1);
    const d2 = todayStr(-3);
    const d5 = todayStr(-5);
    return {
      version: '4.0',
      settings: {
        businessName: 'متجر سحابة التجاري',
        ownerName: 'أحمد محمود',
        currency: 'ج.م',
        lowStockDefault: 5
      },
      products: [
        { id: 'p1', code: 'SH-101', name: 'تيشيرت قطن كلاسيك', buyPrice: 180, sellPrice: 280, qty: 35, minQty: 10, avgCost: 180, createdAt: d5 },
        { id: 'p2', code: 'SH-102', name: 'بنطلون جينز سليم', buyPrice: 320, sellPrice: 480, qty: 18, minQty: 8, avgCost: 320, createdAt: d5 },
        { id: 'p3', code: 'SH-103', name: 'جاكيت شتوي مبطن', buyPrice: 550, sellPrice: 820, qty: 4, minQty: 6, avgCost: 550, createdAt: d5 },
        { id: 'p4', code: 'SH-104', name: 'حذاء رياضي كاجوال', buyPrice: 400, sellPrice: 620, qty: 14, minQty: 5, avgCost: 400, createdAt: d5 },
        { id: 'p5', code: 'SH-105', name: 'حقيبة ظهر عملية', buyPrice: 240, sellPrice: 380, qty: 3, minQty: 5, avgCost: 240, createdAt: d5 }
      ],
      stockMovements: [
        { id: 'm1', date: d5, productId: 'p1', productName: 'تيشيرت قطن كلاسيك', type: 'purchase', qtyChange: 40, unitCost: 180, refId: 'pur1', note: 'فاتورة شراء #2001' },
        { id: 'm2', date: d2, productId: 'p1', productName: 'تيشيرت قطن كلاسيك', type: 'sale', qtyChange: -5, unitCost: 180, refId: 'sal1', note: 'فاتورة بيع #1001' },
        { id: 'm3', date: d5, productId: 'p2', productName: 'بنطلون جينز سليم', type: 'purchase', qtyChange: 20, unitCost: 320, refId: 'pur1', note: 'فاتورة شراء #2001' },
        { id: 'm4', date: d1, productId: 'p2', productName: 'بنطلون جينز سليم', type: 'sale', qtyChange: -2, unitCost: 320, refId: 'sal2', note: 'فاتورة بيع #1002' },
        { id: 'm5', date: d5, productId: 'p3', productName: 'جاكيت شتوي مبطن', type: 'purchase', qtyChange: 4, unitCost: 550, refId: 'pur2', note: 'فاتورة شراء #2002' },
        { id: 'm6', date: d5, productId: 'p4', productName: 'حذاء رياضي كاجوال', type: 'purchase', qtyChange: 15, unitCost: 400, refId: 'pur2', note: 'فاتورة شراء #2002' },
        { id: 'm7', date: d0, productId: 'p4', productName: 'حذاء رياضي كاجوال', type: 'sale', qtyChange: -1, unitCost: 400, refId: 'sal2', note: 'فاتورة بيع #1002' },
        { id: 'm8', date: d5, productId: 'p5', productName: 'حقيبة ظهر عملية', type: 'purchase', qtyChange: 3, unitCost: 240, refId: 'pur2', note: 'فاتورة شراء #2002' }
      ],
      customers: [
        { id: 'c1', name: 'محمد علي', phone: '01012345678', address: 'الزقازيق - القومية', openingBalance: 0 },
        { id: 'c2', name: 'شركة النور للتجارة', phone: '01198765432', address: 'القاهرة - مدينة نصر', openingBalance: 500 },
        { id: 'c3', name: 'سارة إبراهيم', phone: '01234567890', address: 'المنصورة', openingBalance: 0 }
      ],
      suppliers: [
        { id: 's1', name: 'مصنع الأمل للملابس', phone: '01055544433', address: 'العاشر من رمضان', openingBalance: 0 },
        { id: 's2', name: 'مؤسسة الفجر للاستيراد', phone: '01522233344', address: 'بورسعيد', openingBalance: 1000 }
      ],
      sales: [
        {
          id: 'sal1', invoiceNo: '1001', date: d2, customerId: 'c1',
          items: [{ productId: 'p1', name: 'تيشيرت قطن كلاسيك', qty: 5, price: 280, unitCost: 180, total: 1400 }],
          subtotal: 1400, discount: 0, total: 1400, paid: 1000, remaining: 400, cogs: 900, profit: 500, note: 'دفعة أولى والباقي خلال أسبوع'
        },
        {
          id: 'sal2', invoiceNo: '1002', date: d1, customerId: 'c2',
          items: [
            { productId: 'p2', name: 'بنطلون جينز سليم', qty: 2, price: 480, unitCost: 320, total: 960 },
            { productId: 'p4', name: 'حذاء رياضي كاجوال', qty: 1, price: 620, unitCost: 400, total: 620 }
          ],
          subtotal: 1580, discount: 80, total: 1500, paid: 1500, remaining: 0, cogs: 1040, profit: 460, note: 'سداد نقدي بالكامل'
        }
      ],
      purchases: [
        {
          id: 'pur1', invoiceNo: '2001', date: d5, supplierId: 's1',
          items: [
            { productId: 'p1', name: 'تيشيرت قطن كلاسيك', qty: 40, price: 180, total: 7200 },
            { productId: 'p2', name: 'بنطلون جينز سليم', qty: 20, price: 320, total: 6400 }
          ],
          total: 13600, paid: 10000, remaining: 3600, note: 'توريد أول دفعة'
        },
        {
          id: 'pur2', invoiceNo: '2002', date: d5, supplierId: 's2',
          items: [
            { productId: 'p3', name: 'جاكيت شتوي مبطن', qty: 4, price: 550, total: 2200 },
            { productId: 'p4', name: 'حذاء رياضي كاجوال', qty: 15, price: 400, total: 6000 },
            { productId: 'p5', name: 'حقيبة ظهر عملية', qty: 3, price: 240, total: 720 }
          ],
          total: 8920, paid: 8920, remaining: 0, note: 'سداد فوري'
        }
      ],
      returns: [],
      expenses: [
        { id: 'ex1', date: d2, category: 'شحن', amount: 180, paymentMethod: 'نقدي', description: 'شحن طلبات للعملاء' },
        { id: 'ex2', date: d1, category: 'تغليف', amount: 120, paymentMethod: 'نقدي', description: 'أكياس وكراتين تغليف' }
      ],
      cashTransactions: [
        { id: 'ch1', date: d5, type: 'capital_in', direction: 'in', amount: 30000, partyId: null, refId: null, description: 'رأس مال افتتاحي للمشروع' },
        { id: 'ch2', date: d5, type: 'purchase_payment', direction: 'out', amount: 10000, partyId: 's1', refId: 'pur1', description: 'دفعة فاتورة شراء #2001' },
        { id: 'ch3', date: d5, type: 'purchase_payment', direction: 'out', amount: 8920, partyId: 's2', refId: 'pur2', description: 'دفعة فاتورة شراء #2002' },
        { id: 'ch4', date: d2, type: 'sale_payment', direction: 'in', amount: 1000, partyId: 'c1', refId: 'sal1', description: 'دفعة فاتورة بيع #1001' },
        { id: 'ch5', date: d2, type: 'expense', direction: 'out', amount: 180, partyId: null, refId: 'ex1', description: 'مصروف: شحن - شحن طلبات للعملاء' },
        { id: 'ch6', date: d1, type: 'sale_payment', direction: 'in', amount: 1500, partyId: 'c2', refId: 'sal2', description: 'دفعة فاتورة بيع #1002' },
        { id: 'ch7', date: d1, type: 'expense', direction: 'out', amount: 120, partyId: null, refId: 'ex2', description: 'مصروف: تغليف - أكياس وكراتين تغليف' }
      ],
      counters: {
        sale: 1003,
        purchase: 2003,
        return: 3001
      }
    };
  }

  function load() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && typeof parsed === 'object' && Array.isArray(parsed.products)) {
          memoryFallback = parsed;
          return parsed;
        }
      }
    } catch (e) {}
    if (!memoryFallback) {
      memoryFallback = createSampleDB();
      save(memoryFallback);
    }
    return memoryFallback;
  }

  function save(db) {
    memoryFallback = db;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(db));
    } catch (e) {}
  }

  function getDB() {
    return memoryFallback || load();
  }

  function resetEmpty() {
    const db = createEmptyDB();
    save(db);
    return db;
  }

  function resetSample() {
    const db = createSampleDB();
    save(db);
    return db;
  }

  window.SahabaDB = {
    getDB,
    save,
    load,
    resetEmpty,
    resetSample,
    createEmptyDB
  };
})();
