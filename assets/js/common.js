/* 共通処理：コンテンツ読み込み・DOMヘルパー・スクロール連動アニメーション */
(function () {
  'use strict';
  document.documentElement.classList.add('js');

  /** 要素を作る。テキストは必ず textContent で入れる（HTMLとして解釈しない） */
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    if (attrs) {
      Object.keys(attrs).forEach(function (k) {
        var v = attrs[k];
        if (v === null || v === undefined || v === false) return;
        if (k === 'class') el.className = v;
        else if (k === 'text') el.textContent = v;
        else if (k === 'style') el.setAttribute('style', v);
        else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
        else el.setAttribute(k, v === true ? '' : v);
      });
    }
    (children || []).forEach(function (c) {
      if (c === null || c === undefined || c === false) return;
      el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c);
    });
    return el;
  }

  /** 安全なURLだけ通す（javascript: などを弾く） */
  function safeUrl(u) {
    if (!u) return '';
    u = String(u).trim();
    if (/^(https?:|mailto:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
    return u; // 相対パス
  }

  /** 画像枠。画像が無ければラベルを表示 */
  function pic(src, label, cls, alt) {
    var url = safeUrl(src);
    var box = h('div', { class: 'pic' + (cls ? ' ' + cls : '') + (url ? ' has-img' : '') });
    if (url) box.appendChild(h('img', { src: url, alt: alt || '', loading: 'lazy' }));
    else if (label) box.appendChild(h('span', { text: label }));
    return box;
  }

  function arrowSvg(size) {
    var ns = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(ns, 'svg');
    s.setAttribute('width', size || 16); s.setAttribute('height', size || 16);
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('fill', 'none');
    s.setAttribute('stroke', '#fff'); s.setAttribute('stroke-width', '2.5');
    s.setAttribute('aria-hidden', 'true');
    var p = document.createElementNS(ns, 'path'); p.setAttribute('d', 'M7 17L17 7M9 7h8v8');
    s.appendChild(p);
    return s;
  }

  function loadContent() {
    return fetch('data/content.json', { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('content.json を読み込めませんでした (' + r.status + ')');
      return r.json();
    });
  }

  /** ヘッダー・フッターの名前など共通部分 */
  function fillCommon(c) {
    document.querySelectorAll('[data-site-name]').forEach(function (el) { el.textContent = c.site.name; });
    document.querySelectorAll('[data-year]').forEach(function (el) { el.textContent = new Date().getFullYear(); });
    var sns = document.getElementById('sns');
    if (sns) {
      sns.textContent = '';
      (c.sns || []).forEach(function (s) {
        var url = safeUrl(s.url);
        sns.appendChild(h('a', { class: 'btn', href: url || '#', target: url ? '_blank' : null, rel: url ? 'noopener' : null },
          [s.label, h('span', { class: 'btn-dot' }, [arrowSvg(14)])]));
      });
    }
  }

  /* ===== スクロール連動 =====
     data-speed="0.2"      … 画面中央からの距離に応じて縦にずれる（パララックス）
     data-speed-x="0.1"    … 横方向
     data-rotate="0.05"    … スクロール量に応じて回転
     data-marquee="0.4"    … スクロールで横に流れる帯（正：右→左／負：左→右）
     data-traverse         … 画面に入ってから出るまでの間に、画面の右端から左端へ1回だけ横切る
     data-reveal           … 画面に入ったらふわっと表示 */
  var reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var items = [];
  var ticking = false;

  function absTop(el) {
    var y = 0;
    while (el) { y += el.offsetTop; el = el.offsetParent; }
    return y;
  }

  function collect() {
    items = [];
    document.querySelectorAll('[data-speed],[data-speed-x],[data-rotate],[data-marquee],[data-traverse]').forEach(function (el) {
      items.push({
        el: el,
        top: absTop(el), hgt: el.offsetHeight,
        sy: parseFloat(el.getAttribute('data-speed')) || 0,
        sx: parseFloat(el.getAttribute('data-speed-x')) || 0,
        rot: parseFloat(el.getAttribute('data-rotate')) || 0,
        mq: parseFloat(el.getAttribute('data-marquee')) || 0,
        tr: el.hasAttribute('data-traverse'),
        base: el.getAttribute('data-base') || ''
      });
    });
  }

  function update() {
    ticking = false;
    var sc = window.scrollY, vh = window.innerHeight;
    for (var i = 0; i < items.length; i++) {
      var it = items[i];
      var d = (it.top + it.hgt / 2) - (sc + vh / 2); // 画面中央からの距離
      if (Math.abs(d) > vh * 1.6) continue;          // 画面から遠いものは計算しない
      var t = it.base;
      if (it.tr) {
        // 要素の上端が画面下に入った時 p=0（右端の外）→ 下端が画面上から出た時 p=1（左端の外）
        var p = (sc + vh - it.top) / (vh + it.hgt);
        p = Math.max(0, Math.min(1, p));
        var vw = it.el.parentElement.clientWidth, w = it.el.offsetWidth;
        t += ' translate3d(' + (vw - p * (vw + w)).toFixed(1) + 'px,0,0)';
      } else if (it.mq) {
        var half = it.el.scrollWidth / 2;
        // 正の値：スクロールすると右から左へ流れる／負の値：左から右へ
        var x = -(((sc - it.top) * it.mq) % half);
        if (x > 0) x -= half;
        t += ' translate3d(' + x.toFixed(1) + 'px,0,0)';
      } else {
        if (it.sy || it.sx) t += ' translate3d(' + (d * it.sx).toFixed(1) + 'px,' + (d * it.sy).toFixed(1) + 'px,0)';
        if (it.rot) t += ' rotate(' + (sc * it.rot).toFixed(2) + 'deg)';
      }
      it.el.style.transform = t;
    }
  }

  function onScroll() {
    if (!ticking) { ticking = true; requestAnimationFrame(update); }
  }

  function initMotion() {
    var revealEls = document.querySelectorAll('[data-reveal]');
    if (reduce || !('IntersectionObserver' in window)) {
      revealEls.forEach(function (el) { el.classList.add('is-in'); });
    } else {
      var io = new IntersectionObserver(function (entries) {
        entries.forEach(function (e) {
          if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); }
        });
      }, { rootMargin: '0px 0px -8% 0px' });
      revealEls.forEach(function (el) { io.observe(el); });
    }
    if (reduce) return;
    collect(); update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', function () { collect(); onScroll(); });
    window.addEventListener('load', function () { collect(); onScroll(); });
  }

  function showError(msg) {
    var main = document.querySelector('main');
    if (main) main.prepend(h('p', { class: 'wrap empty', role: 'alert', text: msg }));
  }

  window.Site = { h: h, pic: pic, safeUrl: safeUrl, arrowSvg: arrowSvg, loadContent: loadContent, fillCommon: fillCommon, initMotion: initMotion, showError: showError };
})();
