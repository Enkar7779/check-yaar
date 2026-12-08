/**
 * LocalStorage Persistence & JSON Export/Import for Chek-yar
 * Storage Key: "chekyar_save_v1"
 */
(function (global) {
  'use strict';

  const STORAGE_KEY = 'chekyar_save_v1';
  const FREE_ITEM_LIMIT = 3;

  function getDefaultState() {
    return {
      loans: [],
      checks: [],
      isPremium: false,
      extraItemsUnlocked: 0,
      settings: {
        notificationsEnabled: true,
        remindThreeDaysBefore: true,
        remindOnDueDay: true,
      },
    };
  }

  function sanitizeLoan(raw) {
    const totalInstallments = Math.max(1, Math.min(360, parseInt(raw.totalInstallments, 10) || 12));
    let paidIndices = Array.isArray(raw.paidIndices)
      ? raw.paidIndices
          .map((n) => parseInt(n, 10))
          .filter((n) => Number.isInteger(n) && n >= 0 && n < totalInstallments)
      : null;

    let paidCount = Math.max(0, Math.min(totalInstallments, parseInt(raw.paidCount, 10) || 0));
    if (!paidIndices) {
      paidIndices = Array.from({ length: paidCount }, (_, i) => i);
    } else {
      paidIndices = Array.from(new Set(paidIndices)).sort((a, b) => a - b);
      paidCount = paidIndices.length;
    }

    return {
      id: String(raw.id || `loan_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      title: String(raw.title || 'وام بدون عنوان').trim(),
      bank: String(raw.bank || 'بانک').trim(),
      totalAmount: Math.max(0, Number(raw.totalAmount) || 0),
      totalInstallments,
      installmentAmount: Math.max(0, Number(raw.installmentAmount) || 0),
      paidCount,
      paidIndices,
      dueDay: Math.max(1, Math.min(31, parseInt(raw.dueDay, 10) || 1)),
      startYear: raw.startYear ? parseInt(raw.startYear, 10) : undefined,
      startMonth: raw.startMonth ? parseInt(raw.startMonth, 10) : undefined,
    };
  }

  function sanitizeCheck(raw) {
    const validTypes = ['received', 'paid'];
    const validStatuses = ['pending', 'cashed', 'returned'];
    return {
      id: String(raw.id || `chk_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`),
      title: String(raw.title || 'چک بدون عنوان').trim(),
      bank: String(raw.bank || 'بانک').trim(),
      amount: Math.max(0, Number(raw.amount) || 0),
      dueDate: String(raw.dueDate || '1405/01/01'),
      type: validTypes.includes(raw.type) ? raw.type : 'paid',
      status: validStatuses.includes(raw.status) ? raw.status : 'pending',
    };
  }

  function sanitizeState(raw) {
    const def = getDefaultState();
    if (!raw || typeof raw !== 'object') return def;

    return {
      loans: Array.isArray(raw.loans) ? raw.loans.map(sanitizeLoan) : [],
      checks: Array.isArray(raw.checks) ? raw.checks.map(sanitizeCheck) : [],
      isPremium: Boolean(raw.isPremium),
      extraItemsUnlocked: Math.max(0, parseInt(raw.extraItemsUnlocked, 10) || 0),
      settings: {
        notificationsEnabled:
          raw.settings && typeof raw.settings.notificationsEnabled === 'boolean'
            ? raw.settings.notificationsEnabled
            : true,
        remindThreeDaysBefore:
          raw.settings && typeof raw.settings.remindThreeDaysBefore === 'boolean'
            ? raw.settings.remindThreeDaysBefore
            : true,
        remindOnDueDay:
          raw.settings && typeof raw.settings.remindOnDueDay === 'boolean'
            ? raw.settings.remindOnDueDay
            : true,
      },
    };
  }

  function loadState() {
    try {
      const raw = global.localStorage.getItem(STORAGE_KEY);
      if (!raw) return getDefaultState();
      return sanitizeState(JSON.parse(raw));
    } catch (e) {
      console.error('Failed to load state from localStorage:', e);
      return getDefaultState();
    }
  }

  function saveState(state) {
    try {
      const clean = sanitizeState(state);
      global.localStorage.setItem(STORAGE_KEY, JSON.stringify(clean));
      return clean;
    } catch (e) {
      console.error('Failed to save state to localStorage:', e);
      return state;
    }
  }

  function getActiveItemCount(state) {
    const activeLoans = state.loans.filter((l) => l.paidCount < l.totalInstallments).length;
    const activeChecks = state.checks.filter((c) => c.status === 'pending').length;
    return activeLoans + activeChecks;
  }

  function getMaxAllowedItems(state) {
    if (state.isPremium) return Infinity;
    return FREE_ITEM_LIMIT + (Number(state.extraItemsUnlocked) || 0);
  }

  function canAddNewItem(state) {
    if (state.isPremium) return true;
    return getActiveItemCount(state) < getMaxAllowedItems(state);
  }

  function addLoan(state, loanInput) {
    const newLoan = sanitizeLoan({
      ...loanInput,
      id: `loan_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      paidCount: 0,
      paidIndices: [],
    });
    state.loans.unshift(newLoan);
    return saveState(state);
  }

  function toggleLoanInstallment(state, loanId, installmentIndex) {
    const loan = state.loans.find((l) => l.id === loanId);
    if (!loan) return state;

    const indices = new Set(Array.isArray(loan.paidIndices) ? loan.paidIndices : []);
    if (indices.has(installmentIndex)) {
      indices.delete(installmentIndex);
    } else {
      indices.add(installmentIndex);
    }
    loan.paidIndices = Array.from(indices).sort((a, b) => a - b);
    loan.paidCount = loan.paidIndices.length;
    return saveState(state);
  }

  function deleteLoan(state, loanId) {
    state.loans = state.loans.filter((l) => l.id !== loanId);
    return saveState(state);
  }

  function addCheck(state, checkInput) {
    const newCheck = sanitizeCheck({
      ...checkInput,
      id: `chk_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      status: 'pending',
    });
    state.checks.unshift(newCheck);
    return saveState(state);
  }

  function updateCheckStatus(state, checkId, newStatus) {
    const check = state.checks.find((c) => c.id === checkId);
    if (!check) return state;
    check.status = ['pending', 'cashed', 'returned'].includes(newStatus) ? newStatus : 'pending';
    return saveState(state);
  }

  function deleteCheck(state, checkId) {
    state.checks = state.checks.filter((c) => c.id !== checkId);
    return saveState(state);
  }

  function exportToJSON(state) {
    const clean = sanitizeState(state);
    const payload = JSON.stringify(clean, null, 2);
    const blob = new Blob([payload], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const today = global.DateUtils ? global.DateUtils.getTodayJalali().str.replace(/\//g, '-') : 'backup';
    a.href = url;
    a.download = `chekyar-backup-${today}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  function importFromJSONText(jsonText) {
    const parsed = JSON.parse(jsonText);
    if (!parsed || typeof parsed !== 'object' || (!Array.isArray(parsed.loans) && !Array.isArray(parsed.checks))) {
      throw new Error('ساختار فایل پشتیبان نامعتبر است.');
    }
    const clean = sanitizeState(parsed);
    return saveState(clean);
  }

  global.ChekYarDB = {
    STORAGE_KEY,
    FREE_ITEM_LIMIT,
    loadState,
    saveState,
    getActiveItemCount,
    getMaxAllowedItems,
    canAddNewItem,
    addLoan,
    toggleLoanInstallment,
    deleteLoan,
    addCheck,
    updateCheckStatus,
    deleteCheck,
    exportToJSON,
    importFromJSONText,
  };
})(window);
