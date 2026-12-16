#!/usr/bin/env node
// Translate the Persian Markdown documentation into English and Russian.
// Source of truth: *_fa.md / README.fa.md (generated files: README.md,
// README.ru.md, *_en.md, *_ru.md).  Uses the public Google dict-chrome-ex
// endpoint with batching + a persistent cache (tools/i18n_docs_cache.json).
//   node tools/translate_docs.js            # translate + write all docs
//   node tools/translate_docs.js --langs en # restrict targets
'use strict';
const fs = require('fs');
const path = require('path');
const ROOT = path.resolve(__dirname, '..');
const CACHE_FILE = path.join(__dirname, 'i18n_docs_cache.json');
const FA_RE = /[\u0622-\u06cc\u067e\u0686\u0698\u06af]/;

// Each set: directory + basename. Source is the fa file, targets en/ru.
const SETS = [
  { dir: '', base: 'README' },
  { dir: 'docs', base: 'design' },
  { dir: 'transistor-clock', base: 'README' },
  { dir: 'transistor-clock/docs', base: 'design' },
  { dir: 'transistor-clock/docs', base: 'ring_vs_cmos' },
];
const fileFor = (base, lang) => {
  if (base === 'README') return lang === 'en' ? 'README.md' : 'README.' + lang + '.md';
  return base + '_' + lang + '.md';
};
const NAV_RE = /^>\s*🌐\s*\*\*(Language|Язык|زبان):\*\*/;

const args = process.argv.slice(2);
const langsArg = args.indexOf('--langs');
const TARGETS = langsArg >= 0 ? args[langsArg + 1].split(',') : ['en', 'ru'];

const cache = fs.existsSync(CACHE_FILE) ? JSON.parse(fs.readFileSync(CACHE_FILE, 'utf8')) : {};
let cacheDirty = 0;
function saveCache(force) {
  cacheDirty++;
  if (force || cacheDirty >= 20) {
    fs.writeFileSync(CACHE_FILE, JSON.stringify(cache), 'utf8');
    cacheDirty = 0;
  }
}

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

async function fetchJson(url, timeoutMs = 30000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    const text = await r.text();
    if (!r.ok || /captcha-form|<html/i.test(text.slice(0, 200))) {
      const err = new Error('HTTP ' + r.status);
      err.status = r.status;
      throw err;
    }
    return JSON.parse(text);
  } finally {
    clearTimeout(t);
  }
}

async function translateBatch(texts, tl) {
  const qs = texts.map(t => 'q=' + encodeURIComponent(t)).join('&');
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=fa&tl=${tl}&${qs}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const data = await fetchJson(url);
      if (Array.isArray(data) && data.length === texts.length) {
        const out = data.map(x => Array.isArray(x) ? x[0] : x);
        if (out.every(x => typeof x === 'string')) return out;
      }
    } catch (e) { /* retry */ }
    await sleep(1500 * Math.pow(1.7, attempt));
  }
  // fallback: single requests
  const out = [];
  for (const t of texts) {
    let val = null;
    for (let attempt = 0; attempt < 5 && val === null; attempt++) {
      try {
        const url2 = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=fa&tl=${tl}&q=${encodeURIComponent(t)}`;
        const data = await fetchJson(url2);
        if (typeof data === 'string') val = data;
        else if (Array.isArray(data) && data.length) val = Array.isArray(data[0]) ? data[0][0] : data[0];
        if (typeof val !== 'string') val = null;
      } catch (e) { /* retry */ }
      if (val === null) {
        try {
          const url3 = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=fa&tl=${tl}&dt=t&q=${encodeURIComponent(t)}`;
          const data = await fetchJson(url3);
          if (Array.isArray(data) && Array.isArray(data[0])) val = data[0].map(x => x[0]).join('');
        } catch (e) { /* retry */ }
      }
      if (val === null) await sleep(2000 * (attempt + 1));
    }
    out.push(val === null ? t : val);
    await sleep(400);
  }
  return out;
}

