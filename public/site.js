// ===== إعدادات الموقع: عدّلها هنا فقط =====
window.SITE = {
  name: 'ارسم وخمّن',
  email: 'contact@yourdomain.com'   // ضع بريدك الحقيقي
};

(function () {
  var SITE = window.SITE;

  // تعبئة البريد والسنة في أي صفحة
  document.querySelectorAll('[data-site="email"]').forEach(function (el) {
    el.textContent = SITE.email;
    if (el.tagName === 'A') el.href = 'mailto:' + SITE.email;
  });
  document.querySelectorAll('[data-site="year"]').forEach(function (el) {
    el.textContent = new Date().getFullYear();
  });

  // شريط إشعار ملفات تعريف الارتباط
  var KEY = 'dg-cookie-notice';
  try { if (localStorage.getItem(KEY)) return; } catch (e) {}

  var css = document.createElement('style');
  css.textContent =
    '.ck{position:fixed;inset-inline:12px;bottom:calc(12px + env(safe-area-inset-bottom,0px));z-index:50;' +
    'max-width:640px;margin-inline:auto;display:flex;gap:14px;align-items:center;flex-wrap:wrap;' +
    'background:#262e6c;color:#f3f5ff;border:3px solid #3b4496;border-radius:16px;padding:14px 18px;' +
    'font:15px/1.7 Tajawal,system-ui,sans-serif;box-shadow:0 10px 30px rgba(0,0,0,.35)}' +
    '.ck p{margin:0;flex:1;min-width:220px}.ck a{color:#ffc933}' +
    '.ck button{cursor:pointer;border:0;border-radius:999px;background:#ffc933;color:#1b2150;' +
    'font:700 16px Tajawal,system-ui,sans-serif;padding:8px 22px}';
  document.head.appendChild(css);

  var bar = document.createElement('div');
  bar.className = 'ck';
  bar.setAttribute('role', 'region');
  bar.setAttribute('aria-label', 'إشعار ملفات تعريف الارتباط');
  bar.innerHTML =
    '<p>نستخدم ملفات تعريف الارتباط لتشغيل الموقع وعرض الإعلانات. ' +
    'للتفاصيل اقرأ <a href="/privacy">سياسة الخصوصية</a>.</p>' +
    '<button type="button">فهمت</button>';
  bar.querySelector('button').addEventListener('click', function () {
    try { localStorage.setItem(KEY, '1'); } catch (e) {}
    bar.remove();
  });
  document.body.appendChild(bar);
})();
