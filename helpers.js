(function () {
  function uid(prefix = 'id') {
    return prefix + '_' + Date.now().toString(36) + '_' + Math.random().toString(36).slice(2, 6);
  }

  function today() {
    return new Date().toISOString().slice(0, 10);
  }

  function num(val) {
    const n = Number(val);
    return Number.isFinite(n) ? n : 0;
  }

  function round2(val) {
    return Math.round((num(val) + Number.EPSILON) * 100) / 100;
  }

  function money(val, currency) {
    const cur = currency || (window.SahabaDB.getDB().settings.currency || 'ج.م');
    const formatted = round2(val).toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return `${formatted} ${cur}`;
  }

  function esc(str) {
    return String(str == null ? '' : str)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function toast(msg, type = 'success') {
    const box = document.getElementById('toastContainer');
    if (!box) return;
    const el = document.createElement('div');
    el.className = `toast ${type}`;
    el.textContent = msg;
    box.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3200);
  }

  function openModal(title, bodyHTML, footerHTML = '') {
    const backdrop = document.getElementById('modalBackdrop');
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHTML;
    document.getElementById('modalFooter').innerHTML = footerHTML;
    backdrop.classList.add('open');
  }

  function closeModal() {
    const backdrop = document.getElementById('modalBackdrop');
    backdrop.classList.remove('open');
    document.getElementById('modalBody').innerHTML = '';
    document.getElementById('modalFooter').innerHTML = '';
  }

  function isDateInPeriod(dateStr, period) {
    if (!period || period === 'all') return true;
    if (!dateStr) return false;
    const target = new Date(dateStr + 'T00:00:00');
    const now = new Date();
    const todayDate = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (period === 'today') {
      return target.getTime() === todayDate.getTime();
    }
    if (period === 'week') {
      const weekAgo = new Date(todayDate);
      weekAgo.setDate(weekAgo.getDate() - 6);
      return target >= weekAgo && target <= todayDate;
    }
    if (period === 'month') {
      return target.getFullYear() === todayDate.getFullYear() && target.getMonth() === todayDate.getMonth();
    }
    return true;
  }

  const CASH_TYPE_LABELS = {
    capital_in: 'رأس مال مضاف',
    sale_payment: 'دفعة فاتورة بيع',
    customer_collection: 'تحصيل من عميل',
    other_income: 'إيرادات أخرى',
    supplier_refund: 'استلام مستحقات من مورد',
    purchase_payment: 'دفعة فاتورة شراء',
    supplier_payment: 'سداد لمورد',
    expense: 'مصروفات',
    owner_draw: 'مسحوبات شخصية',
    customer_refund: 'رد أموال لعميل'
  };

  const MOVEMENT_LABELS = {
    initial: 'رصيد افتتاحي',
    purchase: 'شراء',
    sale: 'بيع',
    sale_return: 'مرتجع عميل',
    purchase_return: 'مرتجع لمورد',
    adjustment: 'تسوية / جرد'
  };

  window.SahabaHelpers = {
    uid, today, num, round2, money, esc, toast, openModal, closeModal, isDateInPeriod,
    CASH_TYPE_LABELS, MOVEMENT_LABELS
  };
})();