async function translateAll(units, tl) {
  let done = 0;
  const todo = [];
  for (const u of units) {
    const key = tl + '\u0000' + u;
    if (cache[key] === undefined) todo.push(u);
  }
  const unique = [...new Set(todo)];
  console.error(`[docs fa->${tl}] ${unique.length} new of ${units.length} units`);
  for (let i = 0; i < unique.length;) {
    const batch = [];
    let len = 0;
    while (i < unique.length && batch.length < 12) {
      const t = unique[i];
      const enc = encodeURIComponent(t).length + 3;
      if (batch.length && len + enc > 4500) break;
      batch.push(t); len += enc; i++;
    }
    let out = null;
    for (let attempt = 0; attempt < 5 && !out; attempt++) {
      try {
        out = await translateBatch(batch, tl);
        if (!out || out.length !== batch.length) out = null;
      } catch (e) { out = null; }
      if (!out) await sleep(5000 * (attempt + 1));
    }
    if (!out) throw new Error('translation failed for batch starting: ' + batch[0].slice(0, 40));
    batch.forEach((t, j) => { cache[tl + '\u0000' + t] = out[j]; });
    saveCache();
    done += batch.length;
    process.stderr.write(`\r[docs fa->${tl}] ${done}/${unique.length}`);
    await sleep(350);
  }
  saveCache(true);
  if (unique.length) console.error();
}

// ---------------------------------------------------------------------------
// Protect tokens (inline code, link targets, URLs, HTML tags, placeholders)
// ---------------------------------------------------------------------------
function protect(text) {
  const tokens = [];
  const put = m => {
    const idx = tokens.length;
    tokens.push(m);
    return `\u27e6${idx}\u27e7`;
  };
  let out = text;
  out = out.replace(/`[^`\n]*`/g, put);
  out = out.replace(/\]\([^)\n]*\)/g, put);
  out = out.replace(/<https?:\/\/[^>\s]+>/g, put);
  out = out.replace(/https?:\/\/[^\s)|]+/g, put);
  out = out.replace(/<[^>\n]+>/g, put);
  out = out.replace(/(__[A-Z][A-Z0-9_]*__|\{[A-Za-z0-9_]*\}|%[sd])/g, put);
  // Keep emphasis markers as tokens too so translation cannot drop them.
  out = out.replace(/(\*\*|__)/g, put);
  return { text: out, tokens };
}

function restore(text, tokens) {
  let out = text;
  for (let pass = 0; pass < 2; pass++) {
    out = out.replace(/\u27e6\s*(\d+)\s*\u27e7/g, (m, i) => tokens[+i] !== undefined ? tokens[+i] : m);
  }
  // Normalise spaces around restored spans lightly
  out = out.replace(/[ \t]+\n/g, '\n');
  return out;
}

function maskLine(text, units) {
  const { text: masked, tokens } = protect(text);
  if (!FA_RE.test(text)) return { masked, tokens, key: null };
  const sentences = [];
  // Split masked text into chunks at token boundaries, but translate the
  // whole masked string as one unit so word order is natural.
  units.push(masked);
  return { masked, tokens, key: masked };
}

function unmask(translated, masked, tokens) {
  if (translated === undefined) translated = masked;
  return restore(translated, tokens);
}

function hasFa(s) { return FA_RE.test(s); }

function splitPrefix(line) {
  let rest = line;
  let prefix = '';
  for (;;) {
    const m = /^(\s{0,8}(?:>\s?|[-*+]\s+|\d+\.\s+|#{1,6}\s+))/.exec(rest);
    if (!m) break;
    prefix += m[0];
    rest = rest.slice(m[0].length);
    // Only one list/quote marker chain (nested quotes/lists)
    if (prefix.length > 40) break;
  }
  return { prefix, rest };
}

// Parse a source markdown file into translatable cells and a structure.
function parseDoc(src) {
  const lines = src.split('\n');
  const cells = []; // {prefix, body, suffix, kind, lineIndex}
  let inCode = false;
  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    if (NAV_RE.test(line)) continue;
    const trimmed = line.trim();
    if (/^(```|~~~)/.test(trimmed)) { inCode = !inCode; continue; }
    if (!hasFa(line)) continue;
    if (inCode) {
      const m = /^(\s*)(.*)$/.exec(line);
      cells.push({ li, kind: 'code', prefix: m[1], body: m[2] });
      continue;
    }
    if (/^\s*\|/.test(line) && (line.match(/\|/g) || []).length >= 2) {
      // table row: split into cells on unescaped |
      cells.push({ li, kind: 'table' });
      continue;
    }
    const { prefix, rest } = splitPrefix(line);
    if (!hasFa(rest)) continue;
    cells.push({ li, kind: 'line', prefix, body: rest });
  }
  return { lines, cells };
}

