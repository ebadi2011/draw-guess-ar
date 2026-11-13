// ===== إعدادات أدسنس =====
// 1) ضع رقم الناشر هنا بعد قبول موقعك، مثال: 'ca-pub-1234567890123456'
// 2) أنشئ وحدات إعلانية في حسابك وضع رقم كل وحدة (data-ad-slot) في مكانها
// ما دام رقم الناشر فارغًا ستظهر مربعات رمادية توضح أماكن الإعلانات فقط.
window.ADS_CONFIG = {
  client: '',
  slots: {
    home: '',    // الصفحة الرئيسية بين الأقسام
    join: '',    // أسفل بطاقة الدخول
    side: '',    // العمود الجانبي أسفل قائمة اللاعبين
    bottom: ''   // أسفل صفحة اللعب
  }
};

(function () {
  var cfg = window.ADS_CONFIG;
  var scriptLoaded = false;

  function loadScript() {
    if (scriptLoaded || !cfg.client) return;
    scriptLoaded = true;
    var s = document.createElement('script');
    s.async = true;
    s.crossOrigin = 'anonymous';
    s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + encodeURIComponent(cfg.client);
    document.head.appendChild(s);
  }

  // تُستدعى عندما تصبح الحاويات ظاهرة (الإعلان لا يُحمّل داخل عنصر مخفي)
  window.initAds = function (root) {
    (root || document).querySelectorAll('.ad:not([data-done])').forEach(function (box) {
      box.setAttribute('data-done', '1');
      var slot = cfg.slots[box.getAttribute('data-slot')];
      if (!cfg.client || !slot) {
        box.classList.add('ad-empty');
        box.textContent = 'مساحة إعلانية';
        return;
      }
      loadScript();
      var ins = document.createElement('ins');
      ins.className = 'adsbygoogle';
      ins.style.display = 'block';
      ins.setAttribute('data-ad-client', cfg.client);
      ins.setAttribute('data-ad-slot', slot);
      ins.setAttribute('data-ad-format', 'auto');
      ins.setAttribute('data-full-width-responsive', 'true');
      box.appendChild(ins);
      try { (window.adsbygoogle = window.adsbygoogle || []).push({}); } catch (e) {}
    });
  };

  document.addEventListener('DOMContentLoaded', function () {
    window.initAds(document.getElementById('join'));
  });
})();
