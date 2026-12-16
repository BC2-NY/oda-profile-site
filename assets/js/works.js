/* 作品一覧ページ：works.html?c=<ジャンルID>
   作品名をクリックすると感想が開く。URL の #作品ID で最初から開いた状態にできる */
(function () {
  'use strict';
  var S = window.Site, h = S.h;

  function render(c) {
    S.fillCommon(c);
    var cats = c.categories || [];
    var id = new URLSearchParams(location.search).get('c');
    var cat = cats.filter(function (x) { return x.id === id; })[0] || cats[0];
    if (!cat) { S.showError('ジャンルがまだ登録されていません。'); return; }

    document.title = cat.label + ' | ' + c.site.name;
    document.getElementById('catEn').textContent = cat.en;
    document.getElementById('catLabel').textContent = cat.label;
    document.getElementById('crumbCat').textContent = cat.label;
    document.getElementById('catDesc').textContent = cat.description || '';

    var tabs = document.getElementById('catTabs');
    cats.forEach(function (x) {
      var active = x.id === cat.id;
      tabs.appendChild(h('a', {
        class: 'pill' + (active ? ' is-active' : ''),
        href: 'works.html?c=' + encodeURIComponent(x.id),
        'aria-current': active ? 'page' : null,
        text: x.label
      }));
    });

    var list = document.getElementById('workList');
    var works = (c.works || []).filter(function (w) { return w.category === cat.id; });
    if (!works.length) {
      list.replaceWith(h('p', { class: 'empty', text: 'このジャンルの作品はまだありません。' }));
      return;
    }

    works.forEach(function (w, i) {
      var pid = 'review-' + w.id, bid = 'btn-' + w.id;
      var panel = h('div', { class: 'work-panel', id: pid, role: 'region', 'aria-labelledby': bid, hidden: true }, [
        h('div', null, [
          h('div', { class: 'work-review' }, [
            S.safeUrl(w.image) ? S.pic(w.image, null, null, w.title) : null,
            h('div', { class: 'work-review-text' }, [
              h('p', { class: 'work-review-label', text: 'MY REVIEW' }),
              h('p', { class: 'work-review-body', text: w.review || '感想はまだありません。' })
            ])
          ])
        ])
      ]);
      var btn = h('button', { class: 'work-btn', id: bid, type: 'button', 'aria-expanded': 'false', 'aria-controls': pid }, [
        h('span', { class: 'work-no', text: String(i + 1).padStart(2, '0') }),
        h('span', { class: 'work-title', text: w.title }),
        h('span', { class: 'work-meta', text: [w.creator, w.year].filter(Boolean).join(' ／ ') }),
        h('span', { class: 'work-toggle', 'aria-hidden': 'true' })
      ]);
      btn.addEventListener('click', function () { toggle(btn, panel); });
      list.appendChild(h('li', { class: 'work', id: w.id, 'data-reveal': true }, [h('h2', { style: 'margin:0;font-size:inherit' }, [btn]), panel]));
    });

    // #作品ID で開いた状態にする
    var hash = decodeURIComponent(location.hash.slice(1));
    if (hash) {
      var target = document.getElementById('btn-' + hash);
      if (target) { target.click(); setTimeout(function () { target.scrollIntoView({ block: 'center' }); }, 300); }
    }
  }

  function toggle(btn, panel) {
    var open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    if (open) {
      panel.hidden = false;
      requestAnimationFrame(function () { panel.classList.add('is-open'); });
      history.replaceState(null, '', '#' + encodeURIComponent(btn.id.slice(4)));
    } else {
      panel.classList.remove('is-open');
      setTimeout(function () { if (btn.getAttribute('aria-expanded') === 'false') panel.hidden = true; }, 500);
    }
  }

  S.loadContent()
    .then(render)
    .catch(function (e) { S.showError(e.message); })
    .then(S.initMotion);
})();