function parseTableCells(line) {
  // returns array of {pre, core, post} around each core between pipes
  const parts = line.split('|');
  return parts.map(p => {
    const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(p);
    return { pre: m[1], core: m[2], post: m[3] };
  });
}

function rebuildLine(line, li, kind, translatedMap) {
  // not used; rebuild handled directly in process
  return line;
}

function localizeLinks(text, lang, dir) {
  const ext = lang === 'en' ? '' : (lang === 'ru' ? '_ru' : '_fa');
  // Only rewrite markdown link targets and plain path mentions.
  const rules = [
    [/transistor-clock\/README(?:\.(?:fa|ru))?\.md/g, 'transistor-clock/' + fileFor('README', lang)],
    [/transistor-clock\/docs\/design_fa\.md/g, 'transistor-clock/docs/' + fileFor('design', lang)],
    [/transistor-clock\/docs\/ring_vs_cmos_fa\.md/g, 'transistor-clock/docs/' + fileFor('ring_vs_cmos', lang)],
  ];
  let out = text;
  for (const [re, rep] of rules) out = out.replace(re, rep);
  if (lang === 'en' || lang === 'ru') {
    out = out.replace(/shopping_checklist_fa\.pdf/g, `shopping_checklist_${lang}.pdf`);
    out = out.replace(/build_guide_fa\.pdf/g, `build_guide_${lang}.pdf`);
    out = out.replace(/visuals\/physical_wiring\.pdf/g, `visuals/physical_wiring_${lang}.pdf`);
  }
  // bare relative names (same directory)
  if (dir === 'docs' || dir === 'transistor-clock/docs') {
    out = out.replace(/(^|[^/\w])design_fa\.md/g, `$1${fileFor('design', lang)}`);
    out = out.replace(/(^|[^/\w])ring_vs_cmos_fa\.md/g, `$1${fileFor('ring_vs_cmos', lang)}`);
  }
  // transistor-clock/README.md links pointing to local docs
  if (dir === 'transistor-clock') {
    out = out.replace(/(^|[^/\w])docs\/design_fa\.md/g, `$1docs/${fileFor('design', lang)}`);
  }
  return out;
}

// ---------------------------------------------------------------------------
// Post-translation domain glossary cleanup (machine translation systematically
// confuses Persian electrical terms; normalise them to the project's glossary).
// ---------------------------------------------------------------------------
function fixTokens(text) {
  return text
    .replace(/\*\*([^*\n⟧]{1,40}?)⟧\d*⟧/g, '**$1**')
    .replace(/⟧\d*⟧/g, '**')
    .replace(/⟧\*\*/g, '**');
}

