/* Mnemora — 纯前端、无后端
   默认零第三方请求；只有用户主动添加字体直链、或在自定义 CSS 里写 url() 时才会发起外部请求。 */
(function () {
  'use strict';

  var KEY_NOTES = 'fanwai.notes.v1';
  var KEY_PREF = 'fanwai.pref.v1';
  var KEY_FOLDERS = 'memo.folders.v1';
  var KEY_FONT = 'memo.font.v1';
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

  /* ---------------- 时间 ----------------
     列表统一显示绝对时间：月/日不补零，时/分补零，24 小时制。 */
  function formatAbs(ts) {
    var d = new Date(ts);
    return d.getFullYear() + '-' + (d.getMonth() + 1) + '-' + d.getDate() +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
  function fileStamp() {
    var d = new Date();
    return '' + d.getFullYear() + pad(d.getMonth() + 1) + pad(d.getDate()) + '-' + pad(d.getHours()) + pad(d.getMinutes());
  }

  /* ---------------- 存储 ---------------- */
  var notes = [];
  var folders = [];
  var pref = { sortKey: 'updatedAt', sortDir: 'desc', view: 'all', folderPrefs: {} };
  var storageOK = true;
  var FALLBACK_STACK = '-apple-system, BlinkMacSystemFont, "SF Pro Text", "PingFang SC", "Helvetica Neue", "Microsoft YaHei", sans-serif';
  var MIN_SCALE = 0.75, MAX_SCALE = 1.3, SCALE_STEP = 0.05;
  var DEFAULT_TITLE_COLOR = '#111111', DEFAULT_BODY_COLOR = '#111111';
  var DEFAULT_CSS = [
    '/* Mnemora 默认美化 · 可自由修改；清空即回到基础样式 */',
    '',
    '/* 列表行：轻圆角与柔和按压反馈 */',
    '.note-item { border-radius: 6px; }',
    '.note-item:active { background: var(--surface); }',
    '',
    '/* 顶栏与返回栏：更轻的分隔线 */',
    '.topbar, .subbar { border-bottom-color: #f0f0f0; }',
    '',
    '/* 按钮、步进器、输入框：统一圆角 */',
    '.btn, .stepper__btn, .color-pick__hex { border-radius: 6px; }',
    '',
    '/* 搜索栏：更浅的底色 */',
    '.searchbar { background: #f7f7f7; }',
    '',
    '/* 设置最后一行：去掉分隔线，留白收尾 */',
    '.settings .setting-row:last-of-type { border-bottom: 0; }',
    '',
    '/* 空状态与抽屉标题：字距稍松 */',
    '.empty__title { letter-spacing: .04em; }',
    '.drawer__title { letter-spacing: .18em; }'
  ].join('\n');
  var fontState = {
    fonts: [], activeId: null, scale: 1,
    titleColor: DEFAULT_TITLE_COLOR, bodyColor: DEFAULT_BODY_COLOR, css: DEFAULT_CSS
  };
  var customFaces = [];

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
      createdAt: created,
      updatedAt: updated,
      order: Number.isFinite(order) ? order : 0,
      folderId: (n.folderId == null || n.folderId === '') ? null : String(n.folderId)
    };
  }
  function normalizeFolder(f) {
    var order = Number(f.order);
    return {
      id: String(f.id || uid()),
      name: typeof f.name === 'string' ? f.name : '未命名',
      order: Number.isFinite(order) ? order : 0,
      createdAt: Number(f.createdAt) || Date.now()
    };
  }
  function loadNotes() {
    try {
      var raw = localStorage.getItem(KEY_NOTES);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (n) { return n && typeof n === 'object'; }).map(normalizeNote);
    } catch (e) { return []; }
  }
  function loadFolders() {
    try {
      var raw = localStorage.getItem(KEY_FOLDERS);
      if (!raw) return [];
      var arr = JSON.parse(raw);
      if (!Array.isArray(arr)) return [];
      return arr.filter(function (f) { return f && typeof f === 'object'; }).map(normalizeFolder);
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

  /* ---------------- 字体与全局字号 ----------------
     字体直链由用户自行填写，通过 FontFace API 加载；不注入 CSS 文本、不加载第三方脚本。
     只有「当前启用」的那一个字体会实际发起网络请求。 */
  function clampScale(v) {
    if (!Number.isFinite(v)) return 1;
    return Number(Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(v / SCALE_STEP) * SCALE_STEP)).toFixed(2));
  }
  function normalizeFontItem(f) {
    return {
      id: String(f.id || uid()),
      name: typeof f.name === 'string' ? f.name.slice(0, 60) : '',
      url: typeof f.url === 'string' ? f.url.slice(0, 1000) : '',
      createdAt: Number(f.createdAt) || Date.now()
    };
  }
  function normalizeColor(s, def) {
    if (typeof s !== 'string') return def;
    var v = s.trim().toLowerCase();
    if (/^#[0-9a-f]{3}$/.test(v)) v = '#' + v[1] + v[1] + v[2] + v[2] + v[3] + v[3];
    return /^#[0-9a-f]{6}$/.test(v) ? v : def;
  }
  function normalizeFontState(d) {
    var base = {
      fonts: [], activeId: null, scale: 1,
      titleColor: DEFAULT_TITLE_COLOR, bodyColor: DEFAULT_BODY_COLOR, css: DEFAULT_CSS
    };
    if (!d || typeof d !== 'object') return base;
    if (Array.isArray(d.fonts)) {
      base.fonts = d.fonts.filter(function (f) { return f && typeof f === 'object'; })
        .map(normalizeFontItem)
        .filter(function (f) { return f.name && f.url; });
    }
    if (typeof d.activeId === 'string') base.activeId = d.activeId;
    base.scale = clampScale(Number(d.scale));
    base.titleColor = normalizeColor(d.titleColor, DEFAULT_TITLE_COLOR);
    base.bodyColor = normalizeColor(d.bodyColor, DEFAULT_BODY_COLOR);
    // 空字符串是合法的「用户主动清空」，只有字段缺失才回填默认美化代码
    base.css = typeof d.css === 'string' ? d.css.slice(0, 20000) : DEFAULT_CSS;
    var has = base.fonts.some(function (f) { return f.id === base.activeId; });
    if (!has) base.activeId = null;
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
  function activeFont() {
    for (var i = 0; i < fontState.fonts.length; i++) {
      if (fontState.fonts[i].id === fontState.activeId) return fontState.fonts[i];
    }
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
      // HTTPS 页面加载 HTTP 字体会被浏览器按混合内容直接拦截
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
  function fontHost(url) {
    try { return new URL(url, location.href).host; } catch (e) { return url; }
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
  }
  function applyFontFaces() {
    customFaces.forEach(function (face) { try { document.fonts.delete(face); } catch (e) { /* 忽略 */ } });
    customFaces = [];
    var f = activeFont();
    if (!f || !fontUrlIsAllowed(f.url) || !('FontFace' in window) || !document.fonts) return Promise.resolve(false);
    try {
      var face = new FontFace(f.name, fontSource(f));
      return face.load().then(function () {
        document.fonts.add(face);
        customFaces.push(face);
        return true;
      }).catch(function () { return false; });
    } catch (e) { return Promise.resolve(false); }
  }
  function refreshFonts() {
    applyFontStack();
    return applyFontFaces();
  }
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
    document.documentElement.style.setProperty('--ink-title', fontState.titleColor);
    document.documentElement.style.setProperty('--ink-body', fontState.bodyColor);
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
  /* 自定义 CSS：只写 textContent，不拼 HTML、不执行脚本 */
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
    // 统一顺序：取消在左（纵向排列时在最下），确定/保存/删除等主操作在右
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
  function promptDialog(title, def) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'prompt';
      $('#dialog-title').textContent = title;
      $('#dialog-body').textContent = '';
      $('#dialog-body').hidden = true;
      resetDialogExtras();
      var input = $('#dialog-input');
      input.hidden = false;
      input.placeholder = '档案夹名称';
      input.value = def || '';
      fillActions([{ label: '确定', value: 'ok', solid: true }, { label: '取消', value: 'cancel' }]);
      $('#overlay').hidden = false;
      setTimeout(function () { try { input.focus(); input.select(); } catch (e) {} }, 60);
    });
  }
  /* 新增 / 编辑字体：名称 + 字体文件直链两个字段 */
  function fontFormDialog(font) {
    return new Promise(function (resolve) {
      dialogResolve = resolve;
      dialogMode = 'fontform';
      $('#dialog-title').textContent = font ? '编辑字体' : '新增字体';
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
  /* 编辑页的档案夹切换：弹窗列表，选中值写回隐藏 select，保存时生效 */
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
      folders.slice().sort(function (a, b) { return a.order - b.order; }).forEach(function (f) {
        opts.push([f.id, f.name]);
      });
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

  /* 复制：安全上下文优先 Clipboard API；HTTP / file:// 走同步降级（须在用户手势栈内） */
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
    if (pref.sortKey === 'custom') {
      list.sort(function (a, b) { return a.order - b.order; });
    } else {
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
  var editingId = null;      // null = 新增
  var searchQuery = '';
  var dragMode = false;     // 自定义顺序的拖拽态（不持久化）

  function switchView(name) {
    var views = { list: '#view-list', editor: '#view-editor', settings: '#view-settings' };
    Object.keys(views).forEach(function (k) { $(views[k]).hidden = k !== name; });
    currentView = name;
    $('#topbar').hidden = name !== 'list';
    try { window.scrollTo(0, 0); } catch (e) { /* 忽略 */ }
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
    if (excerpt) body.appendChild(el('div', 'note-item__excerpt', excerpt));
    // 时间显示随排序方式切换：编辑时间排序 → 最后编辑时间；其余 → 创建时间
    var timeText = pref.sortKey === 'updatedAt'
      ? '编辑于 ' + formatAbs(n.updatedAt)
      : formatAbs(n.createdAt);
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

  /* ---------------- 编辑（点开即编辑） ---------------- */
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
  function autoGrowContent() {
    var t = $('#field-content');
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight, 240) + 'px';
  }
  function autoGrowTitle() {
    var t = $('#field-title');
    t.style.height = 'auto';
    t.style.height = Math.max(t.scrollHeight, 40) + 'px';
  }
  function openEditor(id) {
    editingId = id || null;
    var n = id ? findNote(id) : null;
    $('#field-title').value = n ? n.title : '';
    $('#field-content').value = n ? n.content : '';
    var defaultFolder = (pref.view === 'all' || pref.view === 'unfiled') ? '' : pref.view;
    renderFolderSelect(n ? (n.folderId || '') : defaultFolder);
    $('#btn-delete').hidden = !n;
    switchView('editor');
    autoGrowTitle();
    autoGrowContent();
    if (!n) setTimeout(function () { try { $('#field-title').focus(); } catch (e) {} }, 60);
  }
  function saveEditor() {
    // 标题框用 textarea 做视觉折行，但数据仍保持单行：换行合并成空格
    var title = $('#field-title').value.replace(/\s*[\r\n]+\s*/g, ' ').trim();
    var content = $('#field-content').value;
    var folderId = $('#field-folder').value || null;
    if (!title && !content.trim()) { toast('标题和内容至少填一项'); return; }
    var t = Date.now();
    if (editingId) {
      var n = findNote(editingId);
      if (!n) { toast('条目已不存在'); switchView('list'); renderList(); return; }
      n.title = title; n.content = content; n.folderId = folderId; n.updatedAt = t;
    } else {
      var maxOrder = notes.reduce(function (m, x) { return Math.max(m, Number(x.order) || 0); }, -1);
      notes.push({ id: uid(), title: title, content: content, createdAt: t, updatedAt: t, order: maxOrder + 1, folderId: folderId });
    }
    if (!saveNotes()) return;
    switchView('list');
    renderList();
    renderDrawer();
    toast('已保存');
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
    var name = await promptDialog('新建档案夹', '');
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
      var name = await promptDialog('重命名档案夹', f.name);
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
    if (!fontState.activeId) {
      var chk = el('span', 'font-row__check');
      chk.appendChild(icon('i-check'));
      sys.appendChild(chk);
    }
    box.appendChild(sys);

    fontState.fonts.forEach(function (f) {
      var active = fontState.activeId === f.id;
      var row = el('div', 'font-row' + (active ? ' is-active' : ''));
      var main = el('button', 'font-row__main');
      main.type = 'button';
      main.appendChild(el('span', 'font-row__name', f.name));
      main.appendChild(el('span', 'font-row__url', fontHost(f.url)));
      main.addEventListener('click', function () { setActiveFont(f.id); });
      row.appendChild(main);
      if (active) {
        var c = el('span', 'font-row__check');
        c.appendChild(icon('i-check'));
        row.appendChild(c);
      }
      var edit = el('button', 'font-row__edit');
      edit.type = 'button';
      edit.setAttribute('aria-label', '编辑字体');
      edit.appendChild(icon('i-pencil'));
      edit.addEventListener('click', function () { addOrEditFont(f.id); });
      row.appendChild(edit);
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
      toast(ok || !f ? '已切换为' + (f ? '「' + f.name + '」' : '系统默认') : '字体加载失败，请检查直链是否支持跨域');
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
    if (fontState.fonts.some(function (f) { return f.name === name && f.id !== (id || ''); })) {
      toast('已有同名字体'); return;
    }
    if (current) { current.name = name; current.url = url; }
    else {
      var added = { id: uid(), name: name, url: url, createdAt: Date.now() };
      fontState.fonts.push(added);
      fontState.activeId = added.id;   // 新增后直接启用，省一步
    }
    saveFontState();
    updateFontCurrent();
    renderFontPanel();
    refreshFonts().then(function (ok) {
      toast(ok || !activeFont() ? (current ? '已保存' : '已新增并启用「' + name + '」') : '已保存，但字体加载失败：请检查直链是否支持跨域');
    });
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
    saveFontState();
    updateFontCurrent();
    renderFontPanel();
    refreshFonts();
    toast('已删除字体');
  }

  /* ---------------- 导入 / 导出 ---------------- */
  function exportPayload() {
    return {
      app: 'fanwai-notes',
      version: 4,
      exportedAt: new Date().toISOString(),
      count: notes.length,
      folders: folders.map(function (f) {
        return { id: f.id, name: f.name, order: f.order, createdAt: f.createdAt };
      }),
      notes: notes.map(function (n) {
        return {
          id: n.id, title: n.title, content: n.content,
          createdAt: n.createdAt, updatedAt: n.updatedAt, order: n.order, folderId: n.folderId
        };
      }),
      font: {
        fonts: fontState.fonts.map(function (f) {
          return { id: f.id, name: f.name, url: f.url, createdAt: f.createdAt };
        }),
        activeId: fontState.activeId,
        scale: fontState.scale,
        titleColor: fontState.titleColor,
        bodyColor: fontState.bodyColor,
        css: fontState.css
      }
    };
  }
  function exportFile() {
    var text = JSON.stringify(exportPayload(), null, 2);
    try {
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
    var ok = await copyText(JSON.stringify(exportPayload(), null, 2));
    toast(ok ? 'JSON 已复制，粘贴到备忘录或文件里保存' : '复制失败');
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
    return { notes: outNotes, folders: outFolders, font: (data && data.font && typeof data.font === 'object') ? normalizeFontState(data.font) : null };
  }
  async function doImport(payload) {
    var items = payload.notes;
    var fs = payload.folders;
    var r = await confirmDialog(
      '导入 ' + items.length + ' 条',
      '当前有 ' + notes.length + ' 条' + (fs.length ? '、' + fs.length + ' 个档案夹' : '') +
      '。合并会保留现有数据（相同 id 覆盖）；覆盖会清空现有数据。字体与字号设置会一并恢复。',
      [
        { label: '合并导入', value: 'merge', solid: true },
        { label: '清空后导入', value: 'replace' },
        { label: '取消', value: 'cancel' }
      ]
    );
    if (r === 'cancel' || r == null) return;
    if (r === 'replace') {
      notes = items;
      folders = fs;
    } else {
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
      refreshFonts();
    }
    renderDrawer();
    renderFolderSelect($('#field-folder').value);
    renderList();
    switchView('list');
    toast('已导入 ' + items.length + ' 条');
  }

  /* ---------------- 拖拽：备忘录顺序 ---------------- */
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

  /* ---------------- 拖拽：档案夹顺序 ---------------- */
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
      dragMode = false;   // 选中「自定义顺序」后默认是干净浏览态，点铅笔才进拖拽态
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
    $('#btn-save').addEventListener('click', saveEditor);
    $('#btn-delete').addEventListener('click', deleteCurrent);
    $('#field-content').addEventListener('input', autoGrowContent);
    $('#field-title').addEventListener('keydown', function (e) {
      if (e.key === 'Enter') e.preventDefault();   // 标题只做视觉折行，不写入换行符
    });
    $('#field-title').addEventListener('input', autoGrowTitle);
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

    bindNoteDrag();
    bindFolderDrag();

    // Service Worker 只在安全上下文注册；file:// 与局域网 HTTP 下自动跳过
    if ('serviceWorker' in navigator &&
        (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
      window.addEventListener('load', function () {
        navigator.serviceWorker.register('./sw.js').catch(function () {});
      });
    }
  }

  /* ---------------- 启动 ---------------- */
  function init() {
    try {
      localStorage.setItem('memo.probe', '1');
      localStorage.removeItem('memo.probe');
    } catch (e) { storageOK = false; }
    notes = loadNotes();
    folders = loadFolders();
    pref = loadPref();
    fontState = loadFontState();
    applyAppearance();
    updateFontCurrent();
    refreshFonts();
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
    if (!storageOK) toast('浏览器存储不可用，数据无法长期保存');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
