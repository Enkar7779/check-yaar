/**
 * Jalali (Shamsi) Date & Persian Number Formatting Utilities
 * Uses global `jalaali` from jalaali-js CDN with an exact mathematical fallback.
 */
(function (global) {
  'use strict';

  const PERSIAN_DIGITS = ['۰', '۱', '۲', '۳', '۴', '۵', '۶', '۷', '۸', '۹'];
  const PERSIAN_MONTHS = [
    'فروردین',
    'اردیبهشت',
    'خرداد',
    'تیر',
    'مرداد',
    'شهریور',
    'مهر',
    'آبان',
    'آذر',
    'دی',
    'بهمن',
    'اسفند',
  ];
  // Saturday (0) to Friday (6)
  const PERSIAN_WEEKDAYS = [
    'شنبه',
    'یک‌شنبه',
    'دوشنبه',
    'سه‌شنبه',
    'چهارشنبه',
    'پنج‌شنبه',
    'جمعه',
  ];
  const PERSIAN_WEEKDAYS_SHORT = ['ش', 'ی', 'د', 'س', 'چ', 'پ', 'ج'];

  // Fallback Jalali math in case CDN fails offline
  function fallbackDiv(a, b) {
    return ~~(a / b);
  }
  function fallbackMod(a, b) {
    return a - ~~(a / b) * b;
  }
  function fallbackIsLeap(jy) {
    const breaks = [-61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097, 2192, 2262, 2324, 2394, 2456, 3178];
    let bl = breaks.length;
    let jp = breaks[0];
    let jump = 0;
    for (let i = 1; i < bl; i++) {
      const jm = breaks[i];
      jump = jm - jp;
      if (jy < jm) break;
      jp = jm;
    }
    let n = jy - jp;
    if (jump - n < 6) n = n - jump + fallbackDiv(jump + 4, 33) * 33;
    let leap = fallbackMod(fallbackMod(n + 1, 33) - 1, 4);
    if (leap === -1) leap = 4;
    return leap === 0;
  }

  function getJalaaliLib() {
    if (global.jalaali && typeof global.jalaali.toJalaali === 'function') {
      return global.jalaali;
    }
    // Minimal exact Jalali converter fallback (Borkowski algorithm)
    return {
      isLeapJalaaliYear: fallbackIsLeap,
      jalaaliMonthLength(jy, jm) {
        if (jm <= 6) return 31;
        if (jm <= 11) return 30;
        return fallbackIsLeap(jy) ? 30 : 29;
      },
      toJalaali(gy, gm, gd) {
        if (gy instanceof Date) {
          gd = gy.getDate();
          gm = gy.getMonth() + 1;
          gy = gy.getFullYear();
        }
        const g_d_m = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
        const gy2 = gm > 2 ? gy + 1 : gy;
        let days = 355666 + 365 * gy + fallbackDiv(gy2 + 3, 4) - fallbackDiv(gy2 + 99, 100) + fallbackDiv(gy2 + 399, 400) + gd + g_d_m[gm - 1];
        let jy = -1595 + 33 * fallbackDiv(days, 12053);
        days %= 12053;
        jy += 4 * fallbackDiv(days, 1461);
        days %= 1461;
        if (days > 365) {
          jy += fallbackDiv(days - 1, 365);
          days = (days - 1) % 365;
        }
        const jm = days < 186 ? 1 + fallbackDiv(days, 31) : 7 + fallbackDiv(days - 186, 30);
        const jd = 1 + (days < 186 ? days % 31 : (days - 186) % 30);
        return { jy, jm, jd };
      },
      toGregorian(jy, jm, jd) {
        jy += 1595;
        let days = -355668 + 365 * jy + fallbackDiv(jy, 33) * 8 + fallbackDiv((jy % 33) + 3, 4) + jd + (jm < 7 ? (jm - 1) * 31 : (jm - 7) * 30 + 186);
        let gy = 400 * fallbackDiv(days, 146097);
        days %= 146097;
        if (days > 36524) {
          gy += 100 * fallbackDiv(--days, 36524);
          days %= 36524;
          if (days >= 365) days++;
        }
        gy += 4 * fallbackDiv(days, 1461);
        days %= 1461;
        if (days > 365) {
          gy += fallbackDiv(days - 1, 365);
          days = (days - 1) % 365;
        }
        let gd = days + 1;
        const sal_a = [0, 31, (gy % 4 === 0 && gy % 100 !== 0) || gy % 400 === 0 ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
        let gm = 0;
        for (; gm < 13 && gd > sal_a[gm]; gm++) gd -= sal_a[gm];
        return { gy, gm, gd };
      },
    };
  }

  function toPersianDigits(input) {
    if (input === null || input === undefined) return '';
    return String(input).replace(/\d/g, (d) => PERSIAN_DIGITS[Number(d)]);
  }

  function toEnglishDigits(input) {
    if (input === null || input === undefined) return '';
    return String(input)
      .replace(/[۰-۹]/g, (d) => String(PERSIAN_DIGITS.indexOf(d)))
      .replace(/[٠-٩]/g, (d) => String('٠١٢٣٤٥٦٧٨٩'.indexOf(d)));
  }

  function formatNumber(num) {
    const n = Number(num) || 0;
    const abs = Math.round(Math.abs(n));
    const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    return (n < 0 ? '-' : '') + toPersianDigits(formatted);
  }

  function formatToman(num) {
    return `${formatNumber(num)} تومان`;
  }

  function pad2(num) {
    return String(num).padStart(2, '0');
  }

  function formatJalaliString(jy, jm, jd) {
    return `${jy}/${pad2(jm)}/${pad2(jd)}`;
  }

  function parseJalaliString(str) {
    if (!str || typeof str !== 'string') return null;
    const clean = toEnglishDigits(str.trim());
    const parts = clean.split(/[/-]/);
    if (parts.length !== 3) return null;
    const jy = parseInt(parts[0], 10);
    const jm = parseInt(parts[1], 10);
    const jd = parseInt(parts[2], 10);
    if (!jy || jm < 1 || jm > 12 || jd < 1 || jd > 31) return null;
    return { jy, jm, jd };
  }

  function getTodayJalali() {
    const lib = getJalaaliLib();
    const now = new Date();
    const j = lib.toJalaali(now.getFullYear(), now.getMonth() + 1, now.getDate());
    return {
      jy: j.jy,
      jm: j.jm,
      jd: j.jd,
      str: formatJalaliString(j.jy, j.jm, j.jd),
    };
  }

  function getMonthLength(jy, jm) {
    return getJalaaliLib().jalaaliMonthLength(jy, jm);
  }

  function jalaliToUTCDate(jy, jm, jd) {
    const g = getJalaaliLib().toGregorian(jy, jm, jd);
    return Date.UTC(g.gy, g.gm - 1, g.gd);
  }

  function getJalaliWeekdayIndex(jy, jm, jd) {
    const g = getJalaaliLib().toGregorian(jy, jm, jd);
    const date = new Date(Date.UTC(g.gy, g.gm - 1, g.gd));
    // JS getUTCDay(): 0=Sun, 6=Sat -> Persian: 0=Sat, 1=Sun ... 6=Fri
    return (date.getUTCDay() + 1) % 7;
  }

  function formatJalaliDisplay(str, includeWeekday = false) {
    const parsed = parseJalaliString(str);
    if (!parsed) return toPersianDigits(str || '');
    const monthName = PERSIAN_MONTHS[parsed.jm - 1] || '';
    const datePart = `${toPersianDigits(parsed.jd)} ${monthName} ${toPersianDigits(parsed.jy)}`;
    if (!includeWeekday) return datePart;
    const weekday = PERSIAN_WEEKDAYS[getJalaliWeekdayIndex(parsed.jy, parsed.jm, parsed.jd)];
    return `${weekday} ${datePart}`;
  }

  function formatJalaliNumeric(str) {
    return toPersianDigits(str || '');
  }

  function diffDaysFromToday(jalaliStr) {
    const target = parseJalaliString(jalaliStr);
    if (!target) return 9999;
    const today = getTodayJalali();
    const tUtc = jalaliToUTCDate(target.jy, target.jm, target.jd);
    const nowUtc = jalaliToUTCDate(today.jy, today.jm, today.jd);
    return Math.round((tUtc - nowUtc) / 86400000);
  }

  function formatDaysRemaining(days) {
    if (days === 0) return 'امروز سررسید است';
    if (days === 1) return 'فردا سررسید است';
    if (days > 1) return `${toPersianDigits(days)} روز مانده`;
    const abs = Math.abs(days);
    if (abs === 1) return '۱ روز گذشته';
    return `${toPersianDigits(abs)} روز گذشته`;
  }

  /**
   * Add N Jalali months to a (jy, jm, dueDay) safely clamping to month length.
   */
  function addJalaliMonths(jy, jm, dueDay, offset) {
    const totalMonths = jy * 12 + (jm - 1) + offset;
    const newJy = Math.floor(totalMonths / 12);
    const newJm = (totalMonths % 12) + 1;
    const maxDay = getMonthLength(newJy, newJm);
    const newJd = Math.min(Math.max(1, Number(dueDay) || 1), maxDay);
    return {
      jy: newJy,
      jm: newJm,
      jd: newJd,
      str: formatJalaliString(newJy, newJm, newJd),
    };
  }

  /**
   * Compute all installment schedules for a loan.
   * Uses loan.startYear / loan.startMonth if available, else calculates from today so dueDay aligns naturally.
   */
  function getLoanInstallments(loan) {
    const today = getTodayJalali();
    let baseYear = Number(loan.startYear);
    let baseMonth = Number(loan.startMonth);

    if (!baseYear || !baseMonth) {
      baseYear = today.jy;
      baseMonth = today.jm;
      // If dueDay already passed this month and nothing is paid yet, start from next month
      if (Number(loan.dueDay) < today.jd && Number(loan.paidCount) === 0) {
        const next = addJalaliMonths(baseYear, baseMonth, loan.dueDay, 1);
        baseYear = next.jy;
        baseMonth = next.jm;
      }
    }

    const total = Math.max(1, Number(loan.totalInstallments) || 1);
    const paidIndices = Array.isArray(loan.paidIndices)
      ? loan.paidIndices
      : Array.from({ length: Math.min(total, Number(loan.paidCount) || 0) }, (_, i) => i);

    const list = [];
    for (let i = 0; i < total; i++) {
      const due = addJalaliMonths(baseYear, baseMonth, loan.dueDay, i);
      const isPaid = paidIndices.includes(i);
      const daysDiff = diffDaysFromToday(due.str);
      list.push({
        index: i,
        number: i + 1,
        dueDate: due.str,
        dueDateFormatted: formatJalaliDisplay(due.str),
        isPaid,
        daysDiff,
      });
    }
    return list;
  }

  global.DateUtils = {
    PERSIAN_MONTHS,
    PERSIAN_WEEKDAYS,
    PERSIAN_WEEKDAYS_SHORT,
    toPersianDigits,
    toEnglishDigits,
    formatNumber,
    formatToman,
    formatJalaliString,
    parseJalaliString,
    getTodayJalali,
    getMonthLength,
    getJalaliWeekdayIndex,
    formatJalaliDisplay,
    formatJalaliNumeric,
    diffDaysFromToday,
    formatDaysRemaining,
    addJalaliMonths,
    getLoanInstallments,
  };
})(window);
