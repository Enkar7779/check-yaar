/**
 * Chek-yar (چک‌یار) Main Application Logic
 * Plain Vanilla JS — Zero Frameworks
 */
(function (global) {
  'use strict';

  const DB = global.ChekYarDB;
  const DU = global.DateUtils;

  let state = DB.loadState();
  let currentTab = 'dashboard';
  let checkFilter = 'all'; // 'all' | 'paid' | 'received'
  let activeLoanId = null;
  let activeCheckId = null;
  let pendingAddTarget = null; // 'chooser' | 'check' | 'loan'
  let installmentAmountManual = false;
  let toastTimer = null;

  // Jalali Date Picker state
  const todayJ = DU.getTodayJalali();
  const pickerState = {
    viewYear: todayJ.jy,
    viewMonth: todayJ.jm,
    selectedDate: todayJ.str,
  };

  // ==================== Helpers ====================
  function $(id) {
    return document.getElementById(id);
  }

  function escapeHtml(str) {
    return String(str || '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function showToast(message) {
    const el = $('app-toast');
    if (!el) return;
    el.textContent = message;
    el.classList.add('show');
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      el.classList.remove('show');
    }, 2800);
  }

  function parseNumericInput(val) {
    const clean = DU.toEnglishDigits(String(val || '')).replace(/[^0-9]/g, '');
    return clean ? parseInt(clean, 10) : 0;
  }

  function formatInputAsPersianNumber(inputEl) {
    const digits = DU.toEnglishDigits(inputEl.value).replace(/[^0-9]/g, '');
    if (!digits) {
      inputEl.value = '';
      return;
    }
    inputEl.value = DU.formatNumber(parseInt(digits, 10));
  }

  // ==================== Modal Management ====================
  function openModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.add('open');
  }

  function closeModal(id) {
    const el = $(id);
    if (!el) return;
    el.classList.remove('open');
  }

  function closeAllModals() {
    document.querySelectorAll('.modal-backdrop.open').forEach((m) => m.classList.remove('open'));
  }

  // ==================== Tab Routing ====================
  function switchTab(tabName) {
    currentTab = tabName;

    document.querySelectorAll('.tab-screen').forEach((sec) => {
      sec.classList.toggle('active', sec.id === `tab-${tabName}`);
    });

    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-nav') === tabName);
    });

    renderCurrentScreen();
  }

  // ==================== Upcoming Alerts Builder ====================
  function getUpcomingAlerts() {
    const alerts = [];

    // Pending checks due within 7 days (or overdue)
    state.checks.forEach((chk) => {
      if (chk.status !== 'pending') return;
      const diff = DU.diffDaysFromToday(chk.dueDate);
      if (diff <= 7) {
        alerts.push({
          kind: 'check',
          id: chk.id,
          title: chk.title,
          bank: chk.bank,
          amount: chk.amount,
          dueDate: chk.dueDate,
          daysDiff: diff,
          subtitle: `${chk.type === 'paid' ? 'چک پرداختی' : 'چک دریافتی'} · ${chk.bank}`,
        });
      }
    });

    // Next unpaid installment for each active loan if due within 7 days (or overdue)
    state.loans.forEach((loan) => {
      if (loan.paidCount >= loan.totalInstallments) return;
      const installments = DU.getLoanInstallments(loan);
      const nextUnpaid = installments.find((inst) => !inst.isPaid);
      if (nextUnpaid && nextUnpaid.daysDiff <= 7) {
        alerts.push({
          kind: 'loan',
          id: loan.id,
          title: `${loan.title} (قسط ${DU.toPersianDigits(nextUnpaid.number)})`,
          bank: loan.bank,
          amount: loan.installmentAmount,
          dueDate: nextUnpaid.dueDate,
          daysDiff: nextUnpaid.daysDiff,
          subtitle: `وام ${loan.bank} · ${DU.formatJalaliNumeric(nextUnpaid.dueDate)}`,
        });
      }
    });

    alerts.sort((a, b) => a.daysDiff - b.daysDiff);
    return alerts;
  }

  // ==================== Render: Header ====================
  function renderHeader() {
    const today = DU.getTodayJalali();
    $('header-today-date').textContent = DU.formatJalaliDisplay(today.str, true);

    const badge = $('header-alert-badge');
    const alerts = getUpcomingAlerts();
    if (state.settings.notificationsEnabled && alerts.length > 0) {
      badge.textContent = DU.toPersianDigits(alerts.length);
      badge.classList.remove('hidden');
    } else {
      badge.classList.add('hidden');
    }
  }

  // ==================== Render: Dashboard ====================
  function renderDashboard() {
    let loansDebt = 0;
    let activeLoansCount = 0;
    state.loans.forEach((loan) => {
      const remainingInstallments = Math.max(0, loan.totalInstallments - loan.paidCount);
      if (remainingInstallments > 0) {
        activeLoansCount += 1;
        loansDebt += remainingInstallments * loan.installmentAmount;
      }
    });

    let paidChecksDebt = 0;
    let receivablesTotal = 0;
    let pendingChecksCount = 0;
    state.checks.forEach((chk) => {
      if (chk.status === 'pending') {
        pendingChecksCount += 1;
        if (chk.type === 'paid') {
          paidChecksDebt += chk.amount;
        } else {
          receivablesTotal += chk.amount;
        }
      }
    });

    const totalActiveDebt = loansDebt + paidChecksDebt;

    $('dash-total-debt').textContent = DU.formatNumber(totalActiveDebt);
    $('dash-loans-debt').textContent = DU.formatToman(loansDebt);
    $('dash-checks-debt').textContent = DU.formatToman(paidChecksDebt);
    $('dash-receivables').textContent = DU.formatToman(receivablesTotal);
    $('dash-active-loans-count').textContent = DU.toPersianDigits(activeLoansCount);
    $('dash-pending-checks-count').textContent = DU.toPersianDigits(pendingChecksCount);

    // Ad banner visibility
    const adBanner = $('ad-banner');
    if (adBanner) {
      adBanner.classList.toggle('hidden', Boolean(state.isPremium));
    }

    // Upcoming alerts (next 7 days)
    const container = $('dash-alerts-container');
    const alerts = getUpcomingAlerts();
    $('dash-alerts-count').textContent =
      alerts.length > 0 ? `${DU.toPersianDigits(alerts.length)} مورد` : '';

    if (state.loans.length === 0 && state.checks.length === 0) {
      container.innerHTML = `
        <div class="empty-state">
          <div class="empty-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="3" y="4" width="18" height="18" rx="3" />
              <path d="M16 2v4M8 2v4M3 10h18" />
            </svg>
          </div>
          <h3 class="empty-title">هنوز چک یا وامی ثبت نکرده‌اید</h3>
          <p class="empty-desc">برای شروع، اولین چک یا وام خود را ثبت کنید تا سررسیدها اینجا نمایش داده شوند.</p>
          <div class="empty-actions">
            <button type="button" class="btn btn-primary" id="btn-empty-add">افزودن اولین مورد</button>
            <button type="button" class="btn btn-outline" id="btn-empty-sample">بارگذاری داده نمونه</button>
          </div>
        </div>
      `;
      $('btn-empty-add').addEventListener('click', () => handleAddTrigger('chooser'));
      $('btn-empty-sample').addEventListener('click', loadSampleData);
      return;
    }

    if (!state.settings.notificationsEnabled) {
      container.innerHTML = `
        <div class="card">
          <p class="empty-desc" style="margin:0; text-align:center">
            نمایش یادآورها در تنظیمات غیرفعال شده است.
          </p>
        </div>
      `;
      return;
    }

    if (alerts.length === 0) {
      container.innerHTML = `
        <div class="card">
          <p class="empty-desc" style="margin:0; text-align:center">
            در ۷ روز آینده هیچ چک یا قسط سررسیدی ندارید.
          </p>
        </div>
      `;
      return;
    }

    const rowsHtml = alerts
      .map((item) => {
        const isUrgent = item.daysDiff <= 1;
        const iconClass = isUrgent ? 'urgent' : item.daysDiff <= 3 ? 'upcoming' : 'safe';
        const dueTextClass = isUrgent ? 'status-text-coral' : item.daysDiff <= 3 ? 'status-text-amber' : 'status-text-teal';
        return `
          <button type="button" class="alert-row" data-alert-kind="${item.kind}" data-alert-id="${escapeHtml(item.id)}">
            <span class="alert-icon ${iconClass}" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
                <circle cx="12" cy="12" r="9" />
                <path d="M12 7v5l3 2" />
              </svg>
            </span>
            <div class="alert-body">
              <div class="alert-title">${escapeHtml(item.title)}</div>
              <div class="alert-sub">${escapeHtml(item.subtitle)} · ${DU.formatJalaliNumeric(item.dueDate)}</div>
            </div>
            <div class="alert-right">
              <span class="alert-amount tabular-nums">${DU.formatToman(item.amount)}</span>
              <span class="alert-due ${dueTextClass} tabular-nums">${DU.formatDaysRemaining(item.daysDiff)}</span>
            </div>
          </button>
        `;
      })
      .join('');

    container.innerHTML = `<div class="card">${rowsHtml}</div>`;
    container.querySelectorAll('.alert-row').forEach((row) => {
      row.addEventListener('click', () => {
        const kind = row.getAttribute('data-alert-kind');
        const id = row.getAttribute('data-alert-id');
        if (kind === 'check') openCheckDetail(id);
        if (kind === 'loan') openLoanDetail(id);
      });
    });
  }

  // ==================== Render: Checks Screen ====================
  function renderChecks() {
    const filtered = state.checks.filter((c) => {
      if (checkFilter === 'all') return true;
      return c.type === checkFilter;
    });

    const pendingCount = filtered.filter((c) => c.status === 'pending').length;
    $('checks-summary-meta').textContent = `${DU.toPersianDigits(filtered.length)} چک · ${DU.toPersianDigits(pendingCount)} در انتظار`;

    const container = $('checks-list-container');
    if (filtered.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <div class="empty-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <rect x="2" y="5" width="20" height="14" rx="2" />
              <path d="M2 10h20" />
            </svg>
          </div>
          <h3 class="empty-title">چکی در این بخش وجود ندارد</h3>
          <p class="empty-desc">با دکمه + می‌توانید چک‌های دریافتی یا پرداختی جدید ثبت کنید.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-check-add">ثبت چک جدید</button>
        </div>
      `;
      $('btn-empty-check-add').addEventListener('click', () => handleAddTrigger('check'));
      return;
    }

    // Sort: pending first by earliest dueDate, then cashed/returned
    const sorted = [...filtered].sort((a, b) => {
      if (a.status === 'pending' && b.status !== 'pending') return -1;
      if (a.status !== 'pending' && b.status === 'pending') return 1;
      return DU.diffDaysFromToday(a.dueDate) - DU.diffDaysFromToday(b.dueDate);
    });

    container.innerHTML = sorted
      .map((chk) => {
        const diff = DU.diffDaysFromToday(chk.dueDate);
        const typeLabel = chk.type === 'paid' ? 'پرداختی' : 'دریافتی';
        let statusLabel = 'در انتظار';
        let statusClass = diff <= 1 ? 'status-text-coral' : 'status-text-amber';
        if (chk.status === 'cashed') {
          statusLabel = 'پاس شد';
          statusClass = 'status-text-teal';
        } else if (chk.status === 'returned') {
          statusLabel = 'برگشتی';
          statusClass = 'status-text-coral';
        }

        const timeLabel =
          chk.status === 'pending' ? DU.formatDaysRemaining(diff) : DU.formatJalaliDisplay(chk.dueDate);

        return `
          <button type="button" class="item-card" data-check-id="${escapeHtml(chk.id)}">
            <div class="item-card-top">
              <h3 class="item-title">${escapeHtml(chk.title)}</h3>
              <span class="item-amount tabular-nums">${DU.formatToman(chk.amount)}</span>
            </div>
            <div class="item-meta-line">
              <span>${typeLabel}</span>
              <span class="meta-sep">·</span>
              <span>بانک ${escapeHtml(chk.bank)}</span>
              <span class="meta-sep">·</span>
              <span class="tabular-nums">${DU.formatJalaliNumeric(chk.dueDate)}</span>
            </div>
            <div class="item-meta-line" style="justify-content: space-between; width: 100%">
              <span class="${statusClass}">${statusLabel}</span>
              <span class="tabular-nums ${chk.status === 'pending' && diff < 0 ? 'status-text-coral' : ''}">${timeLabel}</span>
            </div>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.item-card').forEach((card) => {
      card.addEventListener('click', () => {
        openCheckDetail(card.getAttribute('data-check-id'));
      });
    });
  }

  // ==================== Render: Loans Screen ====================
  function renderLoans() {
    const activeCount = state.loans.filter((l) => l.paidCount < l.totalInstallments).length;
    $('loans-summary-meta').textContent = `${DU.toPersianDigits(state.loans.length)} وام · ${DU.toPersianDigits(activeCount)} فعال`;

    const container = $('loans-list-container');
    if (state.loans.length === 0) {
      container.innerHTML = `
        <div class="empty-state" style="grid-column: 1 / -1">
          <div class="empty-icon" aria-hidden="true">
            <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <path d="M3 21h18" />
              <path d="M5 21V7l7-4 7 4v14" />
            </svg>
          </div>
          <h3 class="empty-title">هنوز وامی ثبت نشده است</h3>
          <p class="empty-desc">وام‌های بانکی خود را اضافه کنید تا اقساط و پیشرفت بازپرداخت محاسبه شود.</p>
          <button type="button" class="btn btn-primary" id="btn-empty-loan-add">ثبت وام جدید</button>
        </div>
      `;
      $('btn-empty-loan-add').addEventListener('click', () => handleAddTrigger('loan'));
      return;
    }

    container.innerHTML = state.loans
      .map((loan) => {
        const pct = Math.min(100, Math.round((loan.paidCount / loan.totalInstallments) * 100));
        const remainingInstallments = Math.max(0, loan.totalInstallments - loan.paidCount);
        const remainingAmount = remainingInstallments * loan.installmentAmount;
        const isCompleted = remainingInstallments === 0;

        return `
          <button type="button" class="item-card" data-loan-id="${escapeHtml(loan.id)}">
            <div class="item-card-top">
              <h3 class="item-title">${escapeHtml(loan.title)}</h3>
              <span class="item-amount tabular-nums">${DU.formatToman(loan.installmentAmount)} <small style="font-weight:500;color:var(--navy-muted)">/ ماه</small></span>
            </div>

            <div class="item-meta-line">
              <span>${escapeHtml(loan.bank)}</span>
              <span class="meta-sep">·</span>
              <span class="tabular-nums">سررسید ${DU.toPersianDigits(loan.dueDay)} هر ماه</span>
              <span class="meta-sep">·</span>
              <span class="${isCompleted ? 'status-text-teal' : 'status-text-muted'}">
                ${isCompleted ? 'تسویه شده' : `مانده: ${DU.formatToman(remainingAmount)}`}
              </span>
            </div>

            <div class="progress-wrap">
              <div class="progress-meta tabular-nums">
                <span>${DU.toPersianDigits(loan.paidCount)} از ${DU.toPersianDigits(loan.totalInstallments)} قسط پرداخت شده</span>
                <span>${DU.toPersianDigits(pct)}٪</span>
              </div>
              <div class="progress-track">
                <div class="progress-fill" style="width: ${pct}%"></div>
              </div>
            </div>
          </button>
        `;
      })
      .join('');

    container.querySelectorAll('.item-card').forEach((card) => {
      card.addEventListener('click', () => {
        openLoanDetail(card.getAttribute('data-loan-id'));
      });
    });
  }

  // ==================== Render: Settings Screen ====================
  function renderSettings() {
    const premCard = $('settings-premium-card');
    const premTitle = $('premium-card-title');
    const premDesc = $('premium-card-desc');
    const premBtn = $('btn-settings-upgrade');

    const activeCount = DB.getActiveItemCount(state);
    const maxAllowed = DB.getMaxAllowedItems(state);

    if (state.isPremium) {
      premCard.classList.add('is-active');
      premTitle.textContent = 'نسخه پریمیوم فعال است';
      premDesc.textContent = `ثبت نامحدود چک و وام بدون تبلیغات · هم‌اکنون ${DU.toPersianDigits(activeCount)} مورد فعال دارید.`;
      premBtn.classList.add('hidden');
    } else {
      premCard.classList.remove('is-active');
      premTitle.textContent = 'نسخه رایگان چک‌یار';
      premDesc.textContent = `${DU.toPersianDigits(activeCount)} از ${DU.toPersianDigits(maxAllowed)} مورد فعال استفاده شده است. با ارتقا به نسخه پریمیوم، محدودیت حذف می‌شود.`;
      premBtn.classList.remove('hidden');
    }

    $('toggle-notifications').checked = Boolean(state.settings.notificationsEnabled);
    $('toggle-remind-3days').checked = Boolean(state.settings.remindThreeDaysBefore);
    $('toggle-remind-dueday').checked = Boolean(state.settings.remindOnDueDay);
  }

  function renderCurrentScreen() {
    renderHeader();
    if (currentTab === 'dashboard') renderDashboard();
    if (currentTab === 'checks') renderChecks();
    if (currentTab === 'loans') renderLoans();
    if (currentTab === 'settings') renderSettings();
  }

  // ==================== Free Limit & Add Flow ====================
  function handleAddTrigger(target) {
    if (!DB.canAddNewItem(state)) {
      pendingAddTarget = target;
      openModal('modal-limit');
      return;
    }

    if (target === 'check') {
      openAddCheckForm();
    } else if (target === 'loan') {
      openAddLoanForm();
    } else {
      openModal('modal-chooser');
    }
  }

  function openAddCheckForm() {
    $('form-add-check').reset();
    $('check-type-input').value = 'paid';
    document.querySelectorAll('[data-check-type-opt]').forEach((btn) => {
      btn.classList.toggle('active', btn.getAttribute('data-check-type-opt') === 'paid');
    });

    const today = DU.getTodayJalali();
    pickerState.viewYear = today.jy;
    pickerState.viewMonth = today.jm;
    pickerState.selectedDate = today.str;
    $('check-due-date').value = today.str;
    $('check-date-display').textContent = DU.formatJalaliDisplay(today.str, true);
    $('check-form-error').classList.add('hidden');
    openModal('modal-add-check');
  }

  function openAddLoanForm() {
    $('form-add-loan').reset();
    installmentAmountManual = false;
    const today = DU.getTodayJalali();
    $('loan-due-day').value = String(today.jd);
    $('loan-start-month').value = String(today.jm);
    $('loan-start-year').value = String(today.jy);
    $('loan-form-error').classList.add('hidden');
    openModal('modal-add-loan');
  }

  // ==================== Custom Persian Jalali Date Picker ====================
  function initDatePickerSelects() {
    const monthSelect = $('jalali-month-select');
    const yearSelect = $('jalali-year-select');

    monthSelect.innerHTML = DU.PERSIAN_MONTHS.map(
      (name, idx) => `<option value="${idx + 1}">${name}</option>`
    ).join('');

    const startY = todayJ.jy - 2;
    const endY = todayJ.jy + 10;
    let yearOpts = '';
    for (let y = startY; y <= endY; y++) {
      yearOpts += `<option value="${y}">${DU.toPersianDigits(y)}</option>`;
    }
    yearSelect.innerHTML = yearOpts;

    // Also populate loan due day & start month/year selects
    const dueDaySelect = $('loan-due-day');
    dueDaySelect.innerHTML = Array.from({ length: 31 }, (_, i) => {
      const d = i + 1;
      return `<option value="${d}">${DU.toPersianDigits(d)} هر ماه</option>`;
    }).join('');

    $('loan-start-month').innerHTML = DU.PERSIAN_MONTHS.map(
      (name, idx) => `<option value="${idx + 1}">${name}</option>`
    ).join('');
    $('loan-start-year').innerHTML = yearOpts;
  }

  function renderJalaliCalendar() {
    const { viewYear, viewMonth, selectedDate } = pickerState;
    $('jalali-month-select').value = String(viewMonth);
    $('jalali-year-select').value = String(viewYear);

    const daysInMonth = DU.getMonthLength(viewYear, viewMonth);
    const firstWeekday = DU.getJalaliWeekdayIndex(viewYear, viewMonth, 1); // 0=Sat..6=Fri
    const today = DU.getTodayJalali().str;

    let html = '';
    for (let i = 0; i < firstWeekday; i++) {
      html += '<span></span>';
    }

    for (let day = 1; day <= daysInMonth; day++) {
      const dateStr = DU.formatJalaliString(viewYear, viewMonth, day);
      const classes = ['jalali-day-btn', 'tabular-nums'];
      if (dateStr === today) classes.push('is-today');
      if (dateStr === selectedDate) classes.push('is-selected');
      html += `<button type="button" class="${classes.join(' ')}" data-jdate="${dateStr}">${DU.toPersianDigits(day)}</button>`;
    }

    const grid = $('jalali-days-grid');
    grid.innerHTML = html;
    $('jalali-selected-preview').textContent = DU.formatJalaliDisplay(selectedDate, false);

    grid.querySelectorAll('.jalali-day-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const picked = btn.getAttribute('data-jdate');
        pickerState.selectedDate = picked;
        $('check-due-date').value = picked;
        $('check-date-display').textContent = DU.formatJalaliDisplay(picked, true);
        closeModal('modal-jalali-picker');
      });
    });
  }

  function stepPickerMonth(delta) {
    let m = pickerState.viewMonth + delta;
    let y = pickerState.viewYear;
    if (m > 12) {
      m = 1;
      y += 1;
    } else if (m < 1) {
      m = 12;
      y -= 1;
    }
    pickerState.viewYear = y;
    pickerState.viewMonth = m;
    renderJalaliCalendar();
  }

  // ==================== Detail Modals ====================
  function openLoanDetail(loanId) {
    const loan = state.loans.find((l) => l.id === loanId);
    if (!loan) return;
    activeLoanId = loanId;

    $('loan-detail-title').textContent = loan.title;
    const installments = DU.getLoanInstallments(loan);
    const pct = Math.min(100, Math.round((loan.paidCount / loan.totalInstallments) * 100));
    const remainingAmount = Math.max(0, loan.totalInstallments - loan.paidCount) * loan.installmentAmount;

    const rowsHtml = installments
      .map(
        (inst) => `
          <div class="installment-row">
            <div class="installment-info">
              <span class="installment-num tabular-nums">قسط ${DU.toPersianDigits(inst.number)}</span>
              <span class="installment-date tabular-nums">${DU.formatJalaliDisplay(inst.dueDate)} (${DU.formatJalaliNumeric(inst.dueDate)})</span>
            </div>
            <button
              type="button"
              class="paid-toggle-btn ${inst.isPaid ? 'is-paid' : ''}"
              data-inst-index="${inst.index}"
              aria-pressed="${inst.isPaid ? 'true' : 'false'}"
            >
              ${inst.isPaid ? '✓ پرداخت شد' : 'پرداخت شد'}
            </button>
          </div>
        `
      )
      .join('');

    $('loan-detail-body').innerHTML = `
      <div class="detail-summary-box">
        <div class="detail-kv">
          <span class="detail-kv-label">بانک</span>
          <span class="detail-kv-val">${escapeHtml(loan.bank)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">مبلغ کل وام</span>
          <span class="detail-kv-val tabular-nums">${DU.formatToman(loan.totalAmount)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">مبلغ هر قسط</span>
          <span class="detail-kv-val tabular-nums">${DU.formatToman(loan.installmentAmount)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">بدهی باقی‌مانده</span>
          <span class="detail-kv-val tabular-nums">${DU.formatToman(remainingAmount)}</span>
        </div>
      </div>

      <div class="progress-wrap" style="margin-bottom: 16px">
        <div class="progress-meta tabular-nums">
          <span>پیشرفت پرداخت: ${DU.toPersianDigits(loan.paidCount)} از ${DU.toPersianDigits(loan.totalInstallments)} قسط</span>
          <span>${DU.toPersianDigits(pct)}٪</span>
        </div>
        <div class="progress-track">
          <div class="progress-fill" style="width: ${pct}%"></div>
        </div>
      </div>

      <div class="section-header" style="margin-bottom: 4px">
        <h4 class="section-title" style="font-size: 0.92rem">جدول اقساط</h4>
      </div>
      <div class="installments-list">${rowsHtml}</div>

      <div style="margin-top: 18px">
        <button id="btn-delete-loan" type="button" class="btn btn-danger-outline btn-full">حذف این وام</button>
        <div id="loan-delete-confirm" class="inline-confirm-box hidden">
          <span class="inline-confirm-text">این وام و اقساط آن حذف شوند؟</span>
          <div class="inline-confirm-actions">
            <button id="btn-confirm-del-loan" type="button" class="btn btn-danger-outline" style="flex:1">بله، حذف شود</button>
            <button id="btn-cancel-del-loan" type="button" class="btn btn-outline" style="flex:1">انصراف</button>
          </div>
        </div>
      </div>
    `;

    $('loan-detail-body').querySelectorAll('.paid-toggle-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = parseInt(btn.getAttribute('data-inst-index'), 10);
        state = DB.toggleLoanInstallment(state, activeLoanId, idx);
        openLoanDetail(activeLoanId);
        renderCurrentScreen();
      });
    });

    $('btn-delete-loan').addEventListener('click', () => {
      $('loan-delete-confirm').classList.remove('hidden');
    });
    $('btn-cancel-del-loan').addEventListener('click', () => {
      $('loan-delete-confirm').classList.add('hidden');
    });
    $('btn-confirm-del-loan').addEventListener('click', () => {
      state = DB.deleteLoan(state, activeLoanId);
      closeModal('modal-loan-detail');
      renderCurrentScreen();
      showToast('وام با موفقیت حذف شد.');
    });

    openModal('modal-loan-detail');
  }

  function openCheckDetail(checkId) {
    const chk = state.checks.find((c) => c.id === checkId);
    if (!chk) return;
    activeCheckId = checkId;

    $('check-detail-title').textContent = chk.title;
    const diff = DU.diffDaysFromToday(chk.dueDate);
    const diffClass = diff <= 1 ? 'status-text-coral' : diff <= 3 ? 'status-text-amber' : 'status-text-teal';

    $('check-detail-body').innerHTML = `
      <div class="detail-summary-box">
        <div class="detail-kv">
          <span class="detail-kv-label">نوع چک</span>
          <span class="detail-kv-val">${chk.type === 'paid' ? 'پرداختی (بدهی)' : 'دریافتی (طلب)'}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">بانک</span>
          <span class="detail-kv-val">${escapeHtml(chk.bank)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">مبلغ چک</span>
          <span class="detail-kv-val tabular-nums">${DU.formatToman(chk.amount)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">تاریخ سررسید</span>
          <span class="detail-kv-val tabular-nums">${DU.formatJalaliDisplay(chk.dueDate, true)}</span>
        </div>
        <div class="detail-kv">
          <span class="detail-kv-label">زمان باقی‌مانده</span>
          <span class="detail-kv-val tabular-nums ${chk.status === 'pending' ? diffClass : ''}">
            ${chk.status === 'pending' ? DU.formatDaysRemaining(diff) : chk.status === 'cashed' ? 'پاس شده' : 'برگشت خورده'}
          </span>
        </div>
      </div>

      <div class="field-group">
        <span class="field-label">تغییر وضعیت چک</span>
        <div class="status-options-grid">
          <button type="button" class="status-option-btn ${chk.status === 'pending' ? 'active-pending' : ''}" data-status="pending">در انتظار</button>
          <button type="button" class="status-option-btn ${chk.status === 'cashed' ? 'active-cashed' : ''}" data-status="cashed">پاس شد</button>
          <button type="button" class="status-option-btn ${chk.status === 'returned' ? 'active-returned' : ''}" data-status="returned">برگشتی</button>
        </div>
      </div>

      <div style="margin-top: 20px">
        <button id="btn-delete-check" type="button" class="btn btn-danger-outline btn-full">حذف این چک</button>
        <div id="check-delete-confirm" class="inline-confirm-box hidden">
          <span class="inline-confirm-text">آیا از حذف این چک مطمئن هستید؟</span>
          <div class="inline-confirm-actions">
            <button id="btn-confirm-del-check" type="button" class="btn btn-danger-outline" style="flex:1">بله، حذف شود</button>
            <button id="btn-cancel-del-check" type="button" class="btn btn-outline" style="flex:1">انصراف</button>
          </div>
        </div>
      </div>
    `;

    $('check-detail-body').querySelectorAll('.status-option-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const nextStatus = btn.getAttribute('data-status');
        state = DB.updateCheckStatus(state, activeCheckId, nextStatus);
        openCheckDetail(activeCheckId);
        renderCurrentScreen();
        showToast('وضعیت چک به‌روزرسانی شد.');
      });
    });

    $('btn-delete-check').addEventListener('click', () => {
      $('check-delete-confirm').classList.remove('hidden');
    });
    $('btn-cancel-del-check').addEventListener('click', () => {
      $('check-delete-confirm').classList.add('hidden');
    });
    $('btn-confirm-del-check').addEventListener('click', () => {
      state = DB.deleteCheck(state, activeCheckId);
      closeModal('modal-check-detail');
      renderCurrentScreen();
      showToast('چک حذف شد.');
    });

    openModal('modal-check-detail');
  }

  // ==================== Sample Data Loader ====================
  function loadSampleData() {
    const today = DU.getTodayJalali();
    const soonCheck = DU.addJalaliMonths(today.jy, today.jm, Math.min(today.jd + 3, 28), 0);

    state = DB.addLoan(state, {
      title: 'وام مسکن',
      bank: 'بانک مسکن',
      totalAmount: 180000000,
      totalInstallments: 24,
      installmentAmount: 7500000,
      dueDay: today.jd,
      startYear: today.jy,
      startMonth: today.jm,
    });

    state = DB.addCheck(state, {
      title: 'چک اجاره واحد تجاری',
      bank: 'بانک ملت',
      amount: 32000000,
      dueDate: soonCheck.str,
      type: 'paid',
    });

    renderCurrentScreen();
    showToast('۲ مورد نمونه اضافه شد.');
  }

  // ==================== Event Listeners Binding ====================
  function bindEvents() {
    // Bottom Navigation
    document.querySelectorAll('.nav-tab').forEach((btn) => {
      btn.addEventListener('click', () => {
        switchTab(btn.getAttribute('data-nav'));
      });
    });

    // Header Alert Icon -> jump to Dashboard alerts
    $('btn-header-alerts').addEventListener('click', () => {
      switchTab('dashboard');
      const alertsEl = $('dash-alerts-container');
      if (alertsEl) alertsEl.scrollIntoView({ behavior: 'smooth', block: 'start' });
    });

    // FAB (+)
    $('fab-add').addEventListener('click', () => {
      if (currentTab === 'checks') handleAddTrigger('check');
      else if (currentTab === 'loans') handleAddTrigger('loan');
      else handleAddTrigger('chooser');
    });

    // Chooser buttons
    $('btn-choose-check').addEventListener('click', () => {
      closeModal('modal-chooser');
      handleAddTrigger('check');
    });
    $('btn-choose-loan').addEventListener('click', () => {
      closeModal('modal-chooser');
      handleAddTrigger('loan');
    });

    // Close modals via X or backdrop click
    document.querySelectorAll('[data-close-modal]').forEach((btn) => {
      btn.addEventListener('click', () => {
        closeModal(btn.getAttribute('data-close-modal'));
      });
    });
    document.querySelectorAll('.modal-backdrop').forEach((backdrop) => {
      backdrop.addEventListener('click', (e) => {
        if (e.target === backdrop) {
          backdrop.classList.remove('open');
        }
      });
    });

    // Check Filter Tabs
    document.querySelectorAll('[data-check-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        checkFilter = btn.getAttribute('data-check-filter');
        document.querySelectorAll('[data-check-filter]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
        renderChecks();
      });
    });

    // Add Check Form: Type Selector
    document.querySelectorAll('[data-check-type-opt]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const val = btn.getAttribute('data-check-type-opt');
        $('check-type-input').value = val;
        document.querySelectorAll('[data-check-type-opt]').forEach((b) => {
          b.classList.toggle('active', b === btn);
        });
      });
    });

    // Amount auto-formatting
    $('check-amount').addEventListener('input', (e) => formatInputAsPersianNumber(e.target));
    $('loan-total-amount').addEventListener('input', (e) => {
      formatInputAsPersianNumber(e.target);
      maybeAutoCalcInstallment();
    });
    $('loan-installments-count').addEventListener('input', (e) => {
      const digits = DU.toEnglishDigits(e.target.value).replace(/[^0-9]/g, '');
      e.target.value = digits ? DU.toPersianDigits(digits) : '';
      maybeAutoCalcInstallment();
    });
    $('loan-installment-amount').addEventListener('input', (e) => {
      installmentAmountManual = true;
      formatInputAsPersianNumber(e.target);
    });

    function maybeAutoCalcInstallment() {
      if (installmentAmountManual) return;
      const total = parseNumericInput($('loan-total-amount').value);
      const count = parseNumericInput($('loan-installments-count').value);
      if (total > 0 && count > 0) {
        $('loan-installment-amount').value = DU.formatNumber(Math.round(total / count));
      }
    }

    // Check Date Trigger -> Custom Jalali Picker
    $('check-date-trigger').addEventListener('click', () => {
      const currentVal = $('check-due-date').value || DU.getTodayJalali().str;
      const parsed = DU.parseJalaliString(currentVal);
      if (parsed) {
        pickerState.viewYear = parsed.jy;
        pickerState.viewMonth = parsed.jm;
        pickerState.selectedDate = DU.formatJalaliString(parsed.jy, parsed.jm, parsed.jd);
      }
      renderJalaliCalendar();
      openModal('modal-jalali-picker');
    });

    // Jalali Picker Controls
    $('jalali-prev-month').addEventListener('click', () => stepPickerMonth(-1));
    $('jalali-next-month').addEventListener('click', () => stepPickerMonth(1));
    $('jalali-month-select').addEventListener('change', (e) => {
      pickerState.viewMonth = parseInt(e.target.value, 10);
      renderJalaliCalendar();
    });
    $('jalali-year-select').addEventListener('change', (e) => {
      pickerState.viewYear = parseInt(e.target.value, 10);
      renderJalaliCalendar();
    });
    $('jalali-pick-today').addEventListener('click', () => {
      const t = DU.getTodayJalali();
      pickerState.viewYear = t.jy;
      pickerState.viewMonth = t.jm;
      pickerState.selectedDate = t.str;
      $('check-due-date').value = t.str;
      $('check-date-display').textContent = DU.formatJalaliDisplay(t.str, true);
      renderJalaliCalendar();
    });

    // Submit Add Check Form
    $('form-add-check').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = $('check-form-error');
      errEl.classList.add('hidden');

      if (!DB.canAddNewItem(state)) {
        closeModal('modal-add-check');
        pendingAddTarget = 'check';
        openModal('modal-limit');
        return;
      }

      const title = $('check-title').value.trim();
      const bank = $('check-bank').value.trim();
      const amount = parseNumericInput($('check-amount').value);
      const dueDate = $('check-due-date').value;
      const type = $('check-type-input').value;

      if (!title || !bank || amount <= 0 || !dueDate) {
        errEl.textContent = 'لطفاً عنوان، نام بانک، مبلغ معتبر و تاریخ سررسید را وارد کنید.';
        errEl.classList.remove('hidden');
        return;
      }

      state = DB.addCheck(state, { title, bank, amount, dueDate, type });
      closeModal('modal-add-check');
      switchTab('checks');
      showToast('چک جدید با موفقیت ثبت شد.');
    });

    // Submit Add Loan Form
    $('form-add-loan').addEventListener('submit', (e) => {
      e.preventDefault();
      const errEl = $('loan-form-error');
      errEl.classList.add('hidden');

      if (!DB.canAddNewItem(state)) {
        closeModal('modal-add-loan');
        pendingAddTarget = 'loan';
        openModal('modal-limit');
        return;
      }

      const title = $('loan-title').value.trim();
      const bank = $('loan-bank').value.trim();
      const totalAmount = parseNumericInput($('loan-total-amount').value);
      const totalInstallments = parseNumericInput($('loan-installments-count').value);
      const installmentAmount = parseNumericInput($('loan-installment-amount').value);
      const dueDay = parseInt($('loan-due-day').value, 10) || 1;
      const startMonth = parseInt($('loan-start-month').value, 10) || todayJ.jm;
      const startYear = parseInt($('loan-start-year').value, 10) || todayJ.jy;

      if (!title || !bank || totalAmount <= 0 || totalInstallments <= 0 || installmentAmount <= 0) {
        errEl.textContent = 'لطفاً تمام فیلدهای وام و مبلغ اقساط را به‌درستی وارد کنید.';
        errEl.classList.remove('hidden');
        return;
      }

      if (totalInstallments > 360) {
        errEl.textContent = 'حداکثر تعداد اقساط ۳۶۰ ماه است.';
        errEl.classList.remove('hidden');
        return;
      }

      state = DB.addLoan(state, {
        title,
        bank,
        totalAmount,
        totalInstallments,
        installmentAmount,
        dueDay,
        startMonth,
        startYear,
      });

      closeModal('modal-add-loan');
      switchTab('loans');
      showToast('وام جدید و جدول اقساط ثبت شد.');
    });

    // Monetization Limit Modal Hooks
    $('btn-limit-watch-ad').addEventListener('click', async () => {
      const hooks = global.NativeHooks;
      if (!hooks || typeof hooks.showRewardedAd !== 'function') return;
      const result = await hooks.showRewardedAd('add_item');
      if (result && result.rewarded) {
        state.extraItemsUnlocked = (Number(state.extraItemsUnlocked) || 0) + 1;
        state = DB.saveState(state);
        closeModal('modal-limit');
        renderCurrentScreen();
        showToast('یک ظرفیت جدید باز شد!');
        if (pendingAddTarget) {
          const target = pendingAddTarget;
          pendingAddTarget = null;
          handleAddTrigger(target);
        }
      } else {
        showToast('پخش تبلیغ در این نسخه در دسترس نیست.');
      }
    });

    async function handlePurchasePremium() {
      const hooks = global.NativeHooks;
      if (!hooks || typeof hooks.purchasePremium !== 'function') return;
      const result = await hooks.purchasePremium('premium_unlimited');
      if (result && result.success) {
        state.isPremium = true;
        state = DB.saveState(state);
        closeModal('modal-limit');
        renderCurrentScreen();
        showToast('نسخه پریمیوم با موفقیت فعال شد!');
        if (pendingAddTarget) {
          const target = pendingAddTarget;
          pendingAddTarget = null;
          handleAddTrigger(target);
        }
      } else {
        showToast('پرداخت درون‌برنامه‌ای در نسخه وب فعال نیست.');
      }
    }

    $('btn-limit-buy-premium').addEventListener('click', handlePurchasePremium);
    $('btn-settings-upgrade').addEventListener('click', handlePurchasePremium);

    // Settings Toggles
    $('toggle-notifications').addEventListener('change', (e) => {
      state.settings.notificationsEnabled = e.target.checked;
      state = DB.saveState(state);
      renderHeader();
      if (currentTab === 'dashboard') renderDashboard();
    });
    $('toggle-remind-3days').addEventListener('change', (e) => {
      state.settings.remindThreeDaysBefore = e.target.checked;
      state = DB.saveState(state);
    });
    $('toggle-remind-dueday').addEventListener('change', (e) => {
      state.settings.remindOnDueDay = e.target.checked;
      state = DB.saveState(state);
    });

    $('btn-test-reminder').addEventListener('click', () => {
      const alerts = getUpcomingAlerts();
      const msg =
        alerts.length > 0
          ? `یادآور: ${DU.toPersianDigits(alerts.length)} چک یا قسط در ۷ روز آینده سررسید دارند.`
          : 'یادآور چک‌یار فعال است؛ همه‌چیز تحت کنترل شماست!';
      showToast(msg);
    });

    // Export / Import JSON
    $('btn-export-json').addEventListener('click', () => {
      DB.exportToJSON(state);
      showToast('فایل پشتیبان JSON دانلود شد.');
    });

    $('btn-import-json').addEventListener('click', () => {
      $('input-import-file').click();
    });

    $('input-import-file').addEventListener('change', (e) => {
      const file = e.target.files && e.target.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onload = () => {
        try {
          state = DB.importFromJSONText(String(reader.result || ''));
          renderCurrentScreen();
          showToast('اطلاعات با موفقیت بازیابی شد.');
        } catch (err) {
          showToast(err && err.message ? err.message : 'خطا در خواندن فایل پشتیبان.');
        } finally {
          e.target.value = '';
        }
      };
      reader.readAsText(file, 'utf-8');
    });

    // Reset Data
    $('btn-request-reset').addEventListener('click', () => {
      $('reset-confirm-box').classList.remove('hidden');
    });
    $('btn-cancel-reset').addEventListener('click', () => {
      $('reset-confirm-box').classList.add('hidden');
    });
    $('btn-confirm-reset').addEventListener('click', () => {
      global.localStorage.removeItem(DB.STORAGE_KEY);
      state = DB.loadState();
      $('reset-confirm-box').classList.add('hidden');
      closeAllModals();
      renderCurrentScreen();
      showToast('تمام اطلاعات پاک شد.');
    });
  }

  // ==================== Bootstrap ====================
  document.addEventListener('DOMContentLoaded', () => {
    initDatePickerSelects();
    bindEvents();
    renderCurrentScreen();
  });
})(window);
