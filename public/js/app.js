// Interaksi ringan: slider beranda (tanpa dependensi), tombol ke atas, menu mobile.
(function () {
  'use strict';

  function initSlider(root) {
    var slides = Array.prototype.slice.call(root.children).filter(function (el) {
      return el.classList && el.classList.contains('item');
    });
    if (slides.length < 2) return;

    var index = 0;
    var timer = null;

    slides.forEach(function (el, i) {
      el.classList.toggle('is-active', i === 0);
      el.style.display = i === 0 ? 'block' : 'none';
    });

    var dots = document.createElement('div');
    dots.className = 'tns-nav';

    slides.forEach(function (el, i) {
      var b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('aria-label', 'Slide ' + (i + 1));
      if (i === 0) b.classList.add('tns-nav-active');
      b.addEventListener('click', function () {
        go(i);
        restart();
      });
      dots.appendChild(b);
    });

    function go(next) {
      index = (next + slides.length) % slides.length;
      slides.forEach(function (el, i) {
        el.classList.toggle('is-active', i === index);
        el.style.display = i === index ? 'block' : 'none';
      });
      Array.prototype.forEach.call(dots.children, function (dot, i) {
        dot.classList.toggle('tns-nav-active', i === index);
      });
    }

    function restart() {
      if (timer) clearInterval(timer);
      timer = setInterval(function () {
        go(index + 1);
      }, 6000);
    }

    root.appendChild(dots);
    root.addEventListener('mouseenter', function () {
      if (timer) clearInterval(timer);
    });
    root.addEventListener('mouseleave', restart);

    // geser dengan sentuhan / drag
    var startX = null;
    root.addEventListener('touchstart', function (e) {
      startX = e.touches[0].clientX;
    }, { passive: true });
    root.addEventListener('touchend', function (e) {
      if (startX === null) return;
      var dx = e.changedTouches[0].clientX - startX;
      if (Math.abs(dx) > 40) {
        go(index + (dx < 0 ? 1 : -1));
        restart();
      }
      startX = null;
    });

    restart();
  }

  document.querySelectorAll('.gmr-big-carousel').forEach(initSlider);

  // Tombol ke atas
  var toTop = document.getElementById('gmr-ontop');
  if (toTop) {
    function onScroll() {
      var show = window.scrollY > 400;
      toTop.classList.toggle('gmr-hide', !show);
    }
    window.addEventListener('scroll', onScroll, { passive: true });
    toTop.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    });
  }

  // Drawer menu mobile
  var menuBtn = document.getElementById('gmr-topnavresponsive-menu');
  var mobileDrawer = document.getElementById('gmr-drawer');

  if (menuBtn && mobileDrawer) {
    var panel = mobileDrawer.querySelector('.gmr-drawer-panel');
    var lastFocused = null;

    function openDrawer() {
      lastFocused = document.activeElement;
      mobileDrawer.hidden = false;
      document.body.classList.add('gmr-drawer-open');
      menuBtn.setAttribute('aria-expanded', 'true');
      var first = mobileDrawer.querySelector('.gmr-drawer-close');
      if (first) first.focus();
    }

    function closeDrawer() {
      mobileDrawer.hidden = true;
      document.body.classList.remove('gmr-drawer-open');
      menuBtn.setAttribute('aria-expanded', 'false');
      if (lastFocused && typeof lastFocused.focus === 'function') lastFocused.focus();
    }

    menuBtn.addEventListener('click', function (e) {
      e.preventDefault();
      if (mobileDrawer.hidden) {
        openDrawer();
      } else {
        closeDrawer();
      }
    });

    Array.prototype.forEach.call(mobileDrawer.querySelectorAll('[data-drawer-close]'), function (el) {
      el.addEventListener('click', closeDrawer);
    });

    document.addEventListener('keydown', function (e) {
      if (mobileDrawer.hidden) return;
      if (e.key === 'Escape') {
        closeDrawer();
        return;
      }
      // Jaga fokus tetap di dalam drawer.
      if (e.key === 'Tab' && panel) {
        var focusables = panel.querySelectorAll(
          'a[href], button:not([disabled]), input, [tabindex]:not([tabindex="-1"])',
        );
        if (!focusables.length) return;
        var first = focusables[0];
        var last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    });

    // Tutup drawer bila layar diperbesar ke ukuran desktop.
    var desktop = window.matchMedia('(min-width: 901px)');
    var onDesktop = function (e) {
      if (e.matches && !mobileDrawer.hidden) closeDrawer();
    };
    if (desktop.addEventListener) desktop.addEventListener('change', onDesktop);
    else if (desktop.addListener) desktop.addListener(onDesktop);
  }

  // Drawer menu halaman artikel
  var ampMenu = document.getElementById('gmr-amp-menu');
  var ampDrawer = document.getElementById('amp-drawer');
  if (ampMenu && ampDrawer) {
    ampMenu.addEventListener('click', function () {
      var open = ampDrawer.hasAttribute('hidden');
      if (open) {
        ampDrawer.removeAttribute('hidden');
      } else {
        ampDrawer.setAttribute('hidden', '');
      }
      ampMenu.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
  }

  // Form pencarian: tekan "/" untuk fokus
  document.querySelectorAll('.searchform input[name="q"]').forEach(function (input) {
    input.setAttribute('aria-label', 'Kata kunci pencarian');
  });

  // Tombol "Salin tautan": menyalin URL artikel beserta penanda versi (?v=...)
  document.querySelectorAll('.gmr-share-copy').forEach(function (btn) {
    btn.addEventListener('click', function () {
      var text = btn.getAttribute('data-share-url') || location.href;
      var done = function () {
        btn.textContent = 'Tersalin!';
        btn.classList.add('is-copied');
        setTimeout(function () {
          btn.textContent = 'Salin tautan';
          btn.classList.remove('is-copied');
        }, 2000);
      };
      var fallback = function () {
        var area = document.createElement('textarea');
        area.value = text;
        area.setAttribute('readonly', '');
        area.style.position = 'fixed';
        area.style.left = '-9999px';
        document.body.appendChild(area);
        area.select();
        try {
          document.execCommand('copy');
          done();
        } catch (e) {
          /* biarkan pengguna menyalin manual */
        }
        document.body.removeChild(area);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(fallback);
      } else {
        fallback();
      }
    });
  });
})();
