# چک‌یار (Chek-yar)

اپلیکیشن موبایل‌محور مدیریت مالی شخصی برای کاربران ایرانی جهت پیگیری **وام‌ها و اقساط بانکی** و **چک‌های تاریخ‌دار** با تقویم کامل شمسی (جلالی).

## ساختار فایل‌ها

```text
/
├── index.html       # ساختار صفحات، مودال‌ها، فونت Vazirmatn و CDN کتابخانه jalaali-js
├── style.css        # استایل RTL، سیستم رنگ‌بندی، انیمیشن‌ها و واکنش‌گرایی
├── app.js           # منطق اصلی برنامه، ناوبری تب‌ها، فرم‌ها و رندر DOM
├── database.js      # عملیات CRUD روی localStorage (کلید chekyar_save_v1) و خروجی/ورودی JSON
├── date-utils.js    # توابع تقویم شمسی، محاسبه سررسید اقساط و تبدیل ارقام فارسی
├── hooks.js         # رابط window.NativeHooks برای اتصال به کانتینر اندروید (AdMob / کافه‌بازار / مایکت)
└── README.md        # مستندات اجرا و هوک‌های نیتیو
```

## نحوه اجرا

۱. با باز کردن مستقیم `index.html` در مرورگر یا اجرای سرور محلی:

```bash
npm install
npm run dev
```

۲. برنامه روی پورت `3000` در دسترس خواهد بود.

## مستندات NativeHooks (`hooks.js`)

برای اتصال نسخه اندروید (WebView / Capacitor / TWA)، متدهای زیر روی `window.NativeHooks` قرار داده شده‌اند و در نسخه وب به‌صورت پیش‌فرض بدون اثر (no-op) عمل می‌کنند:

- `window.NativeHooks.isNativePlatform()` -> `boolean`
  مشخص می‌کند آیا اپ درون پوسته اندروید اجرا می‌شود یا خیر.

- `window.NativeHooks.showRewardedAd(type)` -> `Promise<{ rewarded: boolean }>`
  هنگام رسیدن به سقف ۳ مورد فعال در نسخه رایگان و زدن دکمه «تماشای تبلیغ» با `type = "add_item"` فراخوانی می‌شود. در صورت بازگشت `{ rewarded: true }`، یک ظرفیت اضافه به `extraItemsUnlocked` افزوده می‌شود.

- `window.NativeHooks.purchasePremium(productId)` -> `Promise<{ success: boolean }>`
  با زدن دکمه «خرید نسخه پریمیوم» و با `productId = "premium_unlimited"` فراخوانی می‌شود. در صورت بازگشت `{ success: true }`، مقدار `isPremium = true` ذخیره شده و محدودیت موارد و بنر `#ad-banner` حذف می‌شوند.
