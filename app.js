/* Mnemora v6 — 纯前端、无后端
   默认零第三方请求；只有用户主动添加字体直链、或在自定义 CSS 里写 url() 时才会发起外部请求。 */
(function () {
  'use strict';

  var KEY_NOTES = 'fanwai.notes.v1';
  var KEY_PREF = 'fanwai.pref.v1';
  var KEY_FOLDERS = 'memo.folders.v1';
  var KEY_FONT = 'memo.font.v1';
  var KEY_PROFILE = 'memo.profile.v1';
  var DB_NAME = 'mnemora.files.v1';
  var DB_STORE = 'files';
  var NS = 'http://www.w3.org/2000/svg';
  var XLINK = 'http://www.w3.org/1999/xlink';

  function $(sel, root) { return (root || document).querySelector(sel); }
  function pad(n) { return n < 10 ? '0' + n : '' + n; }
  function uid() {
    if (window.crypto && crypto.randomUUID) return crypto.randomUUID();
    return 'n-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 10);
  }
  function el(tag, cls, text) {
    var node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }
  function icon(id) {
    var svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    var use = document.createElementNS(NS, 'use');
    use.setAttribute('href', '#' + id);
    use.setAttributeNS(XLINK, 'xlink:href', '#' + id);
    svg.appendChild(use);
    return svg;
  }

  /* ---------------- 时间 ---------------- */
  function formatAbs(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fileStamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  /* ---------------- 默认美化：完整参考清单 ----------------
     分组注释列出可改的选择器与变量，照着改就能自己写 CSS。 */
  var DEFAULT_CSS = [
    '/* ============================================================',
    '   Mnemora 自定义 CSS · 完整参考清单',
    '   改这里的内容即时生效；不想要就点「清空」。',
    '   可改的变量：--bg 背景 / --surface 浅底 / --ink 主文字',
    '              --ink-title 标题色 / --ink-body 正文色',
    '              --ink-2 次要 / --ink-3 弱化 / --ink-4 极浅',
    '              --line 分隔线 / --line-2 边框 / --radius 圆角',
    '   ============================================================ */',
    '',
    '/* ---------- 1. 顶栏 / 搜索 / 排序 ---------- */',
    '/* .topbar              列表页顶栏（含状态栏安全区）',
    '   .topbar__row        品牌与右侧按钮那一行',
    '   .brand              左上角 Mnemora 文字（侧边栏热键）',
    '   .topbar__actions     设置 / 新增按钮容器',
    '   .icon-btn           所有 44px 图标按钮',
    '   .searchbar          搜索框外框',
    '   .searchbar__icon    搜索放大镜',
    '   .searchbar__input   搜索输入文字',
    '   .sortbar            排序那一行',
    '   .select             排序下拉',
    '   .sortbar__dir       升/降序按钮',
    '   .sortbar__order     调整顺序按钮',
    '   .sortbar__count     右上角条数 */',
    '.topbar, .subbar { border-bottom-color: #f0f0f0; }',
    '.searchbar { background: #f7f7f7; }',
    '',
    '/* ---------- 2. 子页导航条（编辑页 / 设置页共用） ---------- */',
    '/* .subbar              固定在顶部的返回栏',
    '   .subbar__title      返回栏标题',
    '   .subbar__actions    返回栏右侧按钮组 */',
    '.subbar { background: #fdfdfd; }',
    '',
    '/* ---------- 3. 列表条目：上至下 标题 - 内容 - 时间 ---------- */',
    '/* .note-list           列表容器',
    '   .note-item           每一条（可改 padding / border / border-radius）',
    '   .note-item:active    按下时的底色',
    '   .note-item.is-dragging      拖拽中的半透明态',
    '   .note-item.is-drop-before / .is-drop-after  拖拽落点指示',
    '   .note-item__grip     自定义顺序的拖动手柄',
    '   .note-item__body     标题+内容+时间的可点击区域',
    '   .note-item__title    标题（可用 font-size / letter-spacing）',
    '   .note-item__title.is-untitled  无标题时的灰色占位',
    '   .note-item__excerpt  内容摘要（单行省略）',
    '   .note-item__time     时间（可改 font-size / color）',
    '   .note-item__copy     一键复制按钮 */',
    '.note-item { border-radius: 0; }',
    '.note-item:active { background: var(--surface); }',
    '.note-item__time { letter-spacing: .04em; }',
    '',
    '/* ---------- 4. 空状态 / 当前档案夹 ---------- */',
    '/* .crumb / .crumb__name / .crumb__back  当前档案夹指示条',
    '   .empty / .empty__title / .empty__hint  空列表占位',
    '   .drag-hint          拖拽排序提示 */',
    '.empty__title { letter-spacing: .04em; }',
    '',
    '/* ---------- 5. 备忘录编辑页（内容页也能美化） ---------- */',
    '/* #view-editor         整个编辑页视图',
    '   .form               无框表单容器（可改 padding / background）',
    '   .form__title         标题输入区（可改字号 / 字重 / 字距）',
    '   .form__content        正文输入区（可改行距 / 颜色 / 字距）',
    '   .form__title::placeholder / .form__content::placeholder  占位灰字',
    '   注意：字号与颜色由「外观」设置统一控制，',
    '         在这里写 font-size / color 会覆盖设置项。 */',
    '.form { background: transparent; }',
    '.form__content { letter-spacing: .01em; }',
    '',
    '/* ---------- 6. 设置页 ---------- */',
    '/* .settings / .settings__heading / .settings__desc',
    '   .setting-row            每一条设置行',
    '   .setting-row__label     左标签',
    '   .setting-row__value     右值',
    '   .stepper / .stepper__btn / .stepper__value  字号步进器',
    '   .color-pick / .color-pick__swatch / .color-pick__hex  颜色取色器',
    '   .export-check          导出包含本地文件的圆形勾选框',
    '   .btn / .btn--block / .btn--solid  按钮 */',
    '.settings .setting-row:last-of-type { border-bottom: 0; }',
    '',
    '/* ---------- 7. 自定义 CSS 折叠栏与样式库 ---------- */',
    '/* .css-block / .css-block__head     折叠栏标题',
    '   .css-block__editor    代码输入框（跟随全局字体与字号）',
    '   .css-block__tools / .css-block__hint',
    '   .preset-block / .preset-block__head / .preset-list',
    '   .preset-row / .preset-row__main / .preset-row__meta / .preset-row__btn */',
    '',
    '/* ---------- 8. 侧边栏抽屉与个人资料卡 ---------- */',
    '/* .drawer / .drawer__head / .drawer__title / .drawer__list',
    '   .folder-row / .folder-row__name / .folder-row__count',
    '   .profile                 底部资料卡',
    '   .profile__avatar / img  圆形头像',
    '   .profile__name           黑色昵称',
    '   .profile__sign           灰色签名 */',
    '.drawer__title { letter-spacing: .18em; }',
    '',
    '/* ---------- 9. 弹窗 / 提示条 / 字体面板 ---------- */',
    '/* .overlay / .dialog / .dialog__title / .dialog__body',
    '   .dialog__input / .dialog__list / .dialog__option',
    '   .dialog__actions / .dialog__actions--col',
    '   .font-list / .font-row / .font-row__name / .font-row__url',
    '   .toast                   底部提示条 */',
    '.btn, .stepper__btn, .color-pick__hex { border-radius: 6px; }',
    '',
    '/* 提示：CSS 里的 url() 会发起外部请求，默认零请求只在',
    '   不写 url()、不添加字体直链时成立。 */'
  ].join('\n');

  /* 内置样式一：MnemoVio — 可爱柔和简约 ins 系 */
  var CSS_MNEMOVIO = [
    '/* MnemoVio — 可爱柔和 · 简约 ins 系 */',
    ':root {',
    '  --bg: #fdfbf9;',
    '  --surface: #f6f1ec;',
    '  --ink: #4a4440;',
    '  --ink-2: #7d736c;',
    '  --ink-3: #a89c94;',
    '  --ink-4: #c9beb6;',
    '  --line: #f0e9e3;',
    '  --line-2: #e6ddd5;',
    '  --radius: 14px;',
    '}',
    'body { background: #f7f2ee; }',
    '.app-shell { border-left: 0; border-right: 0; }',
    '.topbar, .subbar { background: var(--bg); border-bottom-color: var(--line); }',
    '.brand { letter-spacing: .1em; }',
    '.searchbar { background: var(--surface); border-color: var(--line); border-radius: 14px; }',
    '.note-item { margin: 0 12px; padding-left: 12px; padding-right: 12px;',
    '  border-bottom: 0; border-radius: 14px; background: var(--bg); }',
    '.note-item + .note-item { margin-top: 8px; }',
    '.note-item__title { letter-spacing: .03em; }',
    '.note-item__time { letter-spacing: .06em; }',
    '.crumb { background: var(--surface); border-bottom: 0; border-radius: 14px; }',
    '.form__title { letter-spacing: .02em; }',
    '.form__content { letter-spacing: .02em; }',
    '.btn, .css-block__editor, .color-pick__hex, .stepper__btn { border-radius: 14px; }',
    '.css-block__editor { background: var(--surface); border-color: var(--line); }',
    '.drawer { border-right-color: var(--line); }',
    '.profile__avatar { border-color: var(--line-2); }',
    '.dialog { border-color: var(--line); border-radius: 18px; }',
    '.toast { border-radius: 14px; }'
  ].join('\n');

  /* 内置样式二：MnemoNox — Mnemora 原生夜间 */
  var CSS_MNEMONOX = [
    '/* MnemoNox — Mnemora 原生夜间 */',
    ':root {',
    '  --bg: #191a1d;',
    '  --surface: #222428;',
    '  --ink: #e9e9e9;',
    '  --ink-title: #e9e9e9;',
    '  --ink-body: #dedede;',
    '  --ink-2: #bdbdbd;',
    '  --ink-3: #9a9a9a;',
    '  --ink-4: #7d7d7d;',
    '  --line: #2d2f33;',
    '  --line-2: #3a3d42;',
    '  --radius: 8px;',
    '  color-scheme: dark;',
    '}',
    'body { background: #101113; }',
    '.app-shell { border-left-color: var(--line); border-right-color: var(--line); }',
    '.topbar, .subbar { background: var(--bg); border-bottom-color: var(--line); }',
    '.searchbar, .crumb, .css-block__editor, .dialog__input { background: var(--surface); border-color: var(--line); }',
    '.searchbar__input, .form__title, .form__content, .css-block__editor,',
    '.color-pick__hex, .dialog__input, #search { color: var(--ink); }',
    '.brand, .note-item__title, .form__title { color: var(--ink-title); }',
    '.note-item__excerpt, .form__content { color: var(--ink-body); }',
    '.note-item__excerpt { opacity: .85; }',
    '.note-item__excerpt.is-placeholder { color: var(--ink-4); opacity: 1; }',
    '.note-item__time { color: var(--ink-3); }',
    '.note-item__title.is-untitled { color: var(--ink-3); }',
    '.note-item, .setting-row, .preset-row, .font-row, .folder-row, .dialog__option { border-bottom-color: var(--line); }',
    '.note-item:active, .folder-row.is-active { background: var(--surface); }',
    '.btn, .stepper__btn { border-color: var(--line-2); }',
    '.btn--solid { background: var(--ink); color: var(--bg); border-color: var(--ink); }',
    '.dialog, .drawer { background: var(--bg); border-color: var(--line); }',
    '.dialog__actions, .dialog__head, .dialog__list, .drawer__head, .profile { border-color: var(--line); }',
    '.dialog__option { border-bottom-color: var(--line); }',
    '.toast { background: var(--ink); color: var(--bg); }',
    '.export-check:checked { background: var(--ink); border-color: var(--ink); }',
    '.export-check:checked::after { border-right-color: var(--bg); border-bottom-color: var(--bg); }'
  ].join('\n');

  function defaultPresets() {
    return [
      { id: 'preset-base', name: 'MnemoBase', desc: '原生参考清单', css: DEFAULT_CSS },
      { id: 'preset-vio', name: 'MnemoVio', desc: '可爱柔和 · ins 系', css: CSS_MNEMOVIO },
      { id: 'preset-nox', name: 'MnemoNox', desc: '原生夜间', css: CSS_MNEMONOX }
    ];
  }

  /* ---------------- 存储 ---------------- */
  var notes = [];
  var folders = [];
  var pref = { sortKey: 'updatedAt', sortDir: 'desc', view: 'all', folderPrefs: {} };
  var storageOK = true;
  var FALLBACK_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif';
  var MIN_SCALE = 0.75, MAX_SCALE = 1.3, SCALE_STEP = 0.05;
  var DEFAULT_TITLE_COLOR = '#111111', DEFAULT_BODY_COLOR = '#111111';
  var fontState = {
    fonts: [], activeId: null, scale: 1,
    titleColor: DEFAULT_TITLE_COLOR, bodyColor: DEFAULT_BODY_COLOR,
    css: DEFAULT_CSS, presets: defaultPresets(), exportFiles: true
  };
  var customFaces = [];
  var fontDataCache = {};   // id -> dataURL，本地字体上传后缓存在内存
  var profile = { name: '@mnemora_01', sign: '天氣好不好 你好不好', hasAvatar: false };
  var avatarData = '';

  function normalizeNote(n) {
    var created = Number(n.createdAt);
    if (!Number.isFinite(created) || created <= 0) created = Date.now();
    var updated = Number(n.updatedAt);
    if (!Number.isFinite(updated) || updated <= 0) updated = created;
    var order = Number(n.order);
    return {
      id: String(n.id || uid()),
      title: typeof n.title === 'string' ? n.title : '',
      content: typeof n.content === 'string' ? n.content : '',
      createdAt: created, updatedAt: updated,
      order: Number.isFinite(order) ? order : 0,
      folderId: (n.folderId == null || n.folderId === '') ? null : String(n.folderId)
    };
  }
  function normalizeFolder(f) {
    return {
      id: String(f.id || uid()),
      name: typeof f.name === 'string' ? f.name : '未命名',
      order: Number(f.order) || 0,
      createdAt: Number(f.createdAt) || Date.now()
    };
  }
  function loadNotes() {
    try {
      var raw = localStorage.getItem(KEY_NOTES);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(function (n) { return n && typeof n === 'object'; }).map(normalizeNote) : [];
    } catch (e) { return []; }
  }
  function loadFolders() {
    try {
      var raw = localStorage.getItem(KEY_FOLDERS);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      return Array.isArray(arr) ? arr.filter(function (f) { return f && typeof f === 'object'; }).map(normalizeFolder) : [];
    } catch (e) { return []; }
  }
  function loadPref() {
    var base = { sortKey: 'updatedAt', sortDir: 'desc', view: 'all', folderPrefs: {} };
    try {
      var raw = localStorage.getItem(KEY_PREF);
      if (!raw) return base;
      var p = JSON.parse(raw);
      if (['updatedAt', 'createdAt', 'title', 'custom'].indexOf(p.sortKey) >= 0) base.sortKey = p.sortKey;
      if (p.sortDir === 'asc') base.sortDir = 'asc';
      if (typeof p.view === 'string') base.view = p.view;
      if (p.folderPrefs && typeof p.folderPrefs === 'object') base.folderPrefs = p.folderPrefs;
      return base;
    } catch (e) { return base; }
  }
  function saveNotes() {
    try { localStorage.setItem(KEY_NOTES, JSON.stringify(notes)); return true; }
    catch (e) { storageOK = false; toast('无法保存：浏览器存储不可用'); return false; }
  }
  function saveFolders() {
    try { localStorage.setItem(KEY_FOLDERS, JSON.stringify(folders)); return true; }
    catch (e) { storageOK = false; toast('无法保存：浏览器存储不可用'); return false; }
  }
  function savePref() {
    try { localStorage.setItem(KEY_PREF, JSON.stringify(pref)); } catch (e) { /* 忽略 */ }
  }
  function persistCurrentPref() {
    pref.folderPrefs[pref.view] = { sortKey: pref.sortKey, sortDir: pref.sortDir };
    savePref();
  }
  function ensureOrders() {
    var used = {};
    notes.forEach(function (n) {
      if (!Number.isFinite(n.order) || used[n.order]) n.order = 0;
      else used[n.order] = true;
    });
    var sorted = notes.slice().sort(function (a, b) { return a.order - b.order || a.createdAt - b.createdAt; });
    sorted.forEach(function (n, i) { n.order = i; });
    if (sorted.length) saveNotes();
  }
  function ensureFolderOrders() {
    folders.slice().sort(function (a, b) { return a.order - b.order || a.createdAt - b.createdAt; })
      .forEach(function (f, i) { f.order = i; });
    if (folders.length) saveFolders();
  }
  function cleanupFolderRefs() {
    var ids = {};
    folders.forEach(function (f) { ids[f.id] = true; });
    notes.forEach(function (n) { if (n.folderId && !ids[n.folderId]) n.folderId = null; });
    if (pref.view !== 'all' && pref.view !== 'unfiled' && !ids[pref.view]) pref.view = 'all';
  }
  function findNote(id) {
    for (var i = 0; i < notes.length; i++) if (notes[i].id === id) return notes[i];
    return null;
  }
  function findFolder(id) {
    for (var i = 0; i < folders.length; i++) if (folders[i].id === id) return folders[i];
    return null;
  }
  function viewName() {
    if (pref.view === 'all') return '全部备忘录';
    if (pref.view === 'unfiled') return '未分类';
    var f = findFolder(pref.view);
    return f ? f.name : '未分类';
  }

  /* ---------------- IndexedDB：本地字体 / 头像 ---------------- */
  function openDB() {
    return new Promise(function (resolve, reject) {
      if (!window.indexedDB) { reject(new Error('IndexedDB 不可用')); return; }
      var r = indexedDB.open(DB_NAME, 1);
      r.onupgradeneeded = function () { if (!r.result.objectStoreNames.contains(DB_STORE)) r.result.createObjectStore(DB_STORE); };
      r.onsuccess = function () { resolve(r.result); };
      r.onerror = function () { reject(r.error || new Error('打开失败')); };
    });
  }
  function idbPut(key, val) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).put(val, key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); reject(tx.error); };
      });
    });
  }
  function idbGet(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve, reject) {
        var tx = db.transaction(DB_STORE, 'readonly');
        var q = tx.objectStore(DB_STORE).get(key);
        q.onsuccess = function () { db.close(); resolve(q.result); };
        q.onerror = function () { db.close(); reject(q.error); };
      });
    });
  }
  function idbDelete(key) {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var tx = db.transaction(DB_STORE, 'readwrite');
        tx.objectStore(DB_STORE).delete(key);
        tx.oncomplete = function () { db.close(); resolve(); };
        tx.onerror = function () { db.close(); resolve(); };
      });
    }).catch(function () {});
  }
  function idbAll() {
    return openDB().then(function (db) {
      return new Promise(function (resolve) {
        var out = {};
        var tx = db.transaction(DB_STORE, 'readonly');
        var store = tx.objectStore(DB_STORE);
        var q = store.openCursor();
        q.onsuccess = function () {
          var c = q.result;
          if (c) { out[c.key] = c.value; c.continue(); }
          else { db.close(); resolve(out); }
        };
        q.onerror = function () { db.close(); resolve(out); };
      });
    }).catch(function () { return {}; });
  }

  /* ---------------- 字体 / 外观 ---------------- */
  function clampScale(v) {
    if (!Number.isFinite(v)) return 1;
    return Number(Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(v / SCALE_STEP) * SCALE_STEP)).toFixed(2));
  }
  function normalizeFontItem(f) {
    var kind = f.kind === 'file' ? 'file' : 'url';
    return {
      id: String(f.id || uid()),
      name: typeof f.name === 'string' ? f.name.slice(0, 60) : '',
      url: typeof f.url === 'string' ? f.url.slice(0, 1000) : '',
      kind: kind,
      key: typeof f.key === 'string' ? f.key.slice(0, 200) : '',
      ext: typeof f.ext === 'string' ? f.ext.slice(0, 10) : '',
      createdAt: Number(f.createdAt) || Date.now()
    };
  }
  function normalizePreset(p) {
    return {
      id: String(p.id || uid()),
      name: typeof p.name === 'string' ? p.name.slice(0, 60) : '未命名',
      desc: typeof p.desc === 'string' ? p.desc.slice(0, 60) : '',
      css: typeof p.css === 'string' ? p.css.slice(0, 20000) : ''
    };
  }
  function normalizeColor(s, def) {
    if (typeof s !== 'string') return def;
    var v = s.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    return /^#[0-9a-f]{6}$/.test(v) ? v : def;
  }
  /* 旧数据迁移：v6 的默认清单带 6px 圆角、夜间主题缺 --ink-title/--ink-body */
  function migrateCssText(css) {
    if (typeof css !== 'string') return css;
    if (css.indexOf('MnemoNox — Mnemora 原生夜间') >= 0 && css.indexOf('--ink-title') < 0) return CSS_MNEMONOX;
    if (css.indexOf('Mnemora 自定义 CSS · 完整参考清单') >= 0)
      return css.replace('.note-item { border-radius: 6px; }', '.note-item { border-radius: 0; }');
    return css;
  }
  function normalizeFontState(d) {
    var base = {
      fonts: [], activeId: null, scale: 1,
      titleColor: DEFAULT_TITLE_COLOR, bodyColor: DEFAULT_BODY_COLOR,
      css: DEFAULT_CSS, presets: defaultPresets(), exportFiles: true
    };
    if (!d || typeof d !== 'object') return base;
    if (Array.isArray(d.fonts)) {
      base.fonts = d.fonts.filter(function (f) { return f && typeof f === 'object'; })
        .map(normalizeFontItem)
        .filter(function (f) { return f.name && (f.url || f.kind === 'file'); });
    }
    if (Array.isArray(d.presets)) {
      base.presets = d.presets.filter(function (p) { return p && typeof p === 'object' && typeof p.name === 'string'; })
        .map(normalizePreset)
        .map(function (p) { p.css = migrateCssText(p.css); return p; })
        .slice(0, 60);
    }
    if (typeof d.activeId === 'string') base.activeId = d.activeId;
    base.scale = clampScale(Number(d.scale));
    base.titleColor = normalizeColor(d.titleColor, DEFAULT_TITLE_COLOR);
    base.bodyColor = normalizeColor(d.bodyColor, DEFAULT_BODY_COLOR);
    base.css = migrateCssText(typeof d.css === 'string' ? d.css.slice(0, 20000) : DEFAULT_CSS);
    base.exportFiles = d.exportFiles !== false;
    if (!base.fonts.some(function (f) { return f.id === base.activeId; })) base.activeId = null;
    return base;
  }
  function loadFontState() {
    try {
      var raw = localStorage.getItem(KEY_FONT);
      return normalizeFontState(raw ? JSON.parse(raw) : null);
    } catch (e) { return normalizeFontState(null); }
  }
  function saveFontState() {
    try { localStorage.setItem(KEY_FONT, JSON.stringify(fontState)); }
    catch (e) { toast('字体设置无法保存：浏览器存储不可用'); }
  }
  function loadProfile() {
    try {
      var raw = localStorage.getItem(KEY_PROFILE);
      var d = raw ? JSON.parse(raw) : null;
      if (!d || typeof d !== 'object') return profile;
      return {
        name: typeof d.name === 'string' && d.name ? d.name.slice(0, 40) : profile.name,
        sign: typeof d.sign === 'string' ? d.sign.slice(0, 80) : profile.sign,
        hasAvatar: d.hasAvatar === true
      };
    } catch (e) { return profile; }
  }
  function saveProfile() {
    try { localStorage.setItem(KEY_PROFILE, JSON.stringify(profile)); } catch (e) { /* 忽略 */ }
  }
  function activeFont() {
    for (var i = 0; i < fontState.fonts.length; i++) if (fontState.fonts[i].id === fontState.activeId) return fontState.fonts[i];
    return null;
  }
  function findFont(id) {
    for (var i = 0; i < fontState.fonts.length; i++) if (fontState.fonts[i].id === id) return fontState.fonts[i];
    return null;
  }
  function validFontName(s) { return !!s && !/["',\\\n\r<>]/.test(s); }
  function fontUrlIsAllowed(url) {
    try {
      var u = new URL(url, location.href);
      if (u.protocol !== 'https:' && u.protocol !== 'http:') return false;
      if (u.protocol === 'http:' && location.protocol === 'https:') return false;
      return true;
    } catch (e) { return false; }
  }
  function fontSource(f) {
    var path = f.url;
    try { path = new URL(f.url, location.href).pathname; } catch (e) { /* 忽略 */ }
    var ext = (path.match(/\.([a-z0-9]+)$/i) || [])[1];
    var fmt = { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }[String(ext || '').toLowerCase()];
    return 'url(' + JSON.stringify(f.url) + ')' + (fmt ? ' format(' + JSON.stringify(fmt) + ')' : '');
  }
  function fontHost(f) {
    if (f.kind === 'file') return '本地文件 · ' + (f.ext || 'font').toUpperCase();
    try { return new URL(f.url, location.href).host; } catch (e) { return f.url; }
  }

  /* 输入类字号由 CSS 的 calc(N * var(--fs-unit)) 统一控制。
     页面已用 maximum-scale=1 禁止缩放，不再需要 zoom 视觉缩放（它会让 iOS 判定有效字号 <16px 而自动放大页面）。 */
  function applyVisualInputs() {
    autoGrowTitle();
    autoGrowContent();
  }
  function applyFontStack() {
    var f = activeFont();
    document.documentElement.style.setProperty('--font', f ? JSON.stringify(f.name) + ', ' + FALLBACK_STACK : FALLBACK_STACK);
  }
  function applyScale() {
    document.documentElement.style.setProperty('--fs-unit', fontState.scale + 'px');
    $('#font-scale-label').textContent = Math.round(fontState.scale * 100) + '%';
    $('#btn-font-smaller').disabled = fontState.scale <= MIN_SCALE + 0.001;
    $('#btn-font-larger').disabled = fontState.scale >= MAX_SCALE - 0.001;
    applyVisualInputs();
  }
  function applyFontFaces() {
    customFaces.forEach(function (face) { try { document.fonts.delete(face); } catch (e) { /* 忽略 */ } });
    customFaces = [];
    var f = activeFont();
    if (!f || !('FontFace' in window) || !document.fonts) return Promise.resolve(false);
    var work = f.kind === 'file'
      ? (fontDataCache[f.id] ? Promise.resolve(fontDataCache[f.id]) : idbGet(f.key || ('font:' + f.id)).then(function (v) {
          if (v && v.data) fontDataCache[f.id] = v.data;
          return v && v.data ? v.data : null;
        }).catch(function () { return null; }))
      : (fontUrlIsAllowed(f.url) ? Promise.resolve(f.url) : Promise.resolve(null));
    return work.then(function (src) {
      if (!src) return false;
      var fmt = f.kind === 'file' ? { woff2: 'woff2', woff: 'woff', ttf: 'truetype', otf: 'opentype' }[f.ext] : null;
      var desc = 'url(' + JSON.stringify(src) + ')' + (fmt ? ' format(' + JSON.stringify(fmt) + ')' : '');
      try {
        var face = new FontFace(f.name, desc);
        return face.load().then(function () {
          document.fonts.add(face);
          customFaces.push(face);
          return true;
        }).catch(function () { return false; });
      } catch (e) { return false; }
    });
  }
  function refreshFonts() { applyFontStack(); return applyFontFaces(); }
  function updateFontCurrent() {
    var f = activeFont();
    $('#font-current').textContent = f ? f.name : '系统默认';
  }
  function setFontScale(delta) {
    var next = clampScale(fontState.scale + delta);
    if (next === fontState.scale) return;
    fontState.scale = next;
    saveFontState();
    applyScale();
  }
  function syncColorInputs() {
    [['#color-title', '#color-title-hex', fontState.titleColor],
     ['#color-body', '#color-body-hex', fontState.bodyColor]].forEach(function (p) {
      $(p[0]).value = p[2];
      if (document.activeElement !== $(p[1])) $(p[1]).value = p[2];
    });
  }
  function applyColors() {
    /* 只在用户手动改过颜色时写入：默认色让主题的 :root 变量生效（修夜间主题标题/正文发黑）。
       #user-colors 排在 #user-css 之后，用户显式选色仍优先于主题。 */
    var node = $('#user-colors');
    var pinned = fontState.titleColor !== DEFAULT_TITLE_COLOR || fontState.bodyColor !== DEFAULT_BODY_COLOR;
    if (node) node.textContent = pinned
      ? ':root{--ink-title:' + fontState.titleColor + ';--ink-body:' + fontState.bodyColor + ';}'
      : '';
    syncColorInputs();
  }
  function setColor(which, value) {
    var c = normalizeColor(value, null);
    if (!c) return false;
    if (which === 'title') fontState.titleColor = c;
    else fontState.bodyColor = c;
    saveFontState();
    applyColors();
    return true;
  }
  function applyUserCss() {
    var node = $('#user-css');
    if (node) node.textContent = fontState.css;
    var editor = $('#css-editor');
    if (editor && document.activeElement !== editor) editor.value = fontState.css;
  }
  function setCss(text) {
    fontState.css = String(text).slice(0, 20000);
    saveFontState();
    $('#css-editor').value = fontState.css;
    applyUserCss();
  }
  function applyAppearance() {
    applyScale();
    applyColors();
    applyUserCss();
    applyFontStack();
    $('#export-files').checked = fontState.exportFiles;
  }

  /* ---------------- 视口 / 键盘 ----------------
     外壳高度固定 100dvh，不随键盘缩：缩外壳会让顶栏跳动、底部露出 body 灰带（那条粗灰边）。
     键盘遮挡高度只用于给唯一滚动区 .main 加底部留白。 */
  var viewportRAF = null;
  function syncViewport() {
    if (viewportRAF) return;
    viewportRAF = requestAnimationFrame(function () {
      viewportRAF = null;
      var vv = window.visualViewport;
      var h = vv ? vv.height : window.innerHeight;
      var kb = Math.max(0, window.innerHeight - h - (vv ? vv.offsetTop : 0));
      document.documentElement.style.setProperty('--kb', Math.min(kb, 420) + 'px');
      /* 键盘弹出时 iOS 可能把 layout viewport 顶上去，纠偏保证顶栏绝对固定 */
      if (window.scrollX || window.scrollY) window.scrollTo(0, 0);
    });
  }

  /* ---------------- 通用 UI ---------------- */
  var toastTimer = null;
  function toast(msg) {
    var t = $('#toast');
    t.textContent = msg;
    t.classList.add('is-on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () { t.classList.remove('is-on'); }, 2100);
  }
  var dialogResolve = null;
  var dialogMode = 'confirm';
  function resetDialogExtras() {
    var list = $('#dialog-list');
    list.hidden = true;
    list.textContent = '';
    $('#dialog-input2').hidden = true;
  }
  function closeDialog(value) {
    var input = $('#dialog-input');
    var typed = input.value.trim();
    var typed2 = $('#dialog-input2').value.trim();
    $('#overlay').hidden = true;
    input.hidden = true;
    $('#dialog-body').hidden = false;
    resetDialogExtras();
    var r = dialogResolve;
    dialogResolve = null;
    var mode = dialogMode;
    dialogMode = 'confirm';
    if (!r) return;
    if (mode === 'prompt') r(value === 'ok' ? typed : null);
    else if (mode === 'fontform') r(value === 'ok' ? { name: typed, url: typed2 } : null);
    else if (mode === 'folder') r(value === 'cancel' || value == null ? null : value);
    else r(value);
  }
  function fillActions(actions) {
    var box = $('#dialog-actions');
    box.textContent = '';
    var col = actions.length > 2;
    box.className = 'dialog__actions' + (col ? ' dialog__actions--col' : '');
    var cancel = actions.filter(function (a) { return a.value === 'cancel'; });
    var main = actions.filter(function (a) { return a.value !== 'cancel'; });
    (col ? main.concat(cancel) : cancel.concat(main)).forEach(function (a) {
      var b = el('button', 'btn' + (a.solid ? ' btn--solid' : ''), a.label);
      b.type = 'button';
      b.addEventListener('click', function () { closeDialog(a.value); });
      box.appendChild(b);
    });
  }
  function confirmDialog(title, body, actions) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'confirm';
      $('#dialog-title').textContent = title;
      $('#dialog-body').textContent = body;
      $('#dialog-body').hidden = !body;
      $('#dialog-input').hidden = true;
      resetDialogExtras();
      fillActions(actions);
      $('#overlay').hidden = false;
    });
  }
  function promptDialog(title, def, placeholder) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'prompt';
      $('#dialog-title').textContent = title;
      $('#dialog-body').textContent = '';
      $('#dialog-body').hidden = true;
      resetDialogExtras();
      var input = $('#dialog-input');
      input.hidden = false;
      input.placeholder = placeholder || '名称';
      input.value = def || '';
      fillActions([{ label: '确定', value: 'ok', solid: true }, { label: '取消', value: 'cancel' }]);
      $('#overlay').hidden = false;
      setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 60);
    });
  }
  function fontFormDialog(font) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'fontform';
      $('#dialog-title').textContent = font ? '编辑字体' : '新增字体直链';
      $('#dialog-body').textContent = '';
      $('#dialog-body').hidden = true;
      resetDialogExtras();
      var input = $('#dialog-input');
      var url = $('#dialog-input2');
      input.hidden = false;
      url.hidden = false;
      input.placeholder = '字体名称，例如 思源黑体';
      url.placeholder = 'https://…/font.woff2';
      input.value = font ? font.name : '';
      url.value = font ? font.url : '';
      fillActions([{ label: '保存', value: 'ok', solid: true }, { label: '取消', value: 'cancel' }]);
      $('#overlay').hidden = false;
      setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 60);
    });
  }
  function pickFolderDialog(current) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'folder';
      $('#dialog-title').textContent = '切换档案夹';
      $('#dialog-body').hidden = true;
      $('#dialog-input').hidden = true;
      resetDialogExtras();
      var box = $('#dialog-list');
      box.textContent = '';
      box.hidden = false;
      var cur = current || '';
      var opts = [['', '未分类']];
      folders.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (f) { opts.push([f.id, f.name]); });
      opts.forEach(function (pair) {
        var active = pair[0] === cur;
        var b = el('button', 'dialog__option' + (active ? ' is-active' : ''));
        b.type = 'button';
        b.appendChild(el('span', '', pair[1]));
        if (active) b.appendChild(icon('i-check'));
        b.addEventListener('click', function () { closeDialog(pair[0]); });
        box.appendChild(b);
      });
      fillActions([{ label: '取消', value: 'cancel' }]);
      $('#overlay').hidden = false;
    });
  }
  function fallbackCopy(text) {
    var ta = null;
    try {
      ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.cssText = 'position:fixed;left:0;top:0;width:1px;height:1px;opacity:0;font-size:16px;border:0;padding:0;';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      ta.setSelectionRange(0, text.length);
      return !!document.execCommand('copy');
    } catch (e) { return false; }
    finally { if (ta && ta.parentNode) ta.parentNode.removeChild(ta); }
  }
  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try { await navigator.clipboard.writeText(text); return true; } catch (e) { /* 继续降级 */ }
    }
    return fallbackCopy(text);
  }
  async function copyContent(n, btn) {
    var ok = await copyText(n.content);
    if (ok && btn) {
      btn.classList.add('is-done');
      var use = btn.querySelector('use');
      if (use) {
        use.setAttribute('href', '#i-check');
        use.setAttributeNS(XLINK, 'xlink:href', '#i-check');
        setTimeout(function () {
          use.setAttribute('href', '#i-copy');
          use.setAttributeNS(XLINK, 'xlink:href', '#i-copy');
          btn.classList.remove('is-done');
        }, 900);
      }
    }
    toast(ok ? '已复制' : '复制失败，请长按内容手动复制');
  }

  /* ---------------- 排序 / 过滤 ---------------- */
  function baseNotes() {
    return notes.filter(function (n) {
      if (pref.view === 'all') return true;
      if (pref.view === 'unfiled') return n.folderId == null;
      return n.folderId === pref.view;
    });
  }
  function getViewNotes() {
    var q = searchQuery.trim().toLowerCase();
    var list = baseNotes().filter(function (n) {
      return !q || n.title.toLowerCase().indexOf(q) >= 0 || n.content.toLowerCase().indexOf(q) >= 0;
    });
    if (pref.sortKey === 'custom') list.sort(function (a, b) { return a.order - b.order; });
    else {
      var key = pref.sortKey;
      var dir = pref.sortDir === 'asc' ? 1 : -1;
      list.sort(function (a, b) {
        if (key === 'title') {
          var c = a.title.localeCompare(b.title, 'zh-Hans-CN');
          return c !== 0 ? c * dir : a.updatedAt - b.updatedAt;
        }
        return (a[key] - b[key]) * dir;
      });
    }
    return list;
  }

  /* ---------------- 视图 ---------------- */
  var currentView = 'list';
  var editingId = null;
  var editorActive = false;
  var editorSnapshot = '';
  var searchQuery = '';
  var dragMode = false;
  var scrollMemory = { list: 0, editor: 0, settings: 0 };

  function editorSnapshotNow() {
    return $('#field-title').value + '\u0000' + $('#field-content').value + '\u0000' + $('#field-folder').value;
  }
  /* 静默落库：返回列表、切后台、跳走时调用；空白条目不生成 */
  function commitEditor(showToast) {
    if (!editorActive) return false;
    var title = $('#field-title').value.replace(/\s*[\r\n]+\s*/g, ' ').trim();
    var content = $('#field-content').value;
    var folderId = $('#field-folder').value || null;
    var snap = editorSnapshotNow();
    if (snap === editorSnapshot) { if (showToast) toast('已保存'); return false; }
    if (!title && !content.trim()) { if (showToast) toast('标题和内容至少填一项'); return false; }
    var t = Date.now();
    if (editingId) {
      var n = findNote(editingId);
      if (!n) { editorActive = false; return false; }
      n.title = title; n.content = content; n.folderId = folderId; n.updatedAt = t;
    } else {
      var maxOrder = notes.reduce(function (m, x) { return Math.max(m, Number(x.order) || 0); }, -1);
      var added = { id: uid(), title: title, content: content, createdAt: t, updatedAt: t, order: maxOrder + 1, folderId: folderId };
      notes.push(added);
      editingId = added.id;
      $('#btn-delete').hidden = false;
    }
    if (!saveNotes()) return false;
    editorSnapshot = snap;
    if (showToast) toast('已保存');
    return true;
  }
  function applyViewChrome(name) {
    var views = { list: '#view-list', editor: '#view-editor', settings: '#view-settings' };
    Object.keys(views).forEach(function (k) { $(views[k]).hidden = k !== name; });
    $('#topbar').hidden = name !== 'list';
    $('#subbar-editor').hidden = name !== 'editor';
    $('#subbar-settings').hidden = name !== 'settings';
  }
  function switchView(name) {
    if (name === currentView) { applyViewChrome(name); return; }
    scrollMemory[currentView] = $('#main').scrollTop;
    if (currentView === 'editor' && name !== 'editor') {
      commitEditor(false);
      editorActive = false;
    }
    applyViewChrome(name);
    currentView = name;
    $('#main').scrollTop = scrollMemory[name] || 0;
  }
  function setView(v) {
    persistCurrentPref();
    pref.view = v;
    var p = pref.folderPrefs[v];
    pref.sortKey = p && ['updatedAt', 'createdAt', 'title', 'custom'].indexOf(p.sortKey) >= 0 ? p.sortKey : 'updatedAt';
    pref.sortDir = p && p.sortDir === 'asc' ? 'asc' : 'desc';
    dragMode = false;
    searchQuery = '';
    $('#search').value = '';
    savePref();
    closeDrawer();
    renderList();
    switchView('list');
  }

  /* ---------------- 列表渲染 ---------------- */
  function createNoteItem(n, dragEnabled) {
    var li = el('li', 'note-item');
    li.dataset.id = n.id;
    if (dragEnabled) {
      var grip = el('div', 'note-item__grip');
      grip.setAttribute('role', 'button');
      grip.setAttribute('aria-label', '长按拖动调整顺序');
      grip.appendChild(icon('i-grip'));
      li.appendChild(grip);
    }
    var body = el('div', 'note-item__body');
    body.setAttribute('role', 'button');
    body.tabIndex = 0;
    body.setAttribute('aria-label', '打开 ' + (n.title || '无标题'));
    body.appendChild(el('div', 'note-item__title' + (n.title ? '' : ' is-untitled'), n.title || '无标题'));
    var excerpt = n.content.replace(/\s+/g, ' ').trim();
    /* 只有标题时仍占住内容行，占位文字纯展示；复制按钮用的是 n.content，依旧是空白 */
    body.appendChild(el('div', 'note-item__excerpt' + (excerpt ? '' : ' is-placeholder'), excerpt || '没有其他文字'));
    var timeText = pref.sortKey === 'updatedAt' ? '编辑于 ' + formatAbs(n.updatedAt) : formatAbs(n.createdAt);
    body.appendChild(el('div', 'note-item__time', timeText));
    li.appendChild(body);
    var copy = el('button', 'note-item__copy');
    copy.type = 'button';
    copy.setAttribute('aria-label', '复制内容');
    copy.title = '复制内容（不含标题）';
    copy.appendChild(icon('i-copy'));
    li.appendChild(copy);
    return li;
  }
  function renderList() {
    var list = getViewNotes();
    var ul = $('#note-list');
    ul.textContent = '';
    var dragEnabled = pref.sortKey === 'custom' && dragMode && !searchQuery.trim() && list.length > 1;
    list.forEach(function (n) { ul.appendChild(createNoteItem(n, dragEnabled)); });
    document.body.classList.toggle('is-dragmode', dragEnabled);
    var baseCount = baseNotes().length;
    $('#count').textContent = searchQuery.trim() ? list.length + ' / ' + baseCount + ' 条' : baseCount + ' 条';
    $('#search-clear').hidden = !searchQuery;
    $('#sort-key').value = pref.sortKey;
    var isCustom = pref.sortKey === 'custom';
    $('#sort-dir').hidden = isCustom;
    $('#sort-dir').disabled = isCustom;
    $('#sort-dir').classList.toggle('is-asc', pref.sortDir === 'asc');
    var orderBtn = $('#btn-order');
    orderBtn.hidden = !isCustom;
    var use = orderBtn.querySelector('use');
    var iconId = dragMode ? '#i-check' : '#i-pencil';
    use.setAttribute('href', iconId);
    use.setAttributeNS(XLINK, 'xlink:href', iconId);
    orderBtn.classList.toggle('is-active', dragMode);
    orderBtn.setAttribute('aria-label', dragMode ? '完成排序' : '调整顺序');
    orderBtn.title = dragMode ? '完成排序' : '调整顺序';
    var empty = $('#empty-state');
    empty.hidden = list.length > 0;
    if (!list.length) {
      var searching = !!searchQuery.trim();
      $('#empty-title').textContent = searching ? '没有匹配的备忘录' : '还没有备忘录';
      $('#empty-hint').textContent = searching ? '换个关键字试试' : '点右上角的 + 新增一条';
    }
    var hint = $('#drag-hint');
    hint.hidden = !(isCustom && dragMode && baseCount > 0);
    hint.textContent = searchQuery.trim() ? '清空搜索后可以拖动排序' : '长按左侧把手拖动，可调整顺序';
    var crumb = $('#crumb');
    crumb.hidden = pref.view === 'all';
    $('#crumb-name').textContent = viewName();
  }

  /* ---------------- 编辑 ---------------- */
  function renderFolderSelect(current) {
    var sel = $('#field-folder');
    sel.textContent = '';
    var opts = [['', '未分类']];
    folders.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (f) { opts.push([f.id, f.name]); });
    opts.forEach(function (pair) {
      var o = document.createElement('option');
      o.value = pair[0];
      o.textContent = pair[1];
      sel.appendChild(o);
    });
    sel.value = current || '';
    syncFolderPick();
  }
  function syncFolderPick() {
    var v = $('#field-folder').value || '';
    $('#btn-folder-pick').classList.toggle('is-set', !!v);
  }
  var growRAF = null;
  function autoGrowTitle() {
    var t = $('#field-title');
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight, 24) + 'px';
  }
  function autoGrowContent() {
    var t = $('#field-content');
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight, 140) + 'px';
  }
  function scheduleGrow() {
    if (growRAF) return;
    growRAF = requestAnimationFrame(function () {
      growRAF = null;
      autoGrowTitle();
      autoGrowContent();
    });
  }
  function openEditor(id) {
    editingId = id || null;
    var n = id ? findNote(id) : null;
    $('#field-title').value = n ? n.title : '';
    $('#field-content').value = n ? n.content : '';
    var defaultFolder = (pref.view === 'all' || pref.view === 'unfiled') ? '' : pref.view;
    renderFolderSelect(n ? (n.folderId || '') : defaultFolder);
    $('#btn-delete').hidden = !n;
    editorActive = true;
    editorSnapshot = editorSnapshotNow();
    scrollMemory.editor = 0;
    switchView('editor');
    $('#main').scrollTop = 0;
    autoGrowTitle();
    autoGrowContent();
    if (!n) setTimeout(function () { try { $('#field-title').focus(); } catch (e) {} }, 60);
  }
  async function deleteCurrent() {
    var n = findNote(editingId);
    if (!n) return;
    var r = await confirmDialog('删除这条备忘录？', '删除后无法恢复。建议先在「设置」里导出 JSON 备份。', [
      { label: '删除', value: 'delete', solid: true },
      { label: '取消', value: 'cancel' }
    ]);
    if (r !== 'delete') return;
    notes = notes.filter(function (x) { return x.id !== editingId; });
    saveNotes();
    editingId = null;
    editorActive = false;
    editorSnapshot = '';
    switchView('list');
    renderList();
    renderDrawer();
    toast('已删除');
  }

  /* ---------------- 档案夹 ---------------- */
  function folderCount(id) {
    if (id === 'all') return notes.length;
    if (id === 'unfiled') return notes.filter(function (n) { return n.folderId == null; }).length;
    return notes.filter(function (n) { return n.folderId === id; }).length;
  }
  function makeFolderRow(id, name, count, fixed, folderId) {
    var row = el('div', 'folder-row' + (fixed ? ' folder-row--fixed' : ''));
    row.dataset.id = id;
    if (folderId) row.dataset.folder = folderId;
    if (pref.view === id) row.classList.add('is-active');
    var grip = el('div', 'folder-row__grip');
    grip.setAttribute('role', 'button');
    grip.setAttribute('aria-label', '长按拖动调整档案夹顺序');
    grip.appendChild(icon('i-grip'));
    row.appendChild(grip);
    var main = el('button', 'folder-row__main');
    main.type = 'button';
    main.appendChild(el('span', 'folder-row__name', name));
    main.appendChild(el('span', 'folder-row__count', String(count)));
    row.appendChild(main);
    var more = el('button', 'folder-row__more');
    more.type = 'button';
    more.setAttribute('aria-label', '档案夹操作');
    more.appendChild(icon('i-more'));
    row.appendChild(more);
    return row;
  }
  function renderDrawer() {
    var box = $('#folder-list');
    box.textContent = '';
    box.appendChild(makeFolderRow('all', '全部备忘录', folderCount('all'), true));
    box.appendChild(makeFolderRow('unfiled', '未分类', folderCount('unfiled'), true));
    folders.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (f) {
      box.appendChild(makeFolderRow(f.id, f.name, folderCount(f.id), false, f.id));
    });
  }
  function openDrawer() {
    renderDrawer();
    $('#drawer').classList.add('is-open');
    $('#drawer-overlay').classList.add('is-open');
  }
  function closeDrawer() {
    $('#drawer').classList.remove('is-open');
    $('#drawer-overlay').classList.remove('is-open');
  }
  async function addFolder() {
    var name = await promptDialog('新建档案夹', '', '档案夹名称');
    if (name === null) return;
    if (!name) { toast('名称不能为空'); return; }
    folders.push({ id: uid(), name: name, order: folders.length, createdAt: Date.now() });
    saveFolders();
    renderDrawer();
    toast('已新建「' + name + '」');
  }
  async function folderActions(id) {
    var f = findFolder(id);
    if (!f) return;
    var r = await confirmDialog(f.name, '选择要执行的操作', [
      { label: '重命名', value: 'rename', solid: true },
      { label: '删除档案夹', value: 'delete' },
      { label: '取消', value: 'cancel' }
    ]);
    if (r === 'rename') {
      var name = await promptDialog('重命名档案夹', f.name, '档案夹名称');
      if (name === null) return;
      if (!name) { toast('名称不能为空'); return; }
      f.name = name;
      saveFolders();
      renderDrawer();
      if (pref.view === id) renderList();
      toast('已重命名');
    } else if (r === 'delete') {
      var c = folderCount(id);
      var ok = await confirmDialog('删除「' + f.name + '」？',
        '里面 ' + c + ' 条备忘录会移到「未分类」，不会被删除。', [
          { label: '删除档案夹', value: 'delete', solid: true },
          { label: '取消', value: 'cancel' }
        ]);
      if (ok !== 'delete') return;
      notes.forEach(function (n) { if (n.folderId === id) n.folderId = null; });
      folders = folders.filter(function (x) { return x.id !== id; });
      ensureFolderOrders();
      saveNotes();
      if (pref.view === id) pref.view = 'unfiled';
      savePref();
      renderDrawer();
      renderList();
      switchView('list');
      toast('已删除档案夹');
    }
  }

  /* ---------------- 资料卡 ---------------- */
  function applyProfile() {
    $('#profile-name').textContent = profile.name;
    $('#profile-sign').textContent = profile.sign;
    var img = $('#profile-avatar-img');
    img.src = avatarData || './icons/avatar-placeholder.png';
  }
  function compressImage(file, max) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () {
        var im = new Image();
        im.onload = function () {
          try {
            var side = Math.min(im.width, im.height);
            var sx = (im.width - side) / 2, sy = (im.height - side) / 2;
            var c = document.createElement('canvas');
            c.width = c.height = max;
            var ctx = c.getContext('2d');
            ctx.drawImage(im, sx, sy, side, side, 0, 0, max, max);
            resolve(c.toDataURL('image/jpeg', .82));
          } catch (e) { reject(e); }
        };
        im.onerror = function () { reject(new Error('图片读取失败')); };
        im.src = String(reader.result);
      };
      reader.onerror = function () { reject(new Error('文件读取失败')); };
      reader.readAsDataURL(file);
    });
  }
  async function pickAvatar(file) {
    if (!file || !/^image\//.test(file.type)) { toast('请选择图片文件'); return; }
    try {
      var data = await compressImage(file, 256);
      avatarData = data;
      profile.hasAvatar = true;
      saveProfile();
      await idbPut('avatar', data);
      applyProfile();
      toast('头像已更换');
    } catch (e) { toast('头像处理失败'); }
  }
  async function editProfileField(which) {
    var isName = which === 'name';
    var v = await promptDialog(isName ? '编辑昵称' : '编辑签名', isName ? profile.name : profile.sign,
      isName ? '昵称' : '签名');
    if (v === null) return;
    profile[which] = v;
    saveProfile();
    applyProfile();
  }

  /* ---------------- 字体管理面板 ---------------- */
  function renderFontPanel() {
    var box = $('#font-list');
    box.textContent = '';
    var sys = el('div', 'font-row' + (fontState.activeId ? '' : ' is-active'));
    var sysMain = el('button', 'font-row__main');
    sysMain.type = 'button';
    sysMain.appendChild(el('span', 'font-row__name', '系统默认'));
    sysMain.appendChild(el('span', 'font-row__url', '苹方 / 系统无衬线'));
    sysMain.addEventListener('click', function () { setActiveFont(null); });
    sys.appendChild(sysMain);
    if (!fontState.activeId) { var chk = el('span', 'font-row__check'); chk.appendChild(icon('i-check')); sys.appendChild(chk); }
    box.appendChild(sys);
    fontState.fonts.forEach(function (f) {
      var active = fontState.activeId === f.id;
      var row = el('div', 'font-row' + (active ? ' is-active' : ''));
      var main = el('button', 'font-row__main');
      main.type = 'button';
      main.appendChild(el('span', 'font-row__name', f.name));
      main.appendChild(el('span', 'font-row__url', fontHost(f)));
      main.addEventListener('click', function () { setActiveFont(f.id); });
      row.appendChild(main);
      if (active) { var c = el('span', 'font-row__check'); c.appendChild(icon('i-check')); row.appendChild(c); }
      if (f.kind !== 'file') {
        var edit = el('button', 'font-row__edit');
        edit.type = 'button';
        edit.setAttribute('aria-label', '编辑字体');
        edit.appendChild(icon('i-pencil'));
        edit.addEventListener('click', function () { addOrEditFont(f.id); });
        row.appendChild(edit);
      }
      var del = el('button', 'font-row__del');
      del.type = 'button';
      del.setAttribute('aria-label', '删除字体');
      del.appendChild(icon('i-trash'));
      del.addEventListener('click', function () { deleteFont(f.id); });
      row.appendChild(del);
      box.appendChild(row);
    });
  }
  function openFontPanel() { renderFontPanel(); $('#font-overlay').hidden = false; }
  function closeFontPanel() { $('#font-overlay').hidden = true; }
  function setActiveFont(id) {
    fontState.activeId = id;
    saveFontState();
    updateFontCurrent();
    renderFontPanel();
    refreshFonts().then(function (ok) {
      var f = activeFont();
      toast(ok || !f ? '已切换为' + (f ? '「' + f.name + '」' : '系统默认') : '字体加载失败，请检查文件');
    });
  }
  async function addOrEditFont(id) {
    var current = id ? findFont(id) : null;
    var r = await fontFormDialog(current);
    if (!r) return;
    var name = r.name, url = r.url;
    if (!name) { toast('请填写字体名称'); return; }
    if (!validFontName(name)) { toast('名称不能含引号、逗号或换行'); return; }
    if (!url) { toast('请填写字体直链'); return; }
    if (!fontUrlIsAllowed(url)) { toast('只支持 ' + (location.protocol === 'https:' ? 'HTTPS' : 'HTTP/HTTPS') + ' 字体文件直链'); return; }
    if (fontState.fonts.some(function (f) { return f.name === name && f.id !== (id || ''); })) { toast('已有同名字体'); return; }
    if (current) { current.name = name; current.url = url; }
    else {
      var added = { id: uid(), name: name, url: url, kind: 'url', key: '', ext: '', createdAt: Date.now() };
      fontState.fonts.push(added);
      fontState.activeId = added.id;
    }
    saveFontState();
    updateFontCurrent();
    renderFontPanel();
    refreshFonts().then(function (ok) {
      toast(ok || !activeFont() ? (current ? '已保存' : '已新增并启用「' + name + '」') : '已保存，但字体加载失败：请检查直链是否支持跨域');
    });
  }
  async function uploadFontFile(file) {
    if (!file) return;
    var ext = (file.name.match(/\.([a-z0-9]+)$/i) || [])[1];
    ext = String(ext || '').toLowerCase();
    if (['ttf', 'otf', 'woff', 'woff2'].indexOf(ext) < 0) { toast('只支持 ttf / otf / woff / woff2'); return; }
    if (file.size > 20 * 1024 * 1024) { toast('字体文件不能超过 20MB'); return; }
    var name = file.name.replace(/\.[^.]+$/, '').slice(0, 60);
    if (!validFontName(name)) { toast('文件名含不支持的字符'); return; }
    if (fontState.fonts.some(function (f) { return f.name === name; })) { toast('已有同名字体'); return; }
    try {
      var data = await new Promise(function (resolve, reject) {
        var reader = new FileReader();
        reader.onload = function () { resolve(String(reader.result)); };
        reader.onerror = function () { reject(new Error('读取失败')); };
        reader.readAsDataURL(file);
      });
      var id = uid();
      var key = 'font:' + id;
      await idbPut(key, { data: data, ext: ext, name: name });
      fontDataCache[id] = data;
      fontState.fonts.push({ id: id, name: name, url: '', kind: 'file', key: key, ext: ext, createdAt: Date.now() });
      fontState.activeId = id;
      saveFontState();
      updateFontCurrent();
      renderFontPanel();
      var ok = await refreshFonts();
      toast(ok ? '已上传并启用「' + name + '」' : '已保存，但字体加载失败');
    } catch (e) { toast('字体文件保存失败'); }
  }
  async function deleteFont(id) {
    var f = findFont(id);
    if (!f) return;
    var r = await confirmDialog('删除「' + f.name + '」？', '只删除这条字体设置，备忘录内容不受影响。', [
      { label: '删除', value: 'delete', solid: true },
      { label: '取消', value: 'cancel' }
    ]);
    if (r !== 'delete') return;
    fontState.fonts = fontState.fonts.filter(function (x) { return x.id !== id; });
    if (fontState.activeId === id) fontState.activeId = null;
    delete fontDataCache[id];
    if (f.kind === 'file') await idbDelete(f.key || ('font:' + id));
    saveFontState();
    updateFontCurrent();
    renderFontPanel();
    refreshFonts();
    toast('已删除字体');
  }

  /* ---------------- 自定义 CSS 样式库 ---------------- */
  function findPreset(id) {
    for (var i = 0; i < fontState.presets.length; i++) if (fontState.presets[i].id === id) return fontState.presets[i];
    return null;
  }
  function renderPresets() {
    var box = $('#preset-list');
    box.textContent = '';
    if (!fontState.presets.length) {
      box.appendChild(el('p', 'css-block__hint', '还没有保存的样式，点下面的按钮存一条。'));
      return;
    }
    fontState.presets.forEach(function (p) {
      var row = el('div', 'preset-row');
      var main = el('button', 'preset-row__main');
      main.type = 'button';
      main.appendChild(el('span', '', p.name));
      main.appendChild(el('span', 'preset-row__meta', p.desc || (p.css.split('\n').length + ' 行代码')));
      main.addEventListener('click', function () { loadPreset(p.id); });
      row.appendChild(main);
      var edit = el('button', 'preset-row__btn');
      edit.type = 'button';
      edit.setAttribute('aria-label', '重命名');
      edit.appendChild(icon('i-pencil'));
      edit.addEventListener('click', function () { renamePreset(p.id); });
      row.appendChild(edit);
      var del = el('button', 'preset-row__btn');
      del.type = 'button';
      del.setAttribute('aria-label', '删除');
      del.appendChild(icon('i-trash'));
      del.addEventListener('click', function () { deletePreset(p.id); });
      row.appendChild(del);
      box.appendChild(row);
    });
  }
  async function savePreset() {
    var name = await promptDialog('保存新样式', '', '样式名称');
    if (name === null) return;
    if (!name) { toast('名称不能为空'); return; }
    fontState.presets.push({ id: uid(), name: name.slice(0, 60), desc: '', css: fontState.css });
    saveFontState();
    renderPresets();
    toast('已保存「' + name + '」');
  }
  async function loadPreset(id) {
    var p = findPreset(id);
    if (!p) return;
    var ok = await confirmDialog('载入「' + p.name + '」？', '上方编辑器里的代码会被这份样式替换，随时可以再载入别的样式。', [
      { label: '载入', value: 'load', solid: true },
      { label: '取消', value: 'cancel' }
    ]);
    if (ok !== 'load') return;
    setCss(p.css);
    toast('已载入「' + p.name + '」');
  }
  async function renamePreset(id) {
    var p = findPreset(id);
    if (!p) return;
    var name = await promptDialog('重命名样式', p.name, '样式名称');
    if (name === null || !name) return;
    p.name = name.slice(0, 60);
    saveFontState();
    renderPresets();
  }
  async function deletePreset(id) {
    var p = findPreset(id);
    if (!p) return;
    var ok = await confirmDialog('删除「' + p.name + '」？', '只删除这条保存的样式，当前生效的代码不受影响。', [
      { label: '删除', value: 'delete', solid: true },
      { label: '取消', value: 'cancel' }
    ]);
    if (ok !== 'delete') return;
    fontState.presets = fontState.presets.filter(function (x) { return x.id !== id; });
    saveFontState();
    renderPresets();
    toast('已删除');
  }

  /* ---------------- 导入 / 导出 ---------------- */
  function exportPayload(files) {
    var p = {
      app: 'fanwai-notes',
      version: 5,
      exportedAt: new Date().toISOString(),
      count: notes.length,
      folders: folders.map(function (f) { return { id: f.id, name: f.name, order: f.order, createdAt: f.createdAt }; }),
      notes: notes.map(function (n) {
        return { id: n.id, title: n.title, content: n.content, createdAt: n.createdAt, updatedAt: n.updatedAt, order: n.order, folderId: n.folderId };
      }),
      font: {
        fonts: fontState.fonts.map(function (f) {
          return { id: f.id, name: f.name, url: f.url, kind: f.kind, key: f.key, ext: f.ext, createdAt: f.createdAt };
        }),
        activeId: fontState.activeId,
        scale: fontState.scale,
        titleColor: fontState.titleColor,
        bodyColor: fontState.bodyColor,
        css: fontState.css,
        presets: fontState.presets.map(function (x) { return { id: x.id, name: x.name, desc: x.desc, css: x.css }; }),
        exportFiles: fontState.exportFiles
      },
      profile: { name: profile.name, sign: profile.sign, hasAvatar: !!avatarData }
    };
    if (files) p.files = files;
    return p;
  }
  async function collectFiles(include) {
    if (!include) return null;
    var all = await idbAll();
    var fonts = [];
    fontState.fonts.forEach(function (f) {
      if (f.kind !== 'file') return;
      var v = all[f.key || ('font:' + f.id)];
      if (v && v.data) fonts.push({ id: f.id, key: f.key, ext: f.ext, name: f.name, data: v.data });
    });
    var av = avatarData || (typeof all.avatar === 'string' ? all.avatar : (all.avatar && all.avatar.data) || '');
    return { fonts: fonts, avatar: av };
  }
  async function buildExportText() {
    return JSON.stringify(exportPayload(await collectFiles(fontState.exportFiles)), null, 2);
  }
  async function exportFile() {
    try {
      var text = await buildExportText();
      var blob = new Blob([text], { type: 'application/json' });
      var url = URL.createObjectURL(blob);
      var a = document.createElement('a');
      a.href = url;
      a.download = 'mnemora-' + fileStamp() + '.json';
      document.body.appendChild(a);
      a.click();
      a.parentNode.removeChild(a);
      setTimeout(function () { URL.revokeObjectURL(url); }, 1500);
      toast('已导出 ' + notes.length + ' 条');
    } catch (e) { toast('导出失败，请用「复制为 JSON 文本」'); }
  }
  async function exportCopy() {
    try {
      var text = await buildExportText();
      var ok = await copyText(text);
      toast(ok ? 'JSON 已复制，粘贴到备忘录或文件里保存' : '复制失败');
    } catch (e) { toast('导出失败'); }
  }
  function parseImport(text) {
    var data = JSON.parse(text);
    var arr = Array.isArray(data) ? data : (data && Array.isArray(data.notes) ? data.notes : null);
    if (!arr) throw new Error('格式不正确');
    var seen = {};
    var outNotes = arr.filter(function (n) { return n && typeof n === 'object'; }).map(function (n) {
      var item = normalizeNote(n);
      if (seen[item.id]) item.id = uid();
      seen[item.id] = true;
      return item;
    });
    var rawFolders = (data && Array.isArray(data.folders)) ? data.folders : [];
    var fseen = {};
    var outFolders = rawFolders.filter(function (f) { return f && typeof f === 'object'; }).map(function (f) {
      var item = normalizeFolder(f);
      if (fseen[item.id]) item.id = uid();
      fseen[item.id] = true;
      return item;
    });
    return {
      notes: outNotes, folders: outFolders,
      font: (data && data.font && typeof data.font === 'object') ? normalizeFontState(data.font) : null,
      profile: (data && data.profile && typeof data.profile === 'object') ? data.profile : null,
      files: (data && data.files && typeof data.files === 'object') ? data.files : null
    };
  }
  async function doImport(payload) {
    var items = payload.notes;
    var fs = payload.folders;
    var r = await confirmDialog(
      '导入 ' + items.length + ' 条',
      '当前有 ' + notes.length + ' 条' + (fs.length ? '、' + fs.length + ' 个档案夹' : '') +
      '。合并会保留现有数据（相同 id 覆盖）；覆盖会清空现有数据。外观、样式、资料卡会一并恢复。',
      [
        { label: '合并导入', value: 'merge', solid: true },
        { label: '清空后导入', value: 'replace' },
        { label: '取消', value: 'cancel' }
      ]
    );
    if (r === 'cancel' || r == null) return;
    if (r === 'replace') { notes = items; folders = fs; }
    else {
      var fmap = {};
      folders.forEach(function (f, i) { fmap[f.id] = i; });
      var maxFolderOrder = folders.reduce(function (m, f) { return Math.max(m, Number(f.order) || 0); }, -1);
      fs.forEach(function (f) {
        if (Object.prototype.hasOwnProperty.call(fmap, f.id)) folders[fmap[f.id]] = f;
        else { f.order = ++maxFolderOrder; fmap[f.id] = folders.push(f) - 1; }
      });
      var map = {};
      notes.forEach(function (n, i) { map[n.id] = i; });
      var maxOrder = notes.reduce(function (m, x) { return Math.max(m, Number(x.order) || 0); }, -1);
      items.forEach(function (n) {
        if (Object.prototype.hasOwnProperty.call(map, n.id)) notes[map[n.id]] = n;
        else { n.order = ++maxOrder; map[n.id] = notes.push(n) - 1; }
      });
    }
    cleanupFolderRefs();
    ensureOrders();
    ensureFolderOrders();
    saveNotes();
    saveFolders();
    dragMode = false;
    searchQuery = '';
    $('#search').value = '';
    savePref();
    if (payload.font) {
      fontState = payload.font;
      saveFontState();
      applyAppearance();
      updateFontCurrent();
      renderPresets();
    }
    if (payload.files) {
      var jobs = [];
      (Array.isArray(payload.files.fonts) ? payload.files.fonts : []).forEach(function (v) {
        if (!v || !v.data) return;
        fontDataCache[v.id] = v.data;
        jobs.push(idbPut(v.key || ('font:' + v.id), { data: v.data, ext: v.ext, name: v.name }).catch(function () {}));
      });
      var av = payload.files.avatar;
      if (typeof av === 'string' && av) {
        avatarData = av;
        profile.hasAvatar = true;
        jobs.push(idbPut('avatar', av).catch(function () {}));
      }
      await Promise.all(jobs);
    }
    if (payload.profile) {
      profile.name = typeof payload.profile.name === 'string' && payload.profile.name ? payload.profile.name.slice(0, 40) : profile.name;
      profile.sign = typeof payload.profile.sign === 'string' ? payload.profile.sign.slice(0, 80) : profile.sign;
      if (!avatarData) profile.hasAvatar = false;
      saveProfile();
    }
    applyProfile();
    refreshFonts();
    renderDrawer();
    renderFolderSelect($('#field-folder').value);
    renderList();
    switchView('list');
    toast('已导入 ' + items.length + ' 条');
  }

  /* ---------------- 拖拽 ---------------- */
  var longPressTimer = null;
  var drag = null;
  function clearDropMarks(sel) {
    Array.prototype.forEach.call(document.querySelectorAll(sel || '.note-item'), function (li) {
      li.classList.remove('is-drop-before', 'is-drop-after');
    });
  }
  function applyReorder(orderedIds) {
    var set = {};
    orderedIds.forEach(function (id) { set[id] = true; });
    var positions = [];
    notes.forEach(function (n, i) { if (set[n.id]) positions.push(i); });
    var ordered = orderedIds.map(function (id) { return findNote(id); });
    positions.forEach(function (p, i) { notes[p] = ordered[i]; });
    notes.forEach(function (n, i) { n.order = i; });
    saveNotes();
  }
  function finishNoteDrag() {
    clearTimeout(longPressTimer);
    longPressTimer = null;
    if (!drag) return;
    var d = drag;
    drag = null;
    clearDropMarks();
    d.li.classList.remove('is-dragging');
    if (!d.targetId || d.targetId === d.id) return;
    var ids = getViewNotes().map(function (n) { return n.id; });
    var from = ids.indexOf(d.id);
    if (from < 0) return;
    ids.splice(from, 1);
    var idx = ids.indexOf(d.targetId);
    if (idx < 0) return;
    ids.splice(idx + (d.after ? 1 : 0), 0, d.id);
    applyReorder(ids);
    renderList();
  }
  function bindNoteDrag() {
    var ul = $('#note-list');
    ul.addEventListener('pointerdown', function (e) {
      var grip = e.target.closest && e.target.closest('.note-item__grip');
      if (!grip || pref.sortKey !== 'custom' || !dragMode || searchQuery.trim()) return;
      var li = grip.closest('.note-item');
      if (!li) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      var pointerId = e.pointerId;
      clearTimeout(longPressTimer);
      longPressTimer = setTimeout(function () {
        drag = { id: li.dataset.id, li: li, pointerId: pointerId, targetId: null, after: false };
        li.classList.add('is-dragging');
        if (navigator.vibrate) { try { navigator.vibrate(8); } catch (err) {} }
      }, 180);
    });
    ul.addEventListener('pointermove', function (e) {
      if (!drag || e.pointerId !== drag.pointerId) return;
      e.preventDefault();
      var target = document.elementFromPoint(e.clientX, e.clientY);
      var li = target && target.closest ? target.closest('.note-item') : null;
      clearDropMarks();
      drag.targetId = null;
      if (!li || li === drag.li) return;
      var rect = li.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      li.classList.add(after ? 'is-drop-after' : 'is-drop-before');
      drag.targetId = li.dataset.id;
      drag.after = after;
    });
    ul.addEventListener('pointerup', finishNoteDrag);
    ul.addEventListener('pointercancel', finishNoteDrag);
    window.addEventListener('blur', finishNoteDrag);
  }
  var fLongPressTimer = null;
  var fDrag = null;
  function finishFolderDrag() {
    clearTimeout(fLongPressTimer);
    fLongPressTimer = null;
    if (!fDrag) return;
    var d = fDrag;
    fDrag = null;
    clearDropMarks('.folder-row');
    d.row.classList.remove('is-dragging');
    if (!d.targetId || d.targetId === d.id) return;
    var ids = folders.slice().sort(function (a, b) { return a.order - b.order; }).map(function (f) { return f.id; });
    var from = ids.indexOf(d.id);
    if (from < 0) return;
    ids.splice(from, 1);
    var idx = ids.indexOf(d.targetId);
    if (idx < 0) return;
    ids.splice(idx + (d.after ? 1 : 0), 0, d.id);
    var map = {};
    ids.forEach(function (id, i) { map[id] = i; });
    folders.forEach(function (f) { if (Object.prototype.hasOwnProperty.call(map, f.id)) f.order = map[f.id]; });
    saveFolders();
    renderDrawer();
    if (currentView === 'editor') renderFolderSelect($('#field-folder').value);
  }
  function bindFolderDrag() {
    var box = $('#folder-list');
    box.addEventListener('pointerdown', function (e) {
      var grip = e.target.closest && e.target.closest('.folder-row__grip');
      if (!grip) return;
      var row = grip.closest('.folder-row');
      if (!row || !row.dataset.folder) return;
      e.preventDefault();
      try { grip.setPointerCapture(e.pointerId); } catch (err) { /* 忽略 */ }
      var pointerId = e.pointerId;
      clearTimeout(fLongPressTimer);
      fLongPressTimer = setTimeout(function () {
        fDrag = { id: row.dataset.folder, row: row, pointerId: pointerId, targetId: null, after: false };
        row.classList.add('is-dragging');
      }, 180);
    });
    box.addEventListener('pointermove', function (e) {
      if (!fDrag || e.pointerId !== fDrag.pointerId) return;
      e.preventDefault();
      var target = document.elementFromPoint(e.clientX, e.clientY);
      var row = target && target.closest ? target.closest('.folder-row') : null;
      clearDropMarks('.folder-row');
      fDrag.targetId = null;
      if (!row || row === fDrag.row || !row.dataset.folder) return;
      var rect = row.getBoundingClientRect();
      var after = e.clientY > rect.top + rect.height / 2;
      row.classList.add(after ? 'is-drop-after' : 'is-drop-before');
      fDrag.targetId = row.dataset.folder;
      fDrag.after = after;
    });
    box.addEventListener('pointerup', finishFolderDrag);
    box.addEventListener('pointercancel', finishFolderDrag);
    window.addEventListener('blur', finishFolderDrag);
  }

  /* ---------------- 事件绑定 ---------------- */
  function bindEvents() {
    var ul = $('#note-list');
    ul.addEventListener('click', function (e) {
      var copyBtn = e.target.closest && e.target.closest('.note-item__copy');
      if (copyBtn) {
        var n = findNote(copyBtn.closest('.note-item').dataset.id);
        if (n) copyContent(n, copyBtn);
        return;
      }
      var body = e.target.closest && e.target.closest('.note-item__body');
      if (body) openEditor(body.closest('.note-item').dataset.id);
    });
    ul.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('note-item__body')) {
        e.preventDefault();
        openEditor(e.target.closest('.note-item').dataset.id);
      }
    });

    $('#brand').addEventListener('click', openDrawer);
    $('#drawer-overlay').addEventListener('click', closeDrawer);
    $('#btn-folder-add').addEventListener('click', addFolder);
    $('#folder-list').addEventListener('click', function (e) {
      var row = e.target.closest && e.target.closest('.folder-row');
      if (!row) return;
      if (e.target.closest('.folder-row__more')) { folderActions(row.dataset.folder); return; }
      if (e.target.closest('.folder-row__main')) setView(row.dataset.id);
    });
    $('#crumb-back').addEventListener('click', function () { setView('all'); });
    $('#btn-avatar').addEventListener('click', function () { $('#file-avatar').click(); });
    $('#file-avatar').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) pickAvatar(f);
    });
    $('#profile-name').addEventListener('click', function () { editProfileField('name'); });
    $('#profile-sign').addEventListener('click', function () { editProfileField('sign'); });

    $('#btn-add').addEventListener('click', function () { openEditor(null); });
    $('#btn-settings').addEventListener('click', function () { switchView('settings'); });
    $('#btn-settings-back').addEventListener('click', function () { switchView('list'); renderList(); });

    $('#search').addEventListener('input', function (e) { searchQuery = e.target.value; renderList(); });
    $('#search').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.target.blur(); });
    $('#search-clear').addEventListener('click', function () {
      searchQuery = '';
      $('#search').value = '';
      renderList();
      $('#search').focus();
    });
    $('#sort-key').addEventListener('change', function (e) {
      pref.sortKey = e.target.value;
      dragMode = false;
      persistCurrentPref();
      renderList();
    });
    $('#sort-dir').addEventListener('click', function () {
      pref.sortDir = pref.sortDir === 'desc' ? 'asc' : 'desc';
      persistCurrentPref();
      renderList();
    });
    $('#btn-order').addEventListener('click', function () {
      if (pref.sortKey !== 'custom') return;
      dragMode = !dragMode;
      if (!dragMode) { clearDropMarks(); toast('顺序已保存'); }
      renderList();
    });

    $('#btn-editor-back').addEventListener('click', function () { switchView('list'); renderList(); });
    $('#btn-save').addEventListener('click', function () { commitEditor(true); });
    $('#btn-delete').addEventListener('click', deleteCurrent);
    $('#field-content').addEventListener('input', scheduleGrow);
    $('#field-title').addEventListener('keydown', function (e) { if (e.key === 'Enter') e.preventDefault(); });
    $('#field-title').addEventListener('input', scheduleGrow);
    $('#btn-folder-pick').addEventListener('click', async function () {
      var v = await pickFolderDialog($('#field-folder').value);
      if (v === null) return;
      $('#field-folder').value = v;
      syncFolderPick();
      var f = findFolder(v);
      toast('已选择「' + (f ? f.name : '未分类') + '」，保存后生效');
    });

    $('#btn-font-manage').addEventListener('click', openFontPanel);
    $('#btn-font-close').addEventListener('click', closeFontPanel);
    $('#font-overlay').addEventListener('click', function (e) { if (e.target === $('#font-overlay')) closeFontPanel(); });
    $('#btn-font-add').addEventListener('click', function () { addOrEditFont(null); });
    $('#btn-font-upload').addEventListener('click', function () { $('#file-font').click(); });
    $('#file-font').addEventListener('change', function (e) {
      var f = e.target.files && e.target.files[0];
      e.target.value = '';
      if (f) uploadFontFile(f);
    });
    $('#btn-font-smaller').addEventListener('click', function () { setFontScale(-SCALE_STEP); });
    $('#btn-font-larger').addEventListener('click', function () { setFontScale(SCALE_STEP); });

    function bindColor(which, swatch, hex) {
      $(swatch).addEventListener('input', function (e) {
        setColor(which, e.target.value);
        $(hex).value = e.target.value;
      });
      $(hex).addEventListener('change', function (e) {
        if (!setColor(which, e.target.value)) {
          e.target.value = which === 'title' ? fontState.titleColor : fontState.bodyColor;
          toast('颜色格式应为 #RRGGBB 或 #RGB');
        }
      });
    }
    bindColor('title', '#color-title', '#color-title-hex');
    bindColor('body', '#color-body', '#color-body-hex');

    $('#btn-css-toggle').addEventListener('click', function () {
      var body = $('#css-body');
      var open = body.hidden;
      body.hidden = !open;
      this.classList.toggle('is-open', open);
      this.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    $('#css-editor').addEventListener('input', function (e) {
      fontState.css = e.target.value.slice(0, 20000);
      saveFontState();
      $('#user-css').textContent = fontState.css;
    });
    $('#btn-css-clear').addEventListener('click', function () { setCss(''); toast('已清空自定义 CSS'); });
    $('#btn-css-default').addEventListener('click', function () { setCss(DEFAULT_CSS); toast('已恢复默认美化代码'); });
    $('#btn-preset-save').addEventListener('click', savePreset);

    $('#export-files').addEventListener('change', function (e) {
      fontState.exportFiles = !!e.target.checked;
      saveFontState();
    });
    $('#btn-export').addEventListener('click', exportFile);
    $('#btn-export-copy').addEventListener('click', exportCopy);
    $('#btn-import').addEventListener('click', function () { $('#file-import').click(); });
    $('#file-import').addEventListener('change', function (e) {
      var file = e.target.files && e.target.files[0];
      e.target.value = '';
      if (!file) return;
      var reader = new FileReader();
      reader.onload = function () {
        try { doImport(parseImport(String(reader.result))); }
        catch (err) { toast('导入失败：不是有效的 JSON 备份'); }
      };
      reader.onerror = function () { toast('读取文件失败'); };
      reader.readAsText(file);
    });

    $('#overlay').addEventListener('click', function (e) { if (e.target === $('#overlay')) closeDialog(null); });
    function submitOnEnter(e) { if (e.key === 'Enter') { e.preventDefault(); closeDialog('ok'); } }
    $('#dialog-input').addEventListener('keydown', submitOnEnter);
    $('#dialog-input2').addEventListener('keydown', submitOnEnter);
    document.addEventListener('keydown', function (e) {
      if (e.key !== 'Escape') return;
      if (!$('#overlay').hidden) closeDialog(null);
      else if (!$('#font-overlay').hidden) closeFontPanel();
      else closeDrawer();
    });

    // 返回 / 离开编辑页时自动保存
    document.addEventListener('visibilitychange', function () { if (document.hidden) commitEditor(false); });
    window.addEventListener('pagehide', function () { commitEditor(false); });
    window.addEventListener('blur', function () { commitEditor(false); });

    /* 页面固定：viewport meta 之外再做手势兜底，挡住 iOS 的双指缩放 */
    document.addEventListener('gesturestart', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('gesturechange', function (e) { e.preventDefault(); }, { passive: false });
    document.addEventListener('touchmove', function (e) {
      if (e.touches && e.touches.length > 1) e.preventDefault();
    }, { passive: false });

    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncViewport);
      window.visualViewport.addEventListener('scroll', syncViewport);
    }
    window.addEventListener('resize', syncViewport);

    bindNoteDrag();
    bindFolderDrag();

    if ('serviceWorker' in navigator &&
        (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    try { localStorage.setItem('memo.probe', '1'); localStorage.removeItem('memo.probe'); }
    catch (e) { storageOK = false; }
    notes = loadNotes();
    folders = loadFolders();
    pref = loadPref();
    fontState = loadFontState();
    profile = loadProfile();
    applyAppearance();
    updateFontCurrent();
    renderPresets();
    applyProfile();
    syncViewport();
    ensureOrders();
    ensureFolderOrders();
    cleanupFolderRefs();
    var p = pref.folderPrefs[pref.view];
    if (p) {
      if (['updatedAt', 'createdAt', 'title', 'custom'].indexOf(p.sortKey) >= 0) pref.sortKey = p.sortKey;
      pref.sortDir = p.sortDir === 'asc' ? 'asc' : 'desc';
    }
    bindEvents();
    renderList();
    renderDrawer();
    switchView('list');
    // 本地文件在 IndexedDB 里，异步取回头像与当前字体
    idbGet('avatar').then(function (v) {
      var d = typeof v === 'string' ? v : (v && v.data);
      if (d) { avatarData = d; profile.hasAvatar = true; applyProfile(); }
    }).catch(function () {});
    refreshFonts();
    if (!storageOK) toast('浏览器存储不可用，数据无法长期保存');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
