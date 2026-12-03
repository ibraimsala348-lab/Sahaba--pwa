(function () {
  const { toast } = window.SahabaHelpers;

  function exportJSON() {
    const db = window.SahabaDB.getDB();
    const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sahaba-backup-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    toast('تم تصدير النسخة الاحتياطية بنجاح');
  }

  function importJSONFile(file, onDone) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = function (e) {
      try {
        const parsed = JSON.parse(e.target.result);
        if (!parsed || !Array.isArray(parsed.products) || !Array.isArray(parsed.cashTransactions)) {
          toast('ملف النسخة الاحتياطية غير صالح', 'error');
          return;
        }
        window.SahabaDB.save(parsed);
        toast('تم استيراد البيانات واستعادتها بنجاح');
        if (onDone) onDone();
      } catch (err) {
        toast('تعذر قراءة ملف JSON', 'error');
      }
    };
    reader.readAsText(file);
  }

  window.SahabaBackup = {
    exportJSON,
    importJSONFile
  };
})();
