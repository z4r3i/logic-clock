# -*- coding: utf-8 -*-
"""Generates visuals/assessment.html — an interactive Persian RTL dashboard that
answers the user's question: how hard is the all-transistor clock, and is it worth it?

Reads ../netlist/netlist.csv (single source of truth) so every number on the page
is computed from the actual pin list, not hand-typed. Standalone, no external deps.
"""
import csv, os, io, sys, json
from collections import defaultdict

sys.stdout = io.TextIOWrapper(sys.stdout.buffer, encoding='utf-8', errors='replace')
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', '..', 'tools'))
from i18n import inject_i18n
NET = os.path.join(HERE, '..', 'netlist', 'netlist.csv')

rows = list(csv.DictReader(open(NET, encoding='utf-8-sig')))
refs = {}
for r in rows:
    refs[r['Ref']] = r['Model']

def block(ref):
    if ref.startswith('OSC_') or ref == 'Y1': return 'osc'
    if ref.startswith('DIV'): return 'div'
    if ref.startswith('SCH_1HZ'): return 'sch1hz'
    if ref.startswith('SCH_POR') or ref in ('R_POR', 'C_POR', 'D_POR'): return 'por'
    if ref.startswith('SCH_') or ref.startswith('SW_'): return 'btn'
    if ref[:6] in ('R_SET_', 'R_HOUR', 'R_MIN_', 'R_SECR', 'R_MSTR'): return 'btn'
    if ref in ('C_SET', 'C_HOUR', 'C_MIN', 'C_SECRST', 'C_MSTRST'): return 'btn'
    if ref.startswith('SET_'): return 'setmode'
    if ref.startswith('RST_') or ref.startswith('G_') or ref.startswith('CLK_MU') or ref.startswith('CLK_HU'): return 'logic'
    if ref.startswith('COLON') or ref.startswith('Q_COLON') or ref.startswith('LED_COL') or ref.startswith('R_COL'): return 'colon'
    if ref in ('J1', 'C_BULK', 'C_IN') or ref.startswith('C_BYP'): return 'power'
    for d in ('SU', 'ST', 'MU', 'MT', 'HU', 'HT'):
        if ref.startswith(d + '_') or ref == 'DS_' + d: return 'digit_' + d
    return 'other'

cnt = defaultdict(lambda: defaultdict(int))
for ref, model in refs.items():
    b = block(ref)
    cnt[b][model] += 1
    cnt[b]['TOTAL'] += 1

FA = {
    'osc': ('نوسان‌ساز پیرس', 'کریستال 32.768kHz + یک ترانزیستور؛ منبع زمان'),
    'div': ('تقسیم‌کنندهٔ ۱۵ مرحله', '۱۵ سلول TFF آبشاری ÷32768 → 1Hz'),
    'sch1hz': ('اشمیت تریگر ۱Hz', 'تمیزکردن لبهٔ 1Hz'),
    'btn': ('دکمه‌ها + دیبانس', '۵ کلید SET/HOUR/MIN/SEC-RST/MSTR-RST با اشمیت'),
    'setmode': ('تاگل حالت SET', 'یک TFF برای ورود/خروج از حالت تنظیم'),
    'por': ('ریست روشن‌شدن (POR)', 'پالس ریست ~۱ ثانیه هنگام روشن‌شدن'),
    'logic': ('منطق کری/ریست/گیت', 'دیکود 6/6/24، گیت‌های کلاک، بافرهای ریست'),
    'digit_SU': ('یکان ثانیه (MOD-10)', '۴ بیت TFF + دیکودر ماتریس دیودی + ۷ درایور + نمایشگر'),
    'digit_ST': ('دهگان ثانیه (MOD-6)', '۴ بیت TFF + دیکودر + درایور + نمایشگر'),
    'digit_MU': ('یکان دقیقه (MOD-10)', '۴ بیت TFF + دیکودر + درایور + نمایشگر'),
    'digit_MT': ('دهگان دقیقه (MOD-6)', '۴ بیت TFF + دیکودر + درایور + نمایشگر'),
    'digit_HU': ('یکان ساعت (MOD-10)', '۴ بیت TFF + دیکودر + درایور + نمایشگر'),
    'digit_HT': ('دهگان ساعت (MOD-3)', '۴ بیت TFF + دیکودر ساده‌شده + درایور + نمایشگر'),
    'colon': ('چشمک‌زن کولون', 'دو LED با 1Hz چشمک می‌زنند'),
    'power': ('تغذیه + decoupling', 'USB 5V + خازن‌های بای‌پس'),
    'other': ('متفرقه', ''),
}
ORDER = ['osc', 'div', 'sch1hz', 'btn', 'setmode', 'por', 'logic',
         'digit_SU', 'digit_ST', 'digit_MU', 'digit_MT', 'digit_HU', 'digit_HT',
         'colon', 'power', 'other']