function cleanupDoc(text, lang, ctx) {
  text = fixTokens(text);
  if (lang === 'en' || lang === 'ru') {
    // Normalise Persian/Arabic-Indic digits and Arabic punctuation to ASCII.
    text = text
      .replace(/[۰-۹]/g, d => String(d.charCodeAt(0) - 0x06F0))
      .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 0x0660))
      .replace(/؛/g, ';')
      .replace(/،/g, ',')
      .replace(/؟/g, '?');
    // Translate common technical terms that survive inside protected inline code.
    const leftover = {
      'امیتر': ['emitter', 'эмиттер'],
      'بیس': ['base', 'база'],
      'کلکتور': ['collector', 'коллектор'],
      'بازنده': ['anode', 'анод'],
      'کاتد': ['cathode', 'катод'],
      'گره': ['node', 'узел'],
      'دیود': ['diode', 'диод'],
      'مقاومت': ['resistor', 'резистор'],
      'خازن': ['capacitor', 'конденсатор'],
      'ترانزیستور': ['transistor', 'транзистор'],
    };
    const idx = lang === 'en' ? 0 : 1;
    for (const [fa, pair] of Object.entries(leftover)) {
      text = text.split(fa).join(pair[idx]);
    }
  }
  if (lang === 'en') {
    const tr = ctx.transistor;
    text = text
      .replace(/\bCoulomb\b/gi, m => m[0] === 'C' ? 'Colon' : 'colon')
      .replace(/\bCullen\b/gi, m => m[0] === 'C' ? 'Colon' : 'colon')
      .replace(/\bSchmidt\b/gi, 'Schmitt')
      .replace(/\bDibans\b/gi, 'debouncing')
      .replace(/\bdeboned\b/gi, 'debounced')
      .replace(/\bdebond\w*\b/gi, 'debouncing')
      .replace(/\bDehagan\b/gi, 'tens')
      .replace(/\bKerry\b/gi, 'carry')
      .replace(/\bTank structure\b/g, 'Repository structure')
      .replace(/\bpieces\b/gi, 'components')
      .replace(/\bpiece\b/gi, 'component')
      .replace(/\bfeeding\b/gi, 'power-supply')
      .replace(/\bresistance\b/gi, 'resistor')
      .replace(/\bflow\b/gi, 'current')
      .replace(/\bbass\b/gi, 'base')
      .replace(/\bA kind of current\b/g, 'Supply current')
      .replace(/\bThe current is the worst\b/g, 'Worst-case current')
      .replace(/\bPhysical Construction Map\b/g, 'Physical Wiring Layout')
      .replace(/\bphysical map\b/gi, 'physical wiring layout')
      .replace(/\bmap generator\b/gi, 'layout generator')
      .replace(/\bmaps\b/gi, 'schematics')
      .replace(/\bmap\b/gi, 'schematic')
      .replace(/\bCulture of notes\b/gi, 'Net naming')
      .replace(/\bCulture (\d+) notes\b/gi, '$1 nets')
      .replace(/\bnotes description\b/gi, 'net descriptions')
      .replace(/\bNotes Description\b/g, 'Net descriptions')
      .replace(/\bDescription of notes\b/gi, 'Net descriptions')
      .replace(/\bWiring notes\b/gi, 'Wiring nets')
      .replace(/\bnotes\b/gi, 'nets')
      .replace(/\bno floating note\b/gi, 'no floating net')
      .replace(/\bfloating note\b/gi, 'floating net')
      .replace(/\bnote list\b/gi, 'net list')
      .replace(/\bfrom base → to base\b/g, 'from pin → to pin')
      .replace(/\bbase tables\b/gi, 'pin tables')
      .replace(/\bIC bases\b/g, 'IC pins')
      .replace(/\bexact base number\b/gi, 'exact pin number')
      .replace(/\bU4\.15 base\b/g, 'U4.15 pin')
      .replace(/\bnear base 1 U16\b/g, 'near pin 1 of U16')
      .replace(/\b3rd base of U16\b/g, '3rd pin of U16')
      .replace(/\bunconnected bases\b/gi, 'unconnected pins')
      .replace(/\bnetlist names\/bases\b/gi, 'netlist names/pins')
      .replace(/\bSolder bases\b/g, 'Solder pins')
      .replace(/\bsolder bases\b/g, 'solder pins')
      .replace(/\bplus\*\*/, '**');
    if (!tr) {
      text = text
        .replace(/\bbases\b/gi, 'pins')
        .replace(/\bBase\b/g, 'Pin');
    }
  } else if (lang === 'ru') {
    text = text
      .replace(/кулоновским миганием/gi, 'миганием двоеточия')
      .replace(/кулоновских светодиод\w*/gi, 'светодиодов двоеточия')
      .replace(/кулоновское сопротивление светодиода/gi, 'резистор светодиода двоеточия')
      .replace(/кулоновый светодиод/gi, 'светодиод двоеточия')
      .replace(/кулоновск\w*/gi, 'двоеточия')
      .replace(/Кулона\b/g, 'двоеточия')
      .replace(/Кулон:/g, 'Двоеточие:')
      .replace(/\bКулон\b/g, 'Двоеточие')
      .replace(/\bкулон\b/g, 'двоеточие')
      .replace(/Каллен:/g, 'Двоеточие:')
      .replace(/Каллен\b/g, 'Двоеточие')
      .replace(/Каллен/g, 'двоеточие')
      .replace(/Шмидта/g, 'Шмитта')
      .replace(/Шмидт/g, 'Шмитт')
      .replace(/Schmidt/g, 'Schmitt')
      .replace(/Cullen/g, 'двоеточия')
      .replace(/Дибан\w*/g, 'антидребезг')
      .replace(/дибан\w*/g, 'антидребезг')
      .replace(/Керри/g, 'перенос')
      .replace(/керри/g, 'перенос')
      .replace(/Жители деревни/g, 'Десятки')
      .replace(/деревни/g, 'десятков')
      .replace(/\bвласть\b/g, 'мощность')
      .replace(/\bВласть\b/g, 'Мощность')
      .replace(/приколоть/g, 'вывод')
      .replace(/прикол\w*/g, 'вывод')
      .replace(/КМОП/g, 'CMOS')
      .replace(/частей\b/g, 'деталей')
      .replace(/части\b/g, 'детали')
      .replace(/Части\b/g, 'Детали')
      .replace(/сумма детали\b/gi, 'сумма деталей')
      .replace(/Ячейка TFF/g, 'ячейка TFF')
      .replace(/Карта\b/g, 'Схема')
      .replace(/карты\b/g, 'схемы')
      .replace(/карте\b/g, 'схеме')
      .replace(/карту\b/g, 'схему')
      .replace(/картой\b/g, 'схемой')
      .replace(/карта\b/g, 'схема')
      .replace(/шлепанцы/gi, 'триггеры')
      .replace(/шлепанец/gi, 'триггер')
      .replace(/шлепанцев/gi, 'триггеров')
      .replace(/без костей/g, 'без антидребезга')
      .replace(/\bворота\b/gi, 'вентили')
      .replace(/\bворот\b/gi, 'вентилей')
      .replace(/\bворотами\b/gi, 'вентилями')
      .replace(/\bворотам\b/gi, 'вентилям')
      .replace(/\bраздор\b/gi, 'конфликт')
      .replace(/Своего рода поток/gi, 'Потребляемый ток')
      .replace(/Поток самый худший/gi, 'Ток в худшем случае')
      .replace(/общий поток/gi, 'общий ток')
      .replace(/\bпоток\b/gi, 'ток')
      .replace(/\bПоток\b/g, 'Ток')
      .replace(/базовый квартал/gi, 'база')
      .replace(/бас Q\(2\)/g, 'база Q(2)')
      .replace(/Бас Q\(2\)/g, 'База Q(2)')
      .replace(/\bбасов\b/g, 'баз')
      .replace(/\bбаса\b/g, 'базы')
      .replace(/\bбас\b/g, 'база')
      .replace(/\bБас\b/g, 'База')
      .replace(/сопротивление базы/g, 'резистор базы')
      .replace(/Базовое напряжение/g, 'Напряжение базы')
      .replace(/базовый ток/g, 'ток базы')
      .replace(/базовый бит/g, 'вывод бита')
      .replace(/Базовый резистор Q1/g, 'Резистор базы Q1')
      .replace(/базовый резистор Q1/g, 'резистор базы Q1')
      .replace(/базовым резистором/gi, 'резистором базы');
    // Unicode-aware pass (\b above is ASCII-only and misses Cyrillic words).
    const rw = (str, from, to) => str.replace(new RegExp('(?<![А-Яа-яЁё])' + from + '(?![А-Яа-яЁё])', 'g'), to);
    text = text
      .replace(/Кулона/g, 'двоеточия')
      .replace(/Кулон/g, 'Двоеточие')
      .replace(/кулон/g, 'двоеточие')
      .replace(/Керри/g, 'перенос')
      .replace(/керри/g, 'перенос')
      .replace(/Жители деревни/g, 'Десятки')
      .replace(/деревни/g, 'десятков')
      .replace(/Карты/g, 'Схемы')
      .replace(/Карта/g, 'Схема')
      .replace(/карты/g, 'схемы')
      .replace(/карте/g, 'схеме')
      .replace(/карту/g, 'схему')
      .replace(/картой/g, 'схемой')
      .replace(/карта/g, 'схема')
      .replace(/шлепанцы/gi, 'триггеры')
      .replace(/шлепанец/gi, 'триггер')
      .replace(/шлепанцев/gi, 'триггеров')
      .replace(/воротами/gi, 'вентилями')
      .replace(/воротам/gi, 'вентилям')
      .replace(/ворота/gi, 'вентили')
      .replace(/ворот/gi, 'вентилей')
      .replace(/раздор/gi, 'конфликт')
      .replace(/Своего рода поток/gi, 'Потребляемый ток')
      .replace(/Поток самый худший/gi, 'Ток в худшем случае')
      .replace(/общий поток/gi, 'общий ток')
      .replace(/текущий бюджет/gi, 'бюджет тока')
      .replace(/Поток/g, 'Ток')
      .replace(/поток/g, 'ток')
      .replace(/басов/g, 'баз')
      .replace(/баса/g, 'базы')
      .replace(/Бас Q/g, 'База Q')
      .replace(/бас Q/g, 'база Q')
      .replace(/сопротивление базы/g, 'резистор базы')
      .replace(/сумма детали/gi, 'сумма деталей')
      .replace(/Целые детали/g, 'Всего деталей')
      .replace(/двоеточияа/g, 'двоеточия')
      .replace(/Основания для пайки/g, 'Выводы для пайки')
      .replace(/базовым номером/g, 'номером вывода')
      .replace(/базовый номер/g, 'номер вывода')
      .replace(/базовое число/g, 'число выводов')
      .replace(/базовый Q2/g, 'база Q2')
      .replace(/базовый Q1/g, 'база Q1')
      .replace(/помогает базе Q1 преодолеть 10 тысяч/g, 'управляет базой Q1 через 10 кОм')
      .replace(/напряжением 1 кОм от VCC/g, 'через резистор 1 кОм от VCC');
    text = rw(text, 'власть', 'мощность');
    text = rw(text, 'Власть', 'Мощность');
    text = rw(text, 'частей', 'деталей');
    text = rw(text, 'части', 'детали');
    text = rw(text, 'Части', 'Детали');
    if (!ctx.transistor) {
      text = text
        .replace(/Все активные части и базы/g, 'Все активные компоненты и выводы')
        .replace(/несвязанные основания/gi, 'несвязанные выводы')
        .replace(/Базы NC/g, 'Выводы NC')
        .replace(/Базы микросхем/g, 'Выводы микросхем')
        .replace(/базовое число/g, 'число выводов')
        .replace(/базовые таблицы/g, 'таблицы выводов')
        .replace(/на базе U4\.15/g, 'на выводе U4.15')
        .replace(/возле базы 1 U16/g, 'возле вывода 1 U16')
        .replace(/3-й базой U16/g, '3-м выводом U16')
        .replace(/от основания → до основания/g, 'от вывода → до вывода')
        .replace(/6,4x баз/g, '6,4× выводов')
        .replace(/именами\/базами/g, 'именами/выводами')
        .replace(/Все активные детали и базы/g, 'Все активные компоненты и выводы')
        .replace(/полная карта/g, 'полная схема')
        .replace(/Физическая карта/g, 'Физическая схема')
        .replace(/физическая карта/g, 'физическая схема')
        .replace(/физических карт/g, 'физических схем');
      text = rw(text, 'базовый номер', 'номер вывода');
      text = rw(text, 'базовым номером', 'номером вывода');
      text = rw(text, 'базы', 'выводы');
      text = rw(text, 'Базы', 'Выводы');
      text = rw(text, 'баз', 'выводов');
      text = rw(text, 'основания', 'выводы');
      text = rw(text, 'оснований', 'выводов');
      text = rw(text, 'основание', 'вывод');
      text = rw(text, 'ворота', 'вентили');
      text = rw(text, 'ворот', 'вентилей');
      text = rw(text, 'приколоть', 'вывод');
    }
  }
  return text;
}

