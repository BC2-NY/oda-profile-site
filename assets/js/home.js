/* トップページ：content.json から各セクションを組み立てる */
(function () {
  'use strict';
  var S = window.Site, h = S.h;

  // 写真グリッドの形（7枚で1セット、それ以降は繰り返し）
  var PHOTO_SHAPES = ['w2 h2', 'round', '', 'w2', '', 'w2', 'round'];

  function render(c) {
    S.fillCommon(c);
    document.title = c.site.name + ' | 自己紹介';

    // HERO
    document.getElementById('heroCatch').textContent = c.site.catch;
    document.getElementById('heroEn').textContent = c.site.catchEn;
    document.getElementById('heroIntro').textContent = c.site.intro;
    var hp = document.getElementById('heroPhoto');
    if (S.safeUrl(c.site.heroImage)) {
      hp.textContent = '';
      hp.classList.add('has-img');
      hp.appendChild(h('img', { src: S.safeUrl(c.site.heroImage), alt: c.site.name + 'の写真' }));
    }

    // ABOUT
    document.getElementById('aboutHeadline').textContent = c.profile.headline;
    document.getElementById('aboutBody').textContent = c.profile.body;
    var prof = document.getElementById('profile');
    (c.profile.items || []).forEach(function (it) {
      prof.appendChild(h('div', null, [h('dt', { text: it.label }), h('dd', { text: it.value })]));
    });

    // FAVORITES（ジャンルカード → works.html?c=ID）
    var cats = document.getElementById('categories');
    (c.categories || []).forEach(function (cat, i) {
      var count = (c.works || []).filter(function (w) { return w.category === cat.id; }).length;
      var box = S.pic(cat.image, null, null, '');
      box.appendChild(h('span', { class: 'cat-en', text: cat.en }));
      cats.appendChild(h('a', { class: 'cat-card', href: 'works.html?c=' + encodeURIComponent(cat.id), 'data-reveal': true, style: 'transition-delay:' + (i * 0.08) + 's' }, [
        box,
        h('div', { class: 'cat-meta' }, [
          h('div', null, [
            h('p', { class: 'cat-name', text: cat.label }),
            h('p', { class: 'cat-count', text: count + ' works' })
          ]),
          h('span', { class: 'cat-arrow', 'aria-hidden': 'true' }, [S.arrowSvg(16)])
        ]),
        cat.description ? h('p', { class: 'cat-desc', text: cat.description }) : null
      ]));
    });

    // PHOTOS
    var grid = document.getElementById('photoGrid');
    (c.photos || []).forEach(function (p, i) {
      var box = S.pic(p.image, '写真 ' + (i + 1), PHOTO_SHAPES[i % PHOTO_SHAPES.length], p.caption || '');
      box.setAttribute('data-reveal', '');
      if (p.caption && S.safeUrl(p.image)) box.appendChild(h('p', { class: 'photo-cap', text: p.caption }));
      grid.appendChild(box);
    });

    // SWEETS
    var sg = document.getElementById('sweetsGrid');
    (c.sweets || []).forEach(function (s, i) {
      var no = 'No.' + String(i + 1).padStart(2, '0') + (s.price ? ' ／ ' + s.price : '');
      sg.appendChild(h('article', { class: 'sweet', 'data-reveal': true }, [
        S.pic(s.image, 'スイーツ写真', null, s.name),
        h('p', { class: 'sweet-no', text: no, 'data-speed': '-0.05' }),
        h('h3', { text: s.name }),
        h('p', { class: 'sweet-shop', text: [s.shop, s.area].filter(Boolean).join('・') }),
        h('p', { class: 'sweet-point', text: s.point })
      ]));
    });

    // Q&A
    var ql = document.getElementById('qaList');
    (c.qa || []).forEach(function (q) {
      ql.appendChild(h('div', { class: 'qa-item', 'data-reveal': true }, [
        h('p', { class: 'qa-q' }, [h('span', { class: 'qa-mark', text: 'Q.' }), q.q]),
        h('p', { class: 'qa-a' }, [h('span', { class: 'qa-mark', text: 'A.' }), q.a])
      ]));
    });
  }

  S.loadContent()
    .then(render)
    .catch(function (e) { S.showError(e.message); })
    .then(S.initMotion);
})();