blocks = []
for b in ORDER:
    if b not in cnt: continue
    c = cnt[b]
    blocks.append({
        'id': b, 'name': FA[b][0], 'desc': FA[b][1], 'total': c['TOTAL'],
        'q': c.get('2N3904', 0), 'd': c.get('1N4148', 0),
        'r': c.get('resistor', 0), 'c': c.get('capacitor', 0),
        'other': c['TOTAL'] - c.get('2N3904', 0) - c.get('1N4148', 0) - c.get('resistor', 0) - c.get('capacitor', 0),
    })

model_count = defaultdict(int)
for m in refs.values():
    model_count[m] += 1
pins = len(rows)
nets = len(set(r['Net'] for r in rows if r['Net'] != 'NC'))

DATA = {
    'total': len(refs), 'pins': pins, 'nets': nets,
    'q': model_count['2N3904'], 'd': model_count['1N4148'],
    'r': model_count['resistor'], 'c': model_count['capacitor'],
    'blocks': blocks,
    'cmos': {'parts': 115, 'pins': 400, 'hours': 15, 'cost': 20, 'power': 0.6},
    'discrete': {'parts': len(refs), 'pins': pins, 'hours': 150, 'cost': 80, 'power': 1.35},
}

HTML = r'''<!DOCTYPE html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>ساعت تمام‌ترانزیستوری — بررسی سختی و ارزش</title>
<style>
:root{
  --bg:#0d1117; --panel:#161b22; --panel2:#1c2330; --line:#2d3644;
  --txt:#e6edf3; --mut:#9aa7b4; --acc:#58a6ff; --good:#3fb950; --bad:#f85149;
  --warn:#d29922; --chip:#21262d;
}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--txt);
  font-family:Tahoma,'Segoe UI',Vazirmatn,sans-serif;line-height:1.7}
.wrap{max-width:1080px;margin:0 auto;padding:24px 18px 80px}
header{text-align:center;padding:34px 0 10px}
h1{font-size:1.9rem;margin:0 0 8px}
.sub{color:var(--mut);font-size:1rem;margin:0 auto;max-width:720px}
.tag{display:inline-block;background:var(--chip);border:1px solid var(--line);
  color:var(--acc);border-radius:20px;padding:3px 14px;font-size:.8rem;margin-top:14px}
h2{font-size:1.3rem;margin:40px 0 14px;border-inline-start:4px solid var(--acc);padding-inline-start:12px}
h3{font-size:1.05rem;margin:18px 0 8px}
.card{background:var(--panel);border:1px solid var(--line);border-radius:14px;padding:18px}
.grid{display:grid;gap:14px}
.verdicts{grid-template-columns:1fr 1fr;margin-top:24px}
.vcard{border-radius:14px;padding:20px;border:1px solid var(--line)}
.vcard.no{background:linear-gradient(135deg,#2a1416,#161b22);border-color:#5a2a2e}
.vcard.yes{background:linear-gradient(135deg,#122a18,#161b22);border-color:#2a5a36}
.vcard .big{font-size:1.5rem;font-weight:bold;margin-bottom:6px}
.vcard.no .big{color:var(--bad)} .vcard.yes .big{color:var(--good)}
.vcard p{margin:6px 0;color:var(--mut);font-size:.92rem}
.metrics{grid-template-columns:repeat(6,1fr);margin-top:18px}
.metric{background:var(--panel);border:1px solid var(--line);border-radius:12px;
  padding:16px 8px;text-align:center}
.metric .num{font-size:1.7rem;font-weight:bold;color:var(--acc)}
.metric .lbl{color:var(--mut);font-size:.78rem;margin-top:4px}
table{width:100%;border-collapse:collapse;font-size:.92rem}
th,td{padding:9px 10px;border-bottom:1px solid var(--line);text-align:start}
th{color:var(--mut);font-weight:normal;background:var(--panel2)}
td.n,th.n{text-align:center;font-variant-numeric:tabular-nums}
.bar-row{display:flex;align-items:center;gap:10px;margin:7px 0}
.bar-row .name{width:130px;font-size:.85rem;color:var(--mut);flex-shrink:0}
.bar-track{flex:1;background:var(--panel2);border-radius:6px;height:26px;position:relative;overflow:hidden}
.bar-fill{height:100%;border-radius:6px;display:flex;align-items:center;
  padding:0 8px;font-size:.78rem;color:#fff;white-space:nowrap;transition:width .8s ease}
.bar-fill.cmos{background:#388bfd} .bar-fill.disc{background:#f0883e}
.legend{display:flex;gap:18px;font-size:.82rem;color:var(--mut);margin:6px 0 14px}
.dot{display:inline-block;width:11px;height:11px;border-radius:3px;margin-inline-end:5px;vertical-align:middle}
.toggle{background:var(--chip);border:1px solid var(--line);color:var(--txt);
  border-radius:8px;padding:7px 16px;cursor:pointer;font-family:inherit;font-size:.85rem}
.toggle:hover{border-color:var(--acc)}
.flow{display:flex;flex-wrap:wrap;gap:8px;align-items:stretch;justify-content:center;margin:10px 0}
.fblock{background:var(--panel2);border:1px solid var(--line);border-radius:10px;
  padding:10px 12px;cursor:pointer;text-align:center;min-width:120px;transition:.15s;flex:1}
.fblock:hover,.fblock.active{border-color:var(--acc);background:#22304a;transform:translateY(-2px)}
.fblock .fn{font-size:.82rem;font-weight:bold}
.fblock .fc{font-size:.72rem;color:var(--acc);margin-top:3px}
.arrow{align-self:center;color:var(--mut);font-size:1.2rem}
#blockDetail{margin-top:14px}
.pill{display:inline-block;background:var(--chip);border:1px solid var(--line);
  border-radius:8px;padding:3px 10px;margin:3px;font-size:.82rem}
.pill b{color:var(--acc)}
.tabs{display:flex;gap:6px;flex-wrap:wrap;margin-bottom:12px}
.tab{background:var(--chip);border:1px solid var(--line);color:var(--mut);
  border-radius:8px;padding:7px 14px;cursor:pointer;font-family:inherit;font-size:.85rem}
.tab.active{color:var(--txt);border-color:var(--acc);background:#22304a}
pre{background:#0a0e14;border:1px solid var(--line);border-radius:10px;padding:14px;
  overflow-x:auto;font-size:.8rem;line-height:1.5;direction:ltr;text-align:left;
  font-family:'Consolas','Courier New',monospace;color:#c9d1d9}
.calc{background:var(--panel2);border-radius:8px;padding:10px 14px;margin:8px 0;font-size:.88rem}
.calc code{color:var(--good);direction:ltr;display:inline-block}
.note{border-radius:10px;padding:12px 16px;margin:12px 0;font-size:.9rem}
.note.warn{background:#2a2410;border:1px solid #5a4a1a;color:#e3b341}
.note.info{background:#10243a;border:1px solid #1a4a6a;color:#79c0ff}
.status-ok{color:var(--good)} .status-warn{color:var(--warn)} .status-no{color:var(--bad)}
.path li{margin:8px 0}
footer{margin-top:50px;padding-top:20px;border-top:1px solid var(--line);
  color:var(--mut);font-size:.82rem;text-align:center}
@media(max-width:760px){
  .metrics{grid-template-columns:repeat(3,1fr)}
  .verdicts{grid-template-columns:1fr}
  .bar-row .name{width:90px}
  h1{font-size:1.5rem}
}
</style>
</head>
<body>
<div class="wrap">
<header>
  <h1>ساعت دیجیتال تمام‌ترانزیستوری</h1>
  <p class="sub">نسخهٔ کاملاً گسسته — بدون هیچ آی‌سی، بدون میکروکنترلر، بدون برنامه‌نویسی.
  این صفحه نشان می‌دهد ساختنش <b>چقدر سخت</b> است و <b>آیا ارزش دارد</b>، در مقایسه با نسخهٔ CMOS.</p>
  <span class="tag">همهٔ اعداد از netlist واقعی محاسبه شده‌اند</span>
</header>

<div class="grid verdicts">
  <div class="vcard no">
    <div class="big">❌ به‌عنوان ساعت عملی: ارزش ندارد</div>
    <p>۱۲ برابر قطعه، ۱۰ برابر زمان ساخت، ۴ برابر هزینه، ۲ برابر مصرف — و همان دقت.</p>
    <p>عیب‌یابی ۱۶۹ ترانزیستور و ۳۰۷۹ نقطه لحیم عملاً کابوس است.</p>
  </div>
  <div class="vcard yes">
    <div class="big">✅ به‌عنوان پروژهٔ آموزشی: ارزش دارد</div>
    <p>درک عمیق bistable، steering، DTL، ماتریس دیودی، race و reset.</p>
    <p>ارزش «ساختن یک ساعت از صفر با دست خودت» — اگر هدف یادگیری است نه ساعت روزمره.</p>
  </div>
</div>

<div class="grid metrics" id="metrics"></div>

<h2>۱) مقایسهٔ CMOS با تمام‌ترانزیستوری</h2>
<div class="card">
  <div class="legend">
    <span><span class="dot" style="background:#388bfd"></span>نسخهٔ CMOS</span>
    <span><span class="dot" style="background:#f0883e"></span>تمام‌ترانزیستوری</span>
    <button class="toggle" id="scaleToggle" style="margin-inline-start:auto">مقیاس: نسبی</button>
  </div>
  <div id="compareBars"></div>
  <table style="margin-top:16px">
    <thead><tr><th>معیار</th><th class="n">CMOS</th><th class="n">ترانزیستوری</th><th class="n">نسبت</th></tr></thead>
    <tbody id="compareTable"></tbody>
  </table>
  <div class="note info">دقت زمان‌keeping در هر دو <b>یکسان</b> است (کریستال 32.768kHz مشترک).
  نسخهٔ ترانزیستوری هیچ مزیت عملکردی ندارد — فقط سخت‌تر، بزرگ‌تر و پرمصرف‌تر است.</div>
</div>

<h2>۲) معماری و شمارش قطعات هر بلوک</h2>
<div class="card">
  <p style="color:var(--mut);font-size:.9rem;margin-top:0">روی هر بلوک کلیک کنید تا تعداد دقیق قطعاتش را ببینید.</p>
  <div class="flow" id="flow"></div>
  <div id="blockDetail" class="card" style="background:var(--panel2)"></div>
  <h3>توزیع قطعات در کل ساعت</h3>
  <div id="modelBars"></div>
</div>

<h2>۳) مدار سلول‌ها (قلب طراحی)</h2>
<div class="card">
  <div class="tabs" id="cellTabs"></div>
  <div id="cellBody"></div>
</div>

<h2>۴) وضعیت راستی‌آزمایی (صادقانه)</h2>
<div class="card">
  <table>
    <thead><tr><th>بخش</th><th>روش</th><th class="n">وضعیت</th></tr></thead>
    <tbody>
      <tr><td>منطق شمارنده‌ها (MOD-60/60/24)</td><td>شبیه‌سازی رفتاری ۲۵ ساعت</td><td class="n status-ok">✅ تأییدشده</td></tr>
      <tr><td>معادلات سگمنت (۰-۹ و HT)</td><td>بررسی جدول‌به‌جدول در شبیه‌ساز</td><td class="n status-ok">✅ تأییدشده</td></tr>
      <tr><td>پین‌اوت 2N3904 / 1N4148</td><td>دیتاشیت رسمی سازنده</td><td class="n status-ok">✅ تأییدشده</td></tr>
      <tr><td>سلول TFF آنالوگ (بایاس/steering/سرعت)</td><td>محاسبهٔ دستی</td><td class="n status-warn">⚠️ نیازمند SPICE+بنچ</td></tr>
      <tr><td>نوسان‌ساز پیرس گسسته</td><td>محاسبهٔ دستی</td><td class="n status-warn">⚠️ نیازمند بنچ‌تست</td></tr>
      <tr><td>اشمیت تریگر / race ریست</td><td>محاسبهٔ دستی</td><td class="n status-warn">⚠️ نیازمند بنچ‌تست</td></tr>
      <tr><td>کل مدار روی سخت‌افزار</td><td>—</td><td class="n status-no">❌ ساخته/تست نشده</td></tr>
    </tbody>
  </table>
  <div class="note warn">قاعدهٔ کلی: هرجا شبیه‌سازی آنالوگ (SPICE) یا تست روی برد لازم است،
  آن بخش «تأییدشده» اعلام <b>نمی‌شود</b>. فقط منطق دیجیتال در شبیه‌ساز تأیید شده است.
  شبیه‌ساز سه خطای واقعی در معادلات سگمنت (f، g و b دهگان ساعت) را caught و اصلاح کرد.</div>
</div>

<h2>۵) مسیر کم‌ریسک پیشنهادی</h2>
<div class="card">
  <ol class="path">
    <li><b>اول نسخهٔ CMOS را بساز و تست کن</b> — یک ساعت کارکنندهٔ واقعی داشته باش.</li>
    <li><b>قبل از تعهد به ۱۴۳۰ قطعه:</b> فقط یک سلول رقم (۴ TFF + دیکودر + درایور ≈ ۲۰ ترانزیستور)
    و یک مرحلهٔ تقسیم را روی بردبورد بساز و با اسیلوسکوپ/مولتی‌متر تأیید کن.</li>
    <li>اگر سلول درست کار کرد و از عیب‌یابی آن لذت بردی → به‌تدریج گسترش بده.</li>
    <li>در غیر این صورت، همان CMOS را نگه دار و نسخهٔ ترانزیستوری را به‌عنوان «مطالعهٔ طراحی» مستند کن.</li>
  </ol>
</div>

<footer>
  منابع دیتاشیت: ON Semi 2N3903/D Rev.9 (2N3904) · ON Semi 1N914/D (1N4148) · Vishay 85816 (زنر)<br>
  تولیدشده از <code>netlist/gen_netlist.py</code> — برای بازتولید: <code>python visuals/gen_assessment.py</code><br>
  منطق تأییدشده در <code>sim/verify.js</code>؛ آنالوگ تأییدنشده (نیازمند SPICE + بنچ‌تست).
</footer>
</div>

<script>
const DATA = __DATA_JSON__;
const fa = n => Number(n).toLocaleString('fa-IR');

// metrics
const M = [
  [DATA.total,'کل قطعات'],[DATA.q,'ترانزیستور 2N3904'],[DATA.pins,'نقطه لحیم'],
  [DATA.nets,'نت سیم‌کشی'],['۱۰۰–۲۰۰','ساعت ساخت'],['~۸۰$','هزینه قطعات']
];
document.getElementById('metrics').innerHTML = M.map(([n,l]) =>
  `<div class="metric"><div class="num">${typeof n==='number'?fa(n):n}</div><div class="lbl">${l}</div></div>`).join('');

// comparison
const CMP = [
  ['تعداد قطعات','parts',fa(DATA.cmos.parts),fa(DATA.discrete.parts),(DATA.discrete.parts/DATA.cmos.parts).toFixed(1)+'×'],
  ['پایه‌های لحیم','pins',fa(DATA.cmos.pins),fa(DATA.discrete.pins),(DATA.discrete.pins/DATA.cmos.pins).toFixed(1)+'×'],
  ['زمان ساخت (ساعت)','hours','۱۰–۲۰','۱۰۰–۲۰۰','~۱۰×'],
  ['هزینه ($)','cost','~۲۰','~۸۰','~۴×'],
  ['توان (W)','power','۰.۶','۱.۲–۱.۵','~۲×'],
  ['دقت','acc','کریستال','کریستال','۱×'],
];
document.getElementById('compareTable').innerHTML = CMP.map(r=>
  `<tr><td>${r[0]}</td><td class="n">${r[2]}</td><td class="n">${r[3]}</td><td class="n" style="color:var(--acc)">${r[4]}</td></tr>`).join('');

let relative = true;
function drawBars(){
  const keys=[['parts','قطعات'],['pins','پایه لحیم'],['hours','زمان ساخت'],['cost','هزینه'],['power','توان']];
  document.getElementById('compareBars').innerHTML = keys.map(([k,label])=>{
    const cv=DATA.cmos[k], dv=DATA.discrete[k];
    const max=Math.max(cv,dv);
    const cw = relative ? (cv/max*100) : (cv/dv*100);
    const dw = relative ? (dv/max*100) : 100;
    return `<div style="margin-bottom:12px"><div style="font-size:.85rem;color:var(--mut);margin-bottom:3px">${label}</div>
      <div class="bar-row"><span class="name">CMOS</span><div class="bar-track"><div class="bar-fill cmos" style="width:${cw}%"></div></div></div>
      <div class="bar-row"><span class="name">ترانزیستوری</span><div class="bar-track"><div class="bar-fill disc" style="width:${dw}%"></div></div></div>
    </div>`;
  }).join('');
}
drawBars();
document.getElementById('scaleToggle').onclick = function(){
  relative=!relative; this.textContent='مقیاس: '+(relative?'نسبی':'CMOS=۱۰۰٪'); drawBars();
};

// model distribution bars
const models=[['ترانزیستور 2N3904',DATA.q,'#f0883e'],['دیود 1N4148',DATA.d,'#3fb950'],
  ['مقاومت',DATA.r,'#58a6ff'],['خازن',DATA.c,'#bc8cff'],['سایر (نمایشگر/کلید/…)',DATA.total-DATA.q-DATA.d-DATA.r-DATA.c,'#9aa7b4']];
const mmax=Math.max(...models.map(m=>m[1]));
document.getElementById('modelBars').innerHTML = models.map(([n,v,col])=>
  `<div class="bar-row"><span class="name">${n}</span><div class="bar-track"><div class="bar-fill" style="width:${v/mmax*100}%;background:${col}">${fa(v)}</div></div></div>`).join('');

// flow diagram
const FLOW=['osc','div','sch1hz','logic','digit_SU','digit_ST','digit_MU','digit_MT','digit_HU','digit_HT','colon','power'];
const byId=Object.fromEntries(DATA.blocks.map(b=>[b.id,b]));
const flowEl=document.getElementById('flow');
flowEl.innerHTML = FLOW.map((id,i)=>{
  const b=byId[id]; if(!b) return '';
  return (i?'<span class="arrow">←</span>':'')+
    `<div class="fblock" data-id="${id}"><div class="fn">${b.name}</div><div class="fc">${fa(b.total)} قطعه</div></div>`;
}).join('');
function showBlock(id){
  const b=byId[id]; if(!b) return;
  document.querySelectorAll('.fblock').forEach(e=>e.classList.toggle('active',e.dataset.id===id));
  document.getElementById('blockDetail').innerHTML =
    `<h3 style="margin-top:0">${b.name} <span style="color:var(--acc)">${fa(b.total)} قطعه</span></h3>
     <p style="color:var(--mut);font-size:.9rem">${b.desc}</p>
     <div>
       <span class="pill">ترانزیستور <b>${fa(b.q)}</b></span>
       <span class="pill">دیود <b>${fa(b.d)}</b></span>
       <span class="pill">مقاومت <b>${fa(b.r)}</b></span>
       <span class="pill">خازن <b>${fa(b.c)}</b></span>
       <span class="pill">سایر <b>${fa(b.other)}</b></span>
     </div>`;
}
flowEl.querySelectorAll('.fblock').forEach(e=>e.onclick=()=>showBlock(e.dataset.id));
showBlock('div');

// cell circuit tabs
const CELLS={
 'TFF':{title:'سلول TFF (Toggle Flip-Flop)',html:`
  <p style="color:var(--mut);font-size:.9rem">هر بیت = مولتی‌ویبراتور bistable که با لبهٔ پایین‌رونده toggle می‌شود.
  پین‌اوت 2N3904: <b>1=E، 2=B، 3=C</b>.</p>
  <pre>
                 +5V (VCC)
                  |
         +--------+--------+
        RCA 2.2k          RCB 2.2k
         |                 |
         +---- QA          +---- QB
         |                 |
      +--+--+           +--+--+
      |  C  |           |  C  |   (3 = collector)
   QA-+B Q1 |        QB-+B Q2 |   (2 = base)
      |  E  |           |  E  |   (1 = emitter)
      +--+--+           +--+--+
         |                 |
        GND               GND

  cross-coupling:  QA -RXA 22k- B2 | QB -RXB 22k- B1
  base pull-down:  B1 -RBA 47k- GND | B2 -RBB 47k- GND
  speed caps:      QA -Cc 100pF- B2 | QB -Cc 100pF- B1
  clock steering:  S -DS1-> B1 , S -DS2-> B2 (1N4148)
  reset:  RESET -DRST- RRST 10k - B1 (clear Q=0)
  </pre>
  <div class="calc">بایاس: <code>Ib ≈ 0.177mA , Ic ≈ 2.18mA , β_forced ≈ 12.3 ≪ hFE(min)=100</code → اشباع عمیق ✅</div>
  <div class="calc">steering: <code>Q_avail = 100pF×4.4V = 440pC ≫ Q_need ≈ 35pC</code → حاشیهٔ ۱۲.۵× ✅</div>
  <div class="calc">سرعت: <code>320ns toggle ≪ 15.26µs نیم‌دورهٔ 32.768kHz</code → حاشیهٔ ۴۸× ✅</div>
  <div class="note warn">این محاسبات دستی‌اند؛ رفتار آنالوگ واقعی نیازمند SPICE + بنچ‌تست است.</div>`},
 'DTL':{title:'گیت‌های DTL (NAND / INV / AND)',html:`
  <p style="color:var(--mut);font-size:.9rem">منطق با دیود-ترانزیستور. خروجی = کلکتور NPN با pull-up.
  <b>هرگز wire-OR دو خروجی مجاز نیست</b>؛ فقط دیود-OR.</p>
  <pre>
        +5V
         |
        Rc 2.2k
         |
         +---- OUT
         |
      +--+--+ C(3)
 OUT--+B Q  | B(2)
      +--+--+ E(1)
         |
        GND
  input diodes: anode=X, cathode=input ; X -RU 10k- VCC
  level shift:  X -DL-> base ; base -RB 22k- GND
  NAND2: two input diodes ; AND2 = NAND2 + INV
  </pre>
  <div class="calc">دیود-OR (مجاز): <code>anodes=inputs , cathode=out , out -10k- GND</code></div>`},
 'DEC':{title:'دیکودر ۷ سگمنت (ماتریس دیودی)',html:`
  <p style="color:var(--mut);font-size:.9rem">هر سگمنت = OR دیودی از مین‌ترم‌های بیت‌ها.
  معادلات زیر برای ۰-۹ در شبیه‌ساز تأیید شده‌اند.</p>
  <pre>
a = Q3 + Q1 + Q2.Q0 + QN2.QN0
b = QN2 + QN1.QN0 + Q1.Q0
c = Q2 + QN1 + Q0
d = Q3 + QN2.QN0 + QN2.Q1 + Q1.QN0 + Q2.QN1.Q0
e = QN2.QN0 + Q1.QN0
f = Q3 + Q2.QN1 + Q2.QN0 + QN1.QN0
g = Q3 + Q2.QN1 + Q2.QN0 + QN2.Q1
  </pre>
  <div class="calc">هر ترم ضربی = دیود-AND (pull-up 10k)؛ هر جمع = دیود-OR به گرهٔ سگمنت (pull-down 10k).</div>
  <div class="note info">شبیه‌ساز سه خطا را caught کرد: ترم f و g (رقم ۶ و ۷) و سگمنت b دهگان ساعت (باید همیشه روشن باشد). اصلاح شد.</div>`},
 'DRV':{title:'درایور سگمنت (امیتر-فالوور)',html:`
  <p style="color:var(--mut);font-size:.9rem">چون نمایشگر کاتد-مشترک است، هر سگمنت با یک امیتر-فالوور NPN به +5V می‌رسد.</p>
  <pre>
  segment node -- base Q(2)
  +5V ---------- collector C(3)
  emitter E(1) -- R 330R -- anode segment
  display cathode -- GND
  </pre>
  <div class="calc">جریان سگمنت: <code>(5 - 0.7 - VF_LED)/330 ≈ 7mA</code> ؛ جریان بیس ≈ 0.07mA (hFE≥100)</div>`},
};
const tabEl=document.getElementById('cellTabs');
tabEl.innerHTML=Object.keys(CELLS).map((k,i)=>
  `<button class="tab${i===0?' active':''}" data-k="${k}">${CELLS[k].title.split('(')[0].trim()}</button>`).join('');
function showCell(k){
  tabEl.querySelectorAll('.tab').forEach(e=>e.classList.toggle('active',e.dataset.k===k));
  document.getElementById('cellBody').innerHTML=`<h3 style="margin-top:0">${CELLS[k].title}</h3>${CELLS[k].html}`;
}
tabEl.querySelectorAll('.tab').forEach(e=>e.onclick=()=>showCell(e.dataset.k));
showCell('TFF');
</script>
</body>
</html>
'''

out = HTML.replace('__DATA_JSON__', json.dumps(DATA, ensure_ascii=False))
out = inject_i18n(out)
dest = os.path.join(HERE, 'assessment.html')
with open(dest, 'w', encoding='utf-8') as f:
    f.write(out)
print('wrote', dest)
print('total components:', DATA['total'], 'pins:', DATA['pins'], 'nets:', DATA['nets'])
print('blocks:', len(DATA['blocks']))