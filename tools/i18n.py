# -*- coding: utf-8 -*-
"""Inject the standalone trilingual runtime + per-page dictionaries into HTML.

Generators import `inject_i18n(html)` and call it on the final HTML string so
regenerated pages stay trilingual.  Static pages are updated by running:

    python tools/i18n.py inject
"""
import html as html_mod
import io
import json
import os
import re
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
START = '<!--LC_I18N_START-->'
END = '<!--LC_I18N_END-->'
BLOCK_RE = re.compile(re.escape(START) + r'.*?' + re.escape(END), re.S)
STATIC_PAGES = [
    'index.html',
    'docs/shopping_checklist_fa.html',
]

_cache = {}


def _load(name):
    if name not in _cache:
        p = os.path.join(HERE, name)
        if os.path.exists(p):
            with open(p, encoding='utf-8') as f:
                _cache[name] = f.read() if name.endswith('.js') else json.load(f)
        else:
            _cache[name] = '' if name.endswith('.js') else {}
    return _cache[name]


def reload_registries():
    _cache.clear()


def _norm_ws(s):
    return re.sub(r'\s+', ' ', s)


def _presence_variants(html):
    unesc = html_mod.unescape(html)
    unesc = unesc.replace('\\/', '/').replace('\\"', '"').replace("\\'", "'").replace('\\n', ' ')
    return [_norm_ws(html), _norm_ws(unesc)]


def _present(key, variants):
    nk = _norm_ws(key)
    return any(nk in v for v in variants)


def _filtered(reg, targets, variants, skipped=None):
    keys, cols = [], {t: [] for t in targets}
    for k in sorted(reg):
        vals = reg[k]
        if not all(vals.get(t) for t in targets):
            if skipped is not None:
                skipped.append(k)
            continue
        if not _present(k, variants):
            if skipped is not None:
                skipped.append(k)
            continue
        keys.append(k)
        for t in targets:
            cols[t].append(vals[t])
    return keys, cols


def build_payload(html):
    reg = _load('i18n_strings.json')
    dreg = _load('i18n_data.json')
    variants = _presence_variants(html)
    fa_keys, fa_cols = _filtered(reg, ['en', 'ru'], variants)
    data_keys, data_cols = _filtered(dreg, ['fa', 'ru'], variants)
    payload = {
        'k': fa_keys, 'en': fa_cols['en'], 'ru': fa_cols['ru'],
        'dk': data_keys, 'dfa': data_cols['fa'], 'dru': data_cols['ru'],
    }
    return json.dumps(payload, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')


def inject_i18n(html):
    """Return HTML with the trilingual runtime + filtered dictionaries inlined."""
    reload_registries()
    html = BLOCK_RE.sub('', html)
    runtime = _load('i18n_runtime.js')
    payload = build_payload(html)
    block = (START + '\n<script id="lc-i18n-data">window.__LC_I18N__=' + payload + ';</script>\n'
             '<script id="lc-i18n-runtime">\n' + runtime + '\n</script>\n' + END + '\n')
    m = re.search(r'</head\s*>', html, re.I)
    if m:
        return html[:m.start()] + block + html[m.start():]
    m = re.search(r'<body[^>]*>', html, re.I)
    if m:
        return html[:m.end()] + '\n' + block + html[m.end():]
    return block + html


def inject_static(root=ROOT):
    reload_registries()
    changed = []
    for rel in STATIC_PAGES:
        p = os.path.join(root, rel)
        if not os.path.exists(p):
            continue
        old = open(p, encoding='utf-8').read()
        new = inject_i18n(old)
        if new != old:
            open(p, 'w', encoding='utf-8', newline='').write(new)
            changed.append(rel)
        print('static:', rel, 'updated' if new != old else 'unchanged')
    return changed


if __name__ == '__main__':
    if hasattr(sys.stdout, 'buffer'):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    cmd = sys.argv[1] if len(sys.argv) > 1 else 'inject'
    if cmd == 'inject':
        inject_static()
    else:
        print('usage: python tools/i18n.py inject')
