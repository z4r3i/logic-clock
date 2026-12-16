#!/usr/bin/env node
// Fill missing translations in a registry JSON (key -> {target: text}).
// Usage: node tools/translate_i18n.js <registry.json> <sourceLang> <target1[,target2...]>
// Uses the public Google translate dict-chrome-ex endpoint (GET, batched) with
// googleapis single fallback, adaptive backoff, and saves after every batch.
'use strict';
const fs = require('fs');
const [, , file, src, targetsArg] = process.argv;
if (!file || !src || !targetsArg) {
  console.error('usage: node tools/translate_i18n.js <registry.json> <src> <targets>');
  process.exit(2);
}
const targets = targetsArg.split(',').filter(Boolean);
const reg = JSON.parse(fs.readFileSync(file, 'utf8'));
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0 Safari/537.36';
const sleep = ms => new Promise(r => setTimeout(r, ms));

function save() {
  fs.writeFileSync(file, JSON.stringify(reg, null, 1) + '\n', 'utf8');
}

async function getJson(url, timeoutMs = 25000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const r = await fetch(url, { headers: { 'User-Agent': UA }, signal: ctrl.signal });
    const text = await r.text();
    if (r.status !== 200 || /captcha-form|<html/i.test(text.slice(0, 200))) {
      const err = new Error('HTTP ' + r.status);
      err.status = r.status;
      throw err;
    }
    return JSON.parse(text);
  } finally { clearTimeout(t); }
}

function extractSingle(data) {
  if (typeof data === 'string') return data;
  if (Array.isArray(data)) {
    // translate_a/single returns [[["translated","src",...], ...], ...]
    if (Array.isArray(data[0])) return data[0].map(x => Array.isArray(x) ? x[0] : x).join('');
    return data.map(x => Array.isArray(x) ? x[0] : x).join('');
  }
  return null;
}

async function translateOne(text, tl) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=${src}&tl=${tl}&dt=t&q=${encodeURIComponent(text)}`;
  for (let attempt = 0; attempt < 8; attempt++) {
    try {
      const data = await getJson(url);
      const out = extractSingle(data);
      if (out) return out;
    } catch (e) { /* backoff */ }
    await sleep(1500 * Math.pow(1.6, attempt));
  }
  throw new Error('single translate failed: ' + text.slice(0, 50));
}

async function translateBatch(texts, tl) {
  // clients5 dict-chrome-ex accepts repeated q params and returns array of strings
  const qs = texts.map(t => 'q=' + encodeURIComponent(t)).join('&');
  const url = `https://clients5.google.com/translate_a/t?client=dict-chrome-ex&sl=${src}&tl=${tl}&${qs}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    try {
      const data = await getJson(url);
      let out;
      if (Array.isArray(data)) {
        out = data.map(x => Array.isArray(x) ? x[0] : x);
        if (out.length === texts.length && out.every(x => typeof x === 'string')) return out;
      }
    } catch (e) { /* fall through */ }
    await sleep(1200 * (attempt + 1));
  }
  // fallback: singles sequentially
  const out = [];
  for (const t of texts) out.push(await translateOne(t, tl));
  return out;
}

(async () => {
  for (const tl of targets) {
    const missing = Object.keys(reg).filter(k => !reg[k][tl]);
    console.log(`[${src}->${tl}] ${missing.length} missing of ${Object.keys(reg).length}`);
    let i = 0;
    while (i < missing.length) {
      // batch by count and encoded URL length
      const batch = [];
      let len = 0;
      while (i < missing.length && batch.length < 8) {
        const q = missing[i], enc = encodeURIComponent(q).length + 3;
        if (batch.length && len + enc > 5200) break;
        batch.push(q); len += enc; i++;
      }
      let attempts = 0, done = false;
      while (!done && attempts < 6) {
        attempts++;
        try {
          const tr = await translateBatch(batch, tl);
          batch.forEach((k, j) => { reg[k][tl] = tr[j]; });
          save();
          done = true;
        } catch (e) {
          console.error(`\n[${tl}] batch failed (${attempts}): ${e.message}; waiting`);
          await sleep(8000 * attempts);
        }
      }
      if (!done) {
        console.error('giving up on batch:', batch.map(b => b.slice(0, 30)));
        // leave empty; continue later keys
      }
      process.stderr.write(`\r[${src}->${tl}] ${i}/${missing.length}`);
      await sleep(700);
    }
    save();
    console.error(`\n[${src}->${tl}] done`);
  }
})().catch(e => { console.error(e); process.exit(1); });
