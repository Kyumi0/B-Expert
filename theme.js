/* =========================================================
   B'EXPERT SAV — Thème clair / sombre (style B'Desk)
   Persiste dans localStorage. Hook : <html class="dark-mode">.
   Un snippet inline dans <head> applique le thème avant
   peinture pour éviter tout flash.
   ========================================================= */
(function () {
  var KEY = 'bexpert-theme';

  function current() {
    try {
      return localStorage.getItem(KEY) === 'dark' ? 'dark' : 'light';
    } catch (e) {
      return 'light';
    }
  }

  function apply(theme) {
    document.documentElement.classList.toggle('dark-mode', theme === 'dark');
    document.querySelectorAll('[data-theme-toggle]').forEach(function (btn) {
      btn.setAttribute('aria-pressed', theme === 'dark' ? 'true' : 'false');
      var label = btn.querySelector('[data-theme-label]');
      if (label) label.textContent = theme === 'dark' ? 'Mode clair' : 'Mode sombre';
      var icon = btn.querySelector('[data-theme-icon]');
      if (icon) icon.textContent = theme === 'dark' ? '☀️' : '🌙';
    });
  }

  window.toggleTheme = function () {
    var next = current() === 'dark' ? 'light' : 'dark';
    try {
      localStorage.setItem(KEY, next);
    } catch (e) { /* stockage indisponible */ }
    apply(next);
  };

  document.addEventListener('DOMContentLoaded', function () {
    apply(current());
  });
})();
