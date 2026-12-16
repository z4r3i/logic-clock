# -*- coding: utf-8 -*-
"""Extract translatable Persian UI strings from source files.

Scans HTML (text nodes + attributes + inline scripts), JS (string/template
literals), and Python (string constants) and writes a normalised list of
unique Persian fragments to tools/i18n_fa_keys.json.  The same extraction is
used by tools/i18n.py when syncing the committed translation registry.
"""
import ast, io, json, os, re, sys, tokenize
from html import unescape

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)

SOURCE_FILES = [
    'index.html',
    'docs/shopping_checklist_fa.html',
    'visuals/lab_ui.html',
    'visuals/physical_wiring_ui.html',
    'visuals/pw_app.js',
    'visuals/pw_draw.js',
    'visuals/board_layout.py',
    'visuals/board_model.py',
    'visuals/gen_full_schematic.py',
    'visuals/gen_physical_wiring.py',
    'visuals/gen_build_guide.py',
    'visuals/gen_physical_print.py',
    'sim/circuit_engine.js',
    'sim/clock_engine.js',
    'transistor-clock/visuals/gen_assessment.py',
]

FA_RE = re.compile(r'[\u0622-\u06cc\u067e\u0686\u0698\u06af\u0670\u064b-\u0652]')
# Placeholders left after splitting (python %s / format / double underscore).
PLACEHOLDER_RE = re.compile(r'%\([^)]*\)[sdfr]|%[sdfr]|\{[A-Za-z0-9_]*\}|__[A-Za-z0-9_]+__|\x00')
ATTRS = ('title', 'placeholder', 'aria-label', 'alt')


def has_fa(s):
    return bool(s and FA_RE.search(s))


def norm_fragment(s):
    s = s.strip()
    # Fragments that start inside a JS-concatenated tag attribute can carry
    # the closing quote+angle of the attribute; strip that markup tail.
    if s.startswith('">') or s.startswith("'>"):
        s = s[2:].strip()
    if not s or not has_fa(s):
        return None
    s = re.sub(r'\s+', ' ', s)
    return s.strip() or None


def add_fragment(out, s):
    if not s:
        return
    for part in PLACEHOLDER_RE.split(s):
        k = norm_fragment(part)
        if k:
            out.add(k)


class FragHTMLParser:
    """HTML fragment parser collecting Persian text nodes and attributes."""

    def __init__(self, out):
        self.out = out
        self.skip_stack = []
        self.script_buf = []

    def feed(self, html):
        from html.parser import HTMLParser

        outer = self

        class P(HTMLParser):
            def __init__(self):
                super().__init__(convert_charrefs=True)
                self.in_script = False
                self.script_parts = []

            def handle_starttag(self, tag, attrs):
                tag = tag.lower()
                for k, v in attrs:
                    if v and k.lower() in ATTRS:
                        add_fragment(outer.out, v)
                if tag in ('script', 'style'):
                    self.in_script = tag

            def handle_startendtag(self, tag, attrs):
                for k, v in attrs:
                    if v and k.lower() in ATTRS:
                        add_fragment(outer.out, v)

            def handle_endtag(self, tag):
                tag = tag.lower()
                if self.in_script == tag:
                    if tag == 'script':
                        for ch in js_string_chunks(''.join(self.script_parts)):
                            add_html_or_text(outer.out, ch)
                    self.in_script = False
                    self.script_parts = []

            def handle_data(self, data):
                if self.in_script == 'script':
                    self.script_parts.append(data)
                elif self.in_script == 'style':
                    return
                else:
                    add_fragment(outer.out, data)

        p = P()
        p.feed(html)
        p.close()


def looks_like_html(s):
    return bool(re.search(r'</?[A-Za-z][A-Za-z0-9-]*(\s|>|/)', s))


def add_html_or_text(out, s):
    if not s:
        return
    if looks_like_html(s):
        FragHTMLParser(out).feed(s)
    else:
        add_fragment(out, s)


# ---------------------------------------------------------------------------
# JavaScript string/template literal extractor
# ---------------------------------------------------------------------------

def _js_unescape(raw):
    # Minimal JS escape decoding for string literal contents.
    out = []
    i = 0
    n = len(raw)
    simple = {'n': '\n', 't': '\t', 'r': '\r', 'b': '\b', 'f': '\f', 'v': '\v', '0': '\0'}
    while i < n:
        c = raw[i]
        if c != '\\':
            out.append(c)
            i += 1
            continue
        i += 1
        if i >= n:
            break
        e = raw[i]
        if e in simple:
            out.append(simple[e])
            i += 1
        elif e == 'x' and i + 2 < n:
            try:
                out.append(chr(int(raw[i + 1:i + 3], 16)))
                i += 3
            except ValueError:
                out.append('x')
                i += 1
        elif e == 'u':
            if i + 1 < n and raw[i + 1] == '{':
                j = raw.find('}', i + 2)
                if j > 0:
                    try:
                        out.append(chr(int(raw[i + 2:j], 16)))
                    except ValueError:
                        pass
                    i = j + 1
                    continue
            try:
                out.append(chr(int(raw[i + 1:i + 5], 16)))
                i += 5
            except ValueError:
                i += 1
        elif e == '\n':
            i += 1
        elif e in ('\r',):
            i += 1
            if i < n and raw[i] == '\n':
                i += 1
        else:
            out.append(e)
            i += 1
    return ''.join(out)


