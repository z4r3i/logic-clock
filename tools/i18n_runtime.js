/* logic-clock trilingual runtime (English / Russian / Persian) — inlined into standalone pages. */
(function () {
  'use strict';
  var DATA = window.__LC_I18N__ || {};
  var STORE_KEY = 'logic-clock-lang';
  var LANGS = ['en', 'ru', 'fa'];
  var lang = 'en';

  function readInitialLang() {
    var q = null;
    try { q = new URLSearchParams(location.search).get('lang'); } catch (e) {}
    if (q && LANGS.indexOf(q) >= 0) {
      try { localStorage.setItem(STORE_KEY, q); } catch (e) {}
      return q;
    }
    try {
      var saved = localStorage.getItem(STORE_KEY);
      if (saved && LANGS.indexOf(saved) >= 0) return saved;
    } catch (e) {}
    return 'en';
  }
  lang = readInitialLang();
  try { localStorage.setItem(STORE_KEY, lang); } catch (e) {}

  var root = document.documentElement;
  root.lang = lang;
  root.dir = lang === 'fa' ? 'rtl' : 'ltr';
  root.setAttribute('data-lang', lang);

  function escRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
  function isFaChar(ch) { return !!ch && /[\u0600-\u06FF\u200c]/.test(ch); }
  function isWordChar(ch) { return !!ch && /[A-Za-z0-9_]/.test(ch); }
  function asciiDigits(s) {
    return s.replace(/[\u06F0-\u06F9\u0660-\u0669]/g, function (c) {
      var code = c.charCodeAt(0);
      return String(code >= 0x06F0 ? code - 0x06F0 : code - 0x0660);
    });
  }
  // Arabic punctuation / separators -> ASCII for EN/RU output.
  function normalizePunct(s) {
    return s
      .replace(/\u060C/g, ',')    // Arabic comma
      .replace(/\u061B/g, ';')    // Arabic semicolon
      .replace(/\u066A/g, '%')    // Arabic percent
      .replace(/\u066C/g, ',')    // Arabic thousands separator
      .replace(/\u066B/g, '.')    // Arabic decimal separator
      .replace(/\u061F/g, '?');   // Arabic question mark
  }

  function makeReplacer(keys, values) {
    if (!keys || !keys.length) return null;
    var map = Object.create(null);
    var entries = [];
    for (var i = 0; i < keys.length; i++) {
      var raw = keys[i], val = values[i];
      if (!raw || !val) continue;
      var k = raw.replace(/\s+/g, ' ').trim();
      if (!k) continue;
      if (map[k] !== undefined) continue;
      map[k] = val;
      entries.push(k);
    }
    if (!entries.length) return null;
    entries.sort(function (a, b) { return b.length - a.length; });
    var tokens = entries.map(function (k) {
      var body = k.split(' ').map(escRe).join('\\s+');
      var first = k.charAt(0), last = k.charAt(k.length - 1);
      var pre = '', post = '';
      if (isFaChar(first)) pre = '(?<![\\u0600-\\u06FF\\u200c])';
      else if (isWordChar(first)) pre = '(?<![A-Za-z0-9_])';
      if (isFaChar(last)) post = '(?![\\u0600-\\u06FF\\u200c])';
      else if (isWordChar(last)) post = '(?![A-Za-z0-9_])';
      return pre + body + post;
    });
    var re = new RegExp(tokens.join('|'), 'g');
    return function (str) {
      return str.replace(re, function (m) {
        var k = m.replace(/\s+/g, ' ').trim();
        var v = map[k];
        return v === undefined ? m : v;
      });
    };
  }

  var fa2en = makeReplacer(DATA.k, DATA.en);
  var fa2ru = makeReplacer(DATA.k, DATA.ru);
  var en2fa = makeReplacer(DATA.dk, DATA.dfa);
  var en2ru = makeReplacer(DATA.dk, DATA.dru);

  var cache = Object.create(null);
  var cacheSize = 0;
  function translateString(s) {
    if (typeof s !== 'string' || !s) return s;
    var hit = cache[s];
    if (hit !== undefined) return hit;
    var out = s;
    if (lang === 'fa') {
      if (en2fa && /[A-Za-z]/.test(out)) out = en2fa(out);
    } else if (lang === 'ru') {
      if (en2ru && /[A-Za-z]/.test(out)) out = en2ru(out);
      if (fa2ru && /[\u0600-\u06FF]/.test(out)) out = fa2ru(out);
      out = asciiDigits(out);
      out = normalizePunct(out);
    } else {
      if (fa2en && /[\u0600-\u06FF]/.test(out)) out = fa2en(out);
      out = asciiDigits(out);
      out = normalizePunct(out);
    }
    if (cacheSize > 6000) { cache = Object.create(null); cacheSize = 0; }
    cache[s] = out; cacheSize++;
    return out;
  }

  var ATTRS = ['title', 'placeholder', 'aria-label', 'alt'];
  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1 };

  function mapHref(href) {
    if (!href) return href;
    var m = /^([^#?]*)(.*)$/.exec(href);
    if (!m) return href;
    var base = m[1], rest = m[2], out = base;
    if (lang === 'en' || lang === 'ru') {
      out = out.replace(/(^|\/)docs\/design_fa\.md$/, '$1docs/design_' + lang + '.md');
      out = out.replace(/(^|\/)ring_vs_cmos_fa\.md$/, '$1ring_vs_cmos_' + lang + '.md');
    }
    if (lang === 'ru' || lang === 'fa') {
      out = out.replace(/(^|\/)transistor-clock\/README\.md$/, '$1transistor-clock/README.' + lang + '.md');
    }
    if (lang === 'en' || lang === 'ru') {
      out = out.replace(/(_fa)(\.pdf)$/, '_' + lang + '$2');
      out = out.replace(/(^|\/)physical_wiring\.pdf$/, '$1physical_wiring_' + lang + '.pdf');
    }
    return out === base ? href : out + rest;
  }

  function translateTextNode(node) {
    var s = node.nodeValue;
    if (!s) return;
    var t = translateString(s);
    if (t !== s) node.nodeValue = t;
  }

  function translateAttrs(el) {
    for (var i = 0; i < ATTRS.length; i++) {
      var a = ATTRS[i];
      if (el.hasAttribute && el.hasAttribute(a)) {
        var v = el.getAttribute(a);
        var nv = translateString(v);
        if (nv !== v) el.setAttribute(a, nv);
      }
    }
    if (el.tagName === 'A' && el.hasAttribute('href')) {
      var h = el.getAttribute('href');
      var nh = mapHref(h);
      if (nh !== h) el.setAttribute('href', nh);
    }
  }

  function walk(node) {
    if (!node) return;
    if (node.nodeType === 3) { translateTextNode(node); return; }
    if (node.nodeType !== 1) return;
    if (SKIP_TAGS[node.tagName]) return;
    if (node.id === 'lc-lang-switch' || node.id === 'lc-i18n-data' || node.id === 'lc-i18n-runtime') return;
    translateAttrs(node);
    for (var c = node.firstChild; c; c = c.nextSibling) walk(c);
  }

  function translatePage() {
    if (observer) observer.disconnect();
    walk(document.documentElement);
    observe();
  }

  var observer = null;
  function observe() {
    if (!observer || !document.documentElement) return;
    observer.observe(document.documentElement, {
      childList: true, subtree: true, characterData: true,
      attributes: true, attributeFilter: ATTRS.concat(['href'])
    });
  }

  function startObserver() {
    if (!window.MutationObserver) return;
    observer = new MutationObserver(function (muts) {
      observer.disconnect();
      try {
        for (var i = 0; i < muts.length; i++) {
          var m = muts[i];
          if (m.type === 'childList') {
            for (var j = 0; j < m.addedNodes.length; j++) walk(m.addedNodes[j]);
          } else if (m.type === 'characterData') {
            translateTextNode(m.target);
          } else if (m.type === 'attributes') {
            var el = m.target;
            if (el.id === 'lc-lang-switch') continue;
            if (m.attributeName === 'href') {
              if (el.tagName === 'A') {
                var h = el.getAttribute('href'), nh = mapHref(h);
                if (nh !== h) el.setAttribute('href', nh);
              }
            } else {
              var v = el.getAttribute(m.attributeName);
              if (v != null) {
                var nv = translateString(v);
                if (nv !== v) el.setAttribute(m.attributeName, nv);
              }
            }
          }
        }
      } finally { observe(); }
    });
    observe();
  }

  function installSwitch() {
    if (document.getElementById('lc-lang-switch')) return;
    var style = document.createElement('style');
    style.textContent = '#lc-lang-switch{position:fixed;bottom:12px;inset-inline-start:12px;z-index:99999;display:flex;gap:2px;align-items:center;padding:4px;border-radius:999px;background:#161b22;border:1px solid #30363d;box-shadow:0 2px 10px rgba(0,0,0,.35);font:12px/1 system-ui,"Segoe UI",Tahoma,sans-serif;direction:ltr}' +
      '#lc-lang-switch button{border:0;background:transparent;color:#9caabb;padding:4px 9px;border-radius:999px;cursor:pointer;font:inherit;line-height:1.2}' +
      '#lc-lang-switch button:hover{color:#e6edf3}' +
      '#lc-lang-switch button[aria-pressed="true"]{background:#238636;color:#fff}' +
      '@media print{#lc-lang-switch{display:none!important}}';
    (document.head || document.documentElement).appendChild(style);
    var box = document.createElement('div');
    box.id = 'lc-lang-switch';
    box.setAttribute('role', 'group');
    var names = { en: 'English', ru: 'Русский', fa: 'فارسی' };
    var shortNames = { en: 'EN', ru: 'RU', fa: 'FA' };
    LANGS.forEach(function (l) {
      var b = document.createElement('button');
      b.type = 'button';
      b.textContent = shortNames[l];
      b.title = names[l];
      b.setAttribute('aria-label', names[l]);
      b.setAttribute('aria-pressed', l === lang ? 'true' : 'false');
      b.addEventListener('click', function () {
        try { localStorage.setItem(STORE_KEY, l); } catch (e) {}
        var u;
        try { u = new URL(location.href); u.searchParams.delete('lang'); } catch (e) { u = null; }
        if (u) location.href = u.toString(); else location.reload();
      });
      box.appendChild(b);
    });
    document.body.appendChild(box);
  }

  function ready() {
    translatePage();
    startObserver();
    installSwitch();
  }
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', ready);
  } else {
    ready();
  }

  window.LC_I18N = {
    get lang() { return lang; },
    languages: LANGS.slice(),
    translate: translateString,
    setLang: function (l) {
      if (LANGS.indexOf(l) < 0) return;
      try { localStorage.setItem(STORE_KEY, l); } catch (e) {}
      var u = new URL(location.href); u.searchParams.delete('lang');
      location.href = u.toString();
    }
  };
})();
