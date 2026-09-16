/* =========================================================
   B'Expert SAV — Motion premium (reveal on scroll)
   Sans dépendance. Respecte prefers-reduced-motion.
   ========================================================= */
(function () {
  'use strict';

  var reduceMotion = window.matchMedia &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  /* ---------- Reveal on scroll ---------- */
  function initReveal() {
    var targets = document.querySelectorAll(
      '.hero, .explanation, .step-card, .benefit-item, .cta-final, ' +
      '.dg-stepper, .admin-card, .ai-box, .ai-tests-box'
    );
    if (!targets.length) return;

    // Délai en cascade dans chaque groupe parent.
    var groups = {};
    targets.forEach(function (el) {
      var key = el.parentElement ? el.parentElement.className : 'root';
      groups[key] = (groups[key] || 0) + 1;
      el.classList.add('reveal');
      el.style.setProperty('--reveal-d', Math.min((groups[key] - 1) * 70, 420) + 'ms');
    });

    if (reduceMotion || !('IntersectionObserver' in window)) {
      targets.forEach(function (el) { el.classList.add('in'); });
      return;
    }

    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (e) {
        if (e.isIntersecting) {
          e.target.classList.add('in');
          io.unobserve(e.target);
        }
      });
    }, { threshold: 0.12 });

    targets.forEach(function (el) { io.observe(el); });
  }

  document.addEventListener('DOMContentLoaded', initReveal);
})();