def js_string_chunks(code):
    """Return string-literal and template-literal quasi chunks from JS code."""
    res = []
    n = len(code)
    i = 0
    # track last significant token char to tell regex literals from division
    last_sig = ''

    def read_quoted(pos, q):
        start = pos + 1
        j = start
        buf = []
        while j < n:
            c = code[j]
            if c == '\\':
                buf.append(code[j:j + 2])
                j += 2
                continue
            if c == q:
                return _js_unescape(''.join(buf)), j + 1
            if c == '\n':
                # unterminated string; bail
                return _js_unescape(''.join(buf)), j
            buf.append(c)
            j += 1
        return _js_unescape(''.join(buf)), j

    def skip_regex(pos):
        # pos points at opening '/'
        j = pos + 1
        in_class = False
        while j < n:
            c = code[j]
            if c == '\\':
                j += 2
                continue
            if c == '[':
                in_class = True
            elif c == ']':
                in_class = False
            elif c == '/' and not in_class:
                j += 1
                while j < n and code[j].isalpha():
                    j += 1
                return j
            elif c == '\n':
                return pos + 1
            j += 1
        return n

    def scan(pos, stop_brace=False, depth_brace=0):
        nonlocal last_sig
        j = pos
        while j < n:
            c = code[j]
            if c in ' \t\r\n':
                j += 1
                continue
            if stop_brace and c == '}' and depth_brace == 0:
                return j + 1
            if c == '/' and j + 1 < n and code[j + 1] == '/':
                k = code.find('\n', j)
                j = n if k < 0 else k + 1
                continue
            if c == '/' and j + 1 < n and code[j + 1] == '*':
                k = code.find('*/', j + 2)
                j = n if k < 0 else k + 2
                continue
            if c == '/' and last_sig not in (')', ']', '}', 'identifier', 'number', '$', '"', "'", '`'):
                j = skip_regex(j)
                last_sig = 'regex'
                continue
            if c in ("'", '"'):
                s, nj = read_quoted(j, c)
                res.append(s)
                j = nj
                last_sig = 'string'
                continue
            if c == '`':
                # template literal: keep the whole template as one string with
                # NUL markers for ${...} expressions so partial HTML tags are
                # parsed correctly across interpolation boundaries.
                j += 1
                pieces = []
                seg = []
                while j < n:
                    ch = code[j]
                    if ch == '\\':
                        seg.append(code[j:j + 2])
                        j += 2
                        continue
                    if ch == '`':
                        pieces.append(_js_unescape(''.join(seg)))
                        j += 1
                        break
                    if ch == '$' and j + 1 < n and code[j + 1] == '{':
                        pieces.append(_js_unescape(''.join(seg)))
                        seg = []
                        j = scan(j + 2, stop_brace=True, depth_brace=0)
                        pieces.append('\x00')
                        continue
                    seg.append(ch)
                    j += 1
                else:
                    pieces.append(_js_unescape(''.join(seg)))
                res.append(''.join(pieces))
                last_sig = 'string'
                continue
            if c == '{':
                # only relevant inside expression scanning; continue
                j += 1
                last_sig = '{'
                continue
            if c == '}':
                j += 1
                if stop_brace and depth_brace == 0:
                    return j
                last_sig = '}'
                continue
            if c.isalnum() or c in '_$':
                k = j
                while k < n and (code[k].isalnum() or code[k] in '_$'):
                    k += 1
                tok = code[j:k]
                last_sig = 'number' if tok[0].isdigit() else 'identifier'
                j = k
                continue
            last_sig = c
            j += 1
        return j

    scan(0)
    return res


def extract_html_file(path, out):
    text = open(path, encoding='utf-8').read()
    FragHTMLParser(out).feed(text)


def extract_js_file(path, out):
    code = open(path, encoding='utf-8').read()
    for ch in js_string_chunks(code):
        add_html_or_text(out, ch)


def extract_py_file(path, out):
    src = open(path, encoding='utf-8').read()
    try:
        tree = ast.parse(src)
    except SyntaxError:
        return
    for node in ast.walk(tree):
        if isinstance(node, ast.Constant) and isinstance(node.value, str):
            s = node.value
            if not has_fa(s):
                continue
            add_html_or_text(out, s)
        elif isinstance(node, ast.JoinedStr):
            # f-string literal pieces are Constants visited above; nothing else
            pass


def extract_all(root=ROOT):
    out = set()
    for rel in SOURCE_FILES:
        p = os.path.join(root, rel)
        if not os.path.exists(p):
            sys.stderr.write('missing source: %s\n' % rel)
            continue
        if rel.endswith('.html'):
            extract_html_file(p, out)
        elif rel.endswith('.js'):
            extract_js_file(p, out)
        elif rel.endswith('.py'):
            extract_py_file(p, out)
    return sorted(out)


if __name__ == '__main__':
    if hasattr(sys.stdout, 'buffer'):
        sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
    keys = extract_all()
    outpath = os.path.join(HERE, 'i18n_fa_keys.json')
    with open(outpath, 'w', encoding='utf-8') as f:
        json.dump(keys, f, ensure_ascii=False, indent=1)
    print('extracted', len(keys), 'unique Persian fragments ->', outpath)
    for k in keys[:15]:
        print(' -', k[:110])