const NAV = {
  en: '> 🌐 **Language:** [English]({en}) · [Русский]({ru}) · [فارسی]({fa})',
  ru: '> 🌐 **Язык:** [English]({en}) · [Русский]({ru}) · [فارسی]({fa})',
  fa: '> 🌐 **زبان:** [English]({en}) · [Русский]({ru}) · [فارسی]({fa})',
};

function navLine(set, lang) {
  return NAV[lang].replace('{en}', fileFor(set.base, 'en')).replace('{ru}', fileFor(set.base, 'ru')).replace('{fa}', fileFor(set.base, 'fa'));
}

async function processSet(set) {
  const dirAbs = path.join(ROOT, set.dir);
  const srcPath = path.join(dirAbs, fileFor(set.base, 'fa'));
  if (!fs.existsSync(srcPath)) { console.error('missing source', srcPath); return; }
  let src = fs.readFileSync(srcPath, 'utf8').replace(/\r\n/g, '\n');
  // Normalise wrapper for FA source and add/replace nav line.
  let lines = src.split('\n');
  let wrapperIdx = lines.findIndex(l => /^<div dir=/.test(l.trim()));
  // remove an existing nav line if present
  lines = lines.filter(l => !/^>\s*🌐\s*\*\*(Language|Язык|زبان):\*\*/.test(l));
  wrapperIdx = lines.findIndex(l => /^<div dir=/.test(l.trim()));
  const faNav = navLine(set, 'fa');
  if (wrapperIdx >= 0) {
    lines[wrapperIdx] = '<div dir="rtl">';
    // collapse adjacent blanks then insert
    lines.splice(wrapperIdx + 1, 0, '', faNav);
    // remove duplicate blank right after
    if (lines[wrapperIdx + 3] === '') lines.splice(wrapperIdx + 3, 1);
  } else {
    lines.unshift(faNav, '');
  }
  let faOut = localizeLinks(lines.join('\n'), 'fa', set.dir);
  // ensure single trailing newline
  if (!faOut.endsWith('\n')) faOut += '\n';
  if (faOut !== src.replace(/\r\n/g, '\n') + (src.endsWith('\n') ? '' : '\n')) {
    fs.writeFileSync(srcPath, faOut, 'utf8');
  }

  // Parse FA source WITHOUT the nav line for translation (nav is re-inserted per target language later).
  const faForParse = faOut.split('\n')
    .filter(l => !/^>\s*🌐\s*\*\*(Language|Язык|زبان):\*\*/.test(l))
    .join('\n');
  const parse = parseDoc(faForParse);
  const units = [];
  const cellUnits = new Map(); // cell index (li:part) -> masked info
  for (const c of parse.cells) {
    if (c.kind === 'table') {
      c.parts = parseTableCells(parse.lines[c.li]).map((p, pi) => {
        if (!hasFa(p.core)) return { ...p, masked: null };
        const m = maskLine(p.core, units);
        return { ...p, masked: m.masked, tokens: m.tokens };
      });
    } else {
      const m = maskLine(c.body, units);
      c.masked = m.masked;
      c.tokens = m.tokens;
    }
  }
  for (const tl of TARGETS) {
    await translateAll(units, tl);
    const outLines = parse.lines.slice();
    // wrapper dir
    for (let i = 0; i < outLines.length; i++) {
      const t = outLines[i].trim();
      if (t === '<div dir="rtl">') { outLines[i] = outLines[i].replace('rtl', 'ltr'); }
      else if (t === '<div dir="ltr">') { outLines[i] = outLines[i]; }
    }
    for (const c of parse.cells) {
      const tr = masked => {
        const val = cache[tl + '\u0000' + masked];
        return val === undefined ? masked : val;
      };
      if (c.kind === 'table') {
        const parts = c.parts.map(p => {
          if (p.masked === null) return p.pre + p.core + p.post;
          return p.pre + unmask(tr(p.masked), p.masked, p.tokens) + p.post;
        });
        outLines[c.li] = parts.join('|');
      } else if (c.kind === 'code') {
        outLines[c.li] = c.prefix + unmask(tr(c.masked), c.masked, c.tokens);
      } else {
        outLines[c.li] = c.prefix + unmask(tr(c.masked), c.masked, c.tokens);
      }
    }
    // Remove any stale nav lines from the translated body; the target-language
    // nav is re-inserted AFTER localization so its FA link is never rewritten.
    const clean = [];
    for (let i = 0; i < outLines.length; i++) {
      if (/^>\s*🌐\s*\*\*(Language|Язык|زبان):\*\*/.test(outLines[i])) {
        if (outLines[i - 1] === '' && outLines[i + 1] === '') { i++; }
        continue;
      }
      clean.push(outLines[i]);
    }
    let text = localizeLinks(clean.join('\n'), tl, set.dir);
    text = cleanupDoc(text, tl, { transistor: /^transistor-clock/.test(set.dir) });
    // Insert the target-language nav line (after localization/cleanup).
    const nav = navLine(set, tl);
    let navLines = text.split('\n');
    const wi = navLines.findIndex(l => /^<div dir=/.test(l.trim()));
    if (wi >= 0) {
      navLines[wi] = navLines[wi].replace(/dir="(rtl|ltr)"/, 'dir="ltr"');
      navLines.splice(wi + 1, 0, '', nav);
    } else {
      navLines.unshift(nav, '');
    }
    text = navLines.join('\n');
    // strip any accidental double blank lines created at top around wrapper
    text = text.replace(/^(<div dir="ltr">)\n\n\n+/, '$1\n\n');
    if (!text.endsWith('\n')) text += '\n';
    const outPath = path.join(dirAbs, fileFor(set.base, tl));
    fs.writeFileSync(outPath, text, 'utf8');
    console.error(`wrote ${path.relative(ROOT, outPath)}`);
  }
}

(async () => {
  for (const set of SETS) await processSet(set);
})().catch(e => { console.error(e); process.exit(1); });
