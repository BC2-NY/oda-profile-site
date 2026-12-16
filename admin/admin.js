/* 管理画面
   - data/content.json を GitHub API で読み書きする（サーバー不要）
   - 画像は縮小して assets/uploads/ にアップロードする
   - トークンはこのブラウザの localStorage にだけ保存する */
(function () {
  'use strict';

  var CONTENT_PATH = 'data/content.json';
  var UPLOAD_DIR = 'assets/uploads/';
  var MAX_IMG = 1600;           // 画像の長辺（px）
  var LS_KEY = 'profile-admin-config';

  var state = { cfg: null, local: false, data: null, sha: null, dirty: false, tab: 'site', workFilter: '', previews: {} };

  /* ---------- 小さなヘルパー ---------- */
  function $(id) { return document.getElementById(id); }
  function h(tag, attrs, children) {
    var el = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      var v = attrs[k];
      if (v === null || v === undefined || v === false) return;
      if (k === 'class') el.className = v;
      else if (k === 'text') el.textContent = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    });
    (children || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function setStatus(msg, dirty) { var s = $('status'); s.textContent = msg; s.className = 'status' + (dirty ? ' dirty' : ''); }
  function markDirty() {
    state.dirty = true;
    $('saveBtn').disabled = state.local;
    setStatus(state.local ? '変更あり（お試しモード：書き出しのみ）' : '未保存の変更があります', true);
  }
  function b64FromBytes(bytes) {
    var s = '';
    for (var i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(s);
  }
  function b64FromText(t) { return b64FromBytes(new TextEncoder().encode(t)); }
  function textFromB64(b) {
    var bin = atob(b.replace(/\s/g, ''));
    var bytes = new Uint8Array(bin.length);
    for (var i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return new TextDecoder().decode(bytes);
  }
  function newId(prefix) { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6); }

  /* ---------- GitHub API ---------- */
  function api(path, opts) {
    opts = opts || {};
    return fetch('https://api.github.com/repos/' + state.cfg.repo + path, {
      method: opts.method || 'GET',
      headers: {
        'Accept': 'application/vnd.github+json',
        'Authorization': 'Bearer ' + state.cfg.token,
        'X-GitHub-Api-Version': '2022-11-28'
      },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
      cache: 'no-store'
    }).then(function (r) {
      return r.json().catch(function () { return {}; }).then(function (j) {
        if (r.ok) return j;
        var msg = {
          401: 'トークンが正しくないか、期限切れです。',
          403: 'このトークンには書き込み権限がありません（Contents: Read and write が必要です）。',
          404: 'リポジトリ・ブランチ・ファイルが見つかりません。名前とトークンの対象リポジトリを確認してください。',
          409: '他の場所で更新されています。ページを再読み込みしてからもう一度保存してください。',
          422: '他の場所で更新されています。ページを再読み込みしてからもう一度保存してください。'
        }[r.status] || ('GitHub API エラー (' + r.status + ') ' + (j.message || ''));
        throw new Error(msg);
      });
    });
  }

  function loadFromGitHub() {
    setStatus('読み込み中…');
    return api('/contents/' + CONTENT_PATH + '?ref=' + encodeURIComponent(state.cfg.branch)).then(function (j) {
      state.sha = j.sha;
      state.data = JSON.parse(textFromB64(j.content));
    });
  }

  function loadLocal() {
    return fetch('../' + CONTENT_PATH, { cache: 'no-cache' }).then(function (r) {
      if (!r.ok) throw new Error('content.json を読み込めませんでした');
      return r.json();
    }).then(function (d) { state.data = d; });
  }

  function save() {
    if (state.local || !state.dirty) return;
    var btn = $('saveBtn');
    btn.disabled = true;
    setStatus('保存中…', true);
    var text = JSON.stringify(state.data, null, 2) + '\n';
    api('/contents/' + CONTENT_PATH, {
      method: 'PUT',
      body: { message: 'コンテンツを更新', content: b64FromText(text), sha: state.sha, branch: state.cfg.branch }
    }).then(function (j) {
      state.sha = j.content.sha;
      state.dirty = false;
      setStatus('保存しました。1〜2分でサイトに反映されます。');
    }).catch(function (e) {
      btn.disabled = false;
      setStatus(e.message, true);
      alert(e.message);
    });
  }

  /* 画像を縮小して JPEG にする */
  function shrink(file) {
    return new Promise(function (resolve, reject) {
      var img = new Image();
      img.onload = function () {
        var s = Math.min(1, MAX_IMG / Math.max(img.width, img.height));
        var c = document.createElement('canvas');
        c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
        var ctx = c.getContext('2d');
        ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, c.width, c.height);
        ctx.drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL('image/jpeg', 0.85));
      };
      img.onerror = function () { reject(new Error('画像を読み込めませんでした')); };
      img.src = URL.createObjectURL(file);
    });
  }

  function uploadImage(file) {
    if (state.local) return Promise.reject(new Error('お試しモードでは画像をアップロードできません。GitHub に接続してください。'));
    return shrink(file).then(function (dataUrl) {
      var d = new Date();
      var stamp = d.toISOString().replace(/[-:T]/g, '').slice(0, 14);
      var path = UPLOAD_DIR + stamp + '-' + Math.random().toString(36).slice(2, 7) + '.jpg';
      return api('/contents/' + path, {
        method: 'PUT',
        body: { message: '画像を追加', content: dataUrl.split(',')[1], branch: state.cfg.branch }
      }).then(function () { state.previews[path] = dataUrl; return path; });
    });
  }

  /* ---------- フォーム部品 ---------- */
  function imgSrc(path) {
    if (!path) return '';
    if (state.previews[path]) return state.previews[path];
    if (/^https?:/i.test(path)) return path;
    return '../' + path;
  }

  function field(obj, f) {
    var type = f.type || 'text';
    var wrapCls = f.full || type === 'textarea' || type === 'long' || type === 'image' ? 'full' : '';
    if (type === 'image') return imageField(obj, f, wrapCls);
    var input;
    if (type === 'textarea' || type === 'long') {
      input = h('textarea', { class: type === 'long' ? 'long' : '' });
    } else if (type === 'select') {
      input = h('select', null, f.options().map(function (o) { return h('option', { value: o.value, text: o.label }); }));
    } else {
      input = h('input', { type: type === 'url' ? 'url' : 'text', placeholder: f.placeholder || '' });
    }
    input.value = obj[f.k] == null ? '' : obj[f.k];
    input.addEventListener('input', function () {
      obj[f.k] = input.value; markDirty();
      if (f.onChange) f.onChange(input.value);
    });
    return h('label', { class: wrapCls }, [f.label, input]);
  }

  function imageField(obj, f, cls) {
    var prev = h('div', { class: 'img-prev' });
    var path = h('input', { type: 'text', placeholder: 'assets/uploads/… または https://…', 'aria-label': f.label + 'のパスまたはURL' });
    var file = h('input', { type: 'file', accept: 'image/*', 'aria-label': f.label + 'を選ぶ' });
    function paint() {
      prev.textContent = '';
      var src = imgSrc(obj[f.k]);
      if (src) prev.appendChild(h('img', { src: src, alt: '' }));
      else prev.textContent = '画像なし';
      path.value = obj[f.k] || '';
    }
    path.addEventListener('change', function () { obj[f.k] = path.value.trim(); markDirty(); paint(); });
    file.addEventListener('change', function () {
      if (!file.files[0]) return;
      setStatus('画像をアップロード中…', true);
      uploadImage(file.files[0]).then(function (p) {
        obj[f.k] = p; markDirty(); paint();
        setStatus('画像を追加しました。「保存して公開」で反映されます。', true);
      }).catch(function (e) { alert(e.message); setStatus(e.message, true); });
      file.value = '';
    });
    var clear = h('button', { class: 'btn small danger', type: 'button', text: '画像を外す', onclick: function () { obj[f.k] = ''; markDirty(); paint(); } });
    paint();
    return h('div', { class: cls }, [
      h('p', { style: 'margin:0 0 6px;font-size:13px;font-weight:700', text: f.label }),
      h('div', { class: 'img-field' }, [prev, h('div', { class: 'img-ctrl' }, [file, path, h('div', null, [clear])])])
    ]);
  }

  function objectCard(title, obj, fields) {
    return h('div', { class: 'card' }, [
      title ? h('div', { class: 'card-head' }, [h('p', { text: title })]) : null,
      h('div', { class: 'fields' }, fields.map(function (f) { return field(obj, f); }))
    ]);
  }

  /* 並べ替え・削除つきのリスト。filter を渡すと条件に合うものだけ表示 */
  function listEditor(arr, fields, opt) {
    var box = h('div');
    function draw() {
      box.textContent = '';
      var idx = [];
      arr.forEach(function (it, i) { if (!opt.filter || opt.filter(it)) idx.push(i); });
      if (!idx.length) box.appendChild(h('p', { class: 'card', text: 'まだありません。下のボタンから追加できます。' }));
      idx.forEach(function (i, n) {
        var it = arr[i];
        function move(dir) {
          var j = idx[n + dir]; if (j === undefined) return;
          var t = arr[i]; arr[i] = arr[j]; arr[j] = t; markDirty(); draw();
        }
        box.appendChild(h('div', { class: 'card' }, [
          h('div', { class: 'card-head' }, [
            h('p', { text: opt.title(it, n) }),
            h('div', { class: 'card-tools' }, [
              h('button', { class: 'btn small dark', type: 'button', text: '↑', 'aria-label': '上へ', disabled: n === 0, onclick: function () { move(-1); } }),
              h('button', { class: 'btn small dark', type: 'button', text: '↓', 'aria-label': '下へ', disabled: n === idx.length - 1, onclick: function () { move(1); } }),
              h('button', { class: 'btn small danger', type: 'button', text: '削除', onclick: function () {
                if (opt.beforeDelete && !opt.beforeDelete(it)) return;
                if (!confirm('「' + opt.title(it, n) + '」を削除しますか？')) return;
                arr.splice(i, 1); markDirty(); draw();
              } })
            ])
          ]),
          h('div', { class: 'fields' }, fields.map(function (f) { return field(it, f); }))
        ]));
      });
      box.appendChild(h('button', { class: 'btn', type: 'button', text: '＋ ' + opt.addLabel, onclick: function () {
        arr.push(opt.make()); markDirty(); draw();
        var cards = box.querySelectorAll('.card'); var last = cards[cards.length - 1];
        if (last) { last.scrollIntoView({ behavior: 'smooth', block: 'center' }); var inp = last.querySelector('input,textarea'); if (inp) inp.focus({ preventScroll: true }); }
      } }));
    }
    draw();
    return box;
  }

  /* ---------- 各タブ ---------- */
  function catOptions() { return state.data.categories.map(function (c) { return { value: c.id, label: c.label + '（' + c.en + '）' }; }); }

  var TABS = [
    { id: 'site', label: 'サイト基本', render: function (d) {
      return [h('h2', { text: 'サイト基本' }), h('p', { class: 'lead', text: 'トップの見出しまわりと表示名です。' }),
        objectCard(null, d.site, [
          { k: 'name', label: '表示名（ロゴ・フッター）' },
          { k: 'catch', label: 'キャッチコピー' },
          { k: 'catchEn', label: '英語のひとこと', full: true },
          { k: 'intro', label: 'トップの紹介文', type: 'textarea' },
          { k: 'heroImage', label: 'メイン写真', type: 'image' }
        ])];
    } },
    { id: 'profile', label: '自己紹介', render: function (d) {
      return [h('h2', { text: '自己紹介' }), h('p', { class: 'lead', text: '改行はそのまま表示されます。' }),
        objectCard(null, d.profile, [
          { k: 'headline', label: '一言キャッチ', type: 'textarea' },
          { k: 'body', label: '自己紹介文', type: 'textarea' }
        ]),
        h('h2', { text: 'プロフィール表', style: 'font-size:18px;margin:32px 0 12px' }),
        listEditor(d.profile.items, [{ k: 'label', label: '項目名（英字推奨）' }, { k: 'value', label: '内容' }], {
          title: function (it) { return it.label || '（項目）'; }, addLabel: '項目を追加', make: function () { return { label: '', value: '' }; }
        })];
    } },
    { id: 'categories', label: '作品ジャンル', render: function (d) {
      return [h('h2', { text: '作品ジャンル' }), h('p', { class: 'lead', text: 'トップの FAVORITES に並ぶカードです。ID はページのURL（works.html?c=ID）になるので、半角英数字にしてください。' }),
        listEditor(d.categories, [
          { k: 'label', label: 'ジャンル名' }, { k: 'en', label: '英語表記（大きく表示）' },
          { k: 'id', label: 'ID（半角英数字）' },
          { k: 'description', label: '説明', type: 'textarea' },
          { k: 'image', label: 'カード画像（なくてもOK）', type: 'image' }
        ], {
          title: function (it) { return (it.label || '（ジャンル）') + ' / ' + (it.id || ''); }, addLabel: 'ジャンルを追加',
          make: function () { return { id: newId('cat'), label: '', en: '', description: '', image: '' }; },
          beforeDelete: function (it) {
            var n = d.works.filter(function (w) { return w.category === it.id; }).length;
            return !n || confirm('このジャンルには作品が ' + n + ' 件あります。作品は残りますが、一覧に表示されなくなります。続けますか？');
          }
        })];
    } },
    { id: 'works', label: '作品と感想', render: function (d) {
      if (!state.workFilter && d.categories[0]) state.workFilter = d.categories[0].id;
      var sel = h('select', null, catOptions().map(function (o) { return h('option', { value: o.value, text: o.label }); }));
      sel.value = state.workFilter;
      sel.addEventListener('change', function () { state.workFilter = sel.value; renderPanel(); });
      return [h('h2', { text: '作品と感想' }), h('p', { class: 'lead', text: '作品名をクリックすると、ここで書いた感想がサイトに表示されます。' }),
        h('div', { class: 'filter' }, [h('label', null, ['表示するジャンル', sel])]),
        listEditor(d.works, [
          { k: 'title', label: '作品名', full: true },
          { k: 'creator', label: '作者・監督など' }, { k: 'year', label: '年' },
          { k: 'category', label: 'ジャンル', type: 'select', options: catOptions },
          { k: 'review', label: '感想', type: 'long' },
          { k: 'image', label: '画像（なくてもOK）', type: 'image' }
        ], {
          filter: function (w) { return w.category === state.workFilter; },
          title: function (it, n) { return String(n + 1).padStart(2, '0') + '　' + (it.title || '（作品名）'); },
          addLabel: '作品を追加',
          make: function () { return { id: newId('w'), category: state.workFilter, title: '', creator: '', year: '', review: '', image: '' }; }
        })];
    } },
    { id: 'photos', label: '私の写真', render: function (d) {
      return [h('h2', { text: '私の写真' }), h('p', { class: 'lead', text: '7枚ごとに大小の並びがくり返されます。' }),
        listEditor(d.photos, [{ k: 'image', label: '写真', type: 'image' }, { k: 'caption', label: 'ひとこと（任意）', full: true }], {
          title: function (it, n) { return '写真 ' + (n + 1); }, addLabel: '写真を追加', make: function () { return { image: '', caption: '' }; }
        })];
    } },
    { id: 'sweets', label: 'おすすめスイーツ', render: function (d) {
      return [h('h2', { text: 'おすすめスイーツ' }), h('p', { class: 'lead', text: '' }),
        listEditor(d.sweets, [
          { k: 'name', label: 'スイーツ名' }, { k: 'price', label: '価格' },
          { k: 'shop', label: 'お店の名前' }, { k: 'area', label: 'エリア' },
          { k: 'point', label: 'おすすめポイント', type: 'textarea' },
          { k: 'image', label: '写真', type: 'image' }
        ], {
          title: function (it, n) { return 'No.' + String(n + 1).padStart(2, '0') + '　' + (it.name || ''); }, addLabel: 'スイーツを追加',
          make: function () { return { name: '', shop: '', area: '', price: '', point: '', image: '' }; }
        })];
    } },
    { id: 'qa', label: 'Q&A', render: function (d) {
      return [h('h2', { text: 'Q&A' }), h('p', { class: 'lead', text: '' }),
        listEditor(d.qa, [{ k: 'q', label: '質問', full: true }, { k: 'a', label: '回答', type: 'textarea' }], {
          title: function (it) { return 'Q. ' + (it.q || ''); }, addLabel: '質問を追加', make: function () { return { q: '', a: '' }; }
        })];
    } },
    { id: 'sns', label: 'SNS', render: function (d) {
      return [h('h2', { text: 'SNS' }), h('p', { class: 'lead', text: 'フッターのボタンです。URL は https:// から入れてください。' }),
        listEditor(d.sns, [{ k: 'label', label: 'ボタンの文字' }, { k: 'url', label: 'URL', type: 'url', placeholder: 'https://' }], {
          title: function (it) { return it.label || '（SNS）'; }, addLabel: 'SNSを追加', make: function () { return { label: '', url: '' }; }
        })];
    } }
  ];

  function renderTabs() {
    var nav = $('tabs'); nav.textContent = '';
    TABS.forEach(function (t) {
      nav.appendChild(h('button', { type: 'button', text: t.label, 'aria-current': t.id === state.tab ? 'true' : 'false', onclick: function () { state.tab = t.id; renderTabs(); renderPanel(); window.scrollTo(0, 0); } }));
    });
  }
  function renderPanel() {
    var p = $('panel'); p.textContent = '';
    var t = TABS.filter(function (x) { return x.id === state.tab; })[0];
    t.render(state.data).forEach(function (n) { if (n) p.appendChild(n); });
  }

  function ensureShape(d) {
    d.site = d.site || {}; d.profile = d.profile || {}; d.profile.items = d.profile.items || [];
    ['categories', 'works', 'photos', 'sweets', 'qa', 'sns'].forEach(function (k) { d[k] = d[k] || []; });
  }

  function start() {
    ensureShape(state.data);
    $('login').hidden = true; $('app').hidden = false;
    setStatus(state.local ? 'お試しモード（保存はできません。「JSONを書き出す」で取り出せます）' : '接続済み：' + state.cfg.repo + '（' + state.cfg.branch + '）');
    renderTabs(); renderPanel();
  }

  /* ---------- 起動 ---------- */
  function guessRepo() {
    var m = location.hostname.match(/^([^.]+)\.github\.io$/);
    if (!m) return '';
    var seg = location.pathname.split('/').filter(Boolean)[0];
    return m[1] + '/' + (seg && seg !== 'admin' ? seg : m[1] + '.github.io');
  }

  function showLogin(msg) {
    $('app').hidden = true; $('login').hidden = false;
    var f = $('loginForm');
    var saved = state.cfg || {};
    f.repo.value = saved.repo || guessRepo();
    f.branch.value = saved.branch || 'main';
    if (msg) setStatus(msg, true);
  }

  $('loginForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var f = e.target;
    state.cfg = { repo: f.repo.value.trim().replace(/^https:\/\/github\.com\//, '').replace(/\/$/, ''), branch: f.branch.value.trim(), token: f.token.value.trim() };
    loadFromGitHub().then(function () {
      localStorage.setItem(LS_KEY, JSON.stringify(state.cfg));
      start();
    }).catch(function (err) { setStatus(err.message, true); alert(err.message); });
  });

  // お試しモード（トークンなし）：?local をつけて開く
  var loginForm = $('loginForm');
  loginForm.appendChild(h('button', { class: 'btn ghost', type: 'button', style: 'color:#000', text: 'トークンなしで試す（保存なし）', onclick: function () {
    state.local = true; loadLocal().then(start).catch(function (e) { alert(e.message); });
  } }));

  $('saveBtn').addEventListener('click', save);
  $('exportBtn').addEventListener('click', function () {
    if (!state.data) return;
    var blob = new Blob([JSON.stringify(state.data, null, 2) + '\n'], { type: 'application/json' });
    var a = h('a', { href: URL.createObjectURL(blob), download: 'content.json' });
    document.body.appendChild(a); a.click(); a.remove();
  });
  window.addEventListener('beforeunload', function (e) { if (state.dirty && !state.local) { e.preventDefault(); e.returnValue = ''; } });
  document.addEventListener('keydown', function (e) { if ((e.metaKey || e.ctrlKey) && e.key === 's') { e.preventDefault(); save(); } });

  // ログアウト
  $('status').insertAdjacentElement('afterend', h('button', { class: 'btn ghost small', type: 'button', text: '接続を解除', onclick: function () {
    if (state.dirty && !confirm('未保存の変更があります。解除しますか？')) return;
    localStorage.removeItem(LS_KEY); location.reload();
  } }));

  try { state.cfg = JSON.parse(localStorage.getItem(LS_KEY) || 'null'); } catch (e) { state.cfg = null; }
  if (new URLSearchParams(location.search).has('local')) {
    state.local = true; loadLocal().then(start).catch(function (e) { showLogin(e.message); });
  } else if (state.cfg && state.cfg.token) {
    loadFromGitHub().then(start).catch(function (e) { showLogin(e.message); });
  } else {
    showLogin();
  }
})();
