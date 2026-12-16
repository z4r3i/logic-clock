#!/usr/bin/env node
// Deterministic domain translator for tools/i18n_data.json
// (English net/pin descriptions -> Persian + Russian).
// The netlist descriptions are highly structured (divider bits, 7-segment
// grid terms, driver stages...), so rule-based translation is far more
// accurate and consistent than raw machine translation.
'use strict';
const fs = require('fs');
const path = require('path');
const file = path.join(__dirname, 'i18n_data.json');
const reg = JSON.parse(fs.readFileSync(file, 'utf8'));

function tr(k) {
  let m;
  // ---- structured patterns ------------------------------------------------
  if ((m = /^([A-Za-z0-9_]+) base Q([12])$/.exec(k)))
    return { fa: `بیس Q${m[2]} در ${m[1]}`, ru: `база Q${m[2]} в ${m[1]}` };
  if ((m = /^([A-Za-z0-9_]+) bit (QN?) \(Q([12]) collector\)$/.exec(k)))
    return { fa: `بیت ${m[2]} در ${m[1]} (کلکتور Q${m[3]})`, ru: `бит ${m[2]} в ${m[1]} (коллектор Q${m[3]})` };
  if ((m = /^([A-Za-z0-9_]+) reset injection node$/.exec(k)))
    return { fa: `گرهٔ تزریق ریست ${m[1]}`, ru: `узел инжекции сброса ${m[1]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) seg ([a-g]) AND term (\d+)$/.exec(k)))
    return { fa: `سگمنت ${m[2]} در ${m[1]}: جملهٔ AND شمارهٔ ${m[3]}`, ru: `сегмент ${m[2]} в ${m[1]}: член И ${m[3]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) seg ([a-g]) display anode$/.exec(k)))
    return { fa: `آند نمایشگر سگمنت ${m[2]} در ${m[1]}`, ru: `анод индикатора сегмента ${m[2]} в ${m[1]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) seg ([a-g]) driver emitter$/.exec(k)))
    return { fa: `امیتر درایور سگمنت ${m[2]} در ${m[1]}`, ru: `эмиттер драйвера сегмента ${m[2]} в ${m[1]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) segment ([a-g]) \(IC pin\)$/.exec(k)))
    return { fa: `سگمنت ${m[2]} در ${m[1]} (پایهٔ آی‌سی)`, ru: `сегмент ${m[2]} в ${m[1]} (вывод ИС)` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) segment ([a-g]) \(display side of 470R\)$/.exec(k)))
    return { fa: `سگمنت ${m[2]} در ${m[1]} (سمت نمایشگر مقاومت 470R)`, ru: `сегмент ${m[2]} в ${m[1]} (сторона индикатора резистора 470R)` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) segment ([a-g]) diode-OR node$/.exec(k)))
    return { fa: `گرهٔ دیود-OR سگمنت ${m[2]} در ${m[1]}`, ru: `узел диодного ИЛИ сегмента ${m[2]} в ${m[1]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) ([a-g]) AND ([a-g])$/.exec(k)))
    return { fa: `${m[1]}: ${m[2]} AND ${m[3]}`, ru: `${m[1]}: ${m[2]} И ${m[3]}` };
  if ((m = /^([A-Za-z0-9_]+) NAND intermediate$/.exec(k)))
    return { fa: `${m[1]}: خروجی میانی NAND`, ru: `${m[1]}: промежуточный выход NAND` };
  if ((m = /^([A-Za-z0-9_]+) DTL base$/.exec(k)))
    return { fa: `پایهٔ DTL: ${m[1]}`, ru: `база DTL: ${m[1]}` };
  if ((m = /^([A-Za-z0-9_]+) DTL input node$/.exec(k)))
    return { fa: `گرهٔ ورودی DTL: ${m[1]}`, ru: `входной узел DTL: ${m[1]}` };
  if ((m = /^([A-Za-z0-9_]+) EF emitter$/.exec(k)))
    return { fa: `امیتر فالوئر (EF): ${m[1]}`, ru: `эмиттер повторителя (EF): ${m[1]}` };
  if ((m = /^(HT|HU|MT|MU|ST|SU) = (\d+) decode(?: \((.+)\))?$/.exec(k)))
    return {
      fa: `دیکد ${m[1]} = ${m[2]}${m[3] ? ` (${m[3]})` : ''}`,
      ru: `декодер ${m[1]} = ${m[2]}${m[3] ? ` (${m[3]})` : ''}`,
    };
  if ((m = /^([A-Z0-9_]+) decimal point \(unused\)$/.exec(k)))
    return { fa: `نقطهٔ اعشار ${m[1]} (بلااستفاده)`, ru: `десятичная точка ${m[1]} (не используется)` };
  if ((m = /^([A-Z0-9_]+) reset bus \(buffered\)$/.exec(k)))
    return { fa: `گذرگاه ریست ${m[1]} (بافر شده)`, ru: `шина сброса ${m[1]} (с буфером)` };
  if ((m = /^([A-Z0-9_]+) reset diode-OR$/.exec(k)))
    return { fa: `دیود-OR ریست ${m[1]}`, ru: `диодное ИЛИ сброса ${m[1]}` };
  if ((m = /^([A-Z0-9_]+) clock diode-OR$/.exec(k)))
    return { fa: `دیود-OR کلاک ${m[1]}`, ru: `диодное ИЛИ такта ${m[1]}` };
  if ((m = /^([A-Z0-9_]+) carry(?: \((.+)\))? -> ([A-Z0-9_]+) clock$/.exec(k)))
    return {
      fa: `کری ${m[1]}${m[2] ? ` (${m[2]})` : ''} → کلاک ${m[3]}`,
      ru: `перенос ${m[1]}${m[2] ? ` (${m[2].replace('Hz', 'Гц')})` : ''} → такт ${m[3]}`,
    };
  if ((m = /^at (U\d+) (VDD|VSS)$/.exec(k)))
    return { fa: `در نقطهٔ ${m[2]} آی‌سی ${m[1]}`, ru: `в точке ${m[2]} ИС ${m[1]}` };
  if ((m = /^debounced (HOUR\+|MIN\+|SET|master-reset|seconds-zero) pulse( \(active HIGH\))?$/.exec(k))) {
    const map = {
      'HOUR+': ['HOUR+', 'HOUR+'], 'MIN+': ['MIN+', 'MIN+'], SET: ['SET', 'SET'],
      'master-reset': ['ریست اصلی', 'общего сброса'], 'seconds-zero': ['صفرکردن ثانیه‌ها', 'сброса секунд'],
    };
    const [fa, ru] = map[m[1]];
    const active = m[1] === 'SET' ? [' (فعال HIGH)', ' (активный HIGH)'] : ['', ''];
    return { fa: `پالس دیبانس‌شدهٔ ${fa}${m[2] ? active[0] : ''}`, ru: `антидребезговый импульс ${ru}${m[2] ? active[1] : ''}` };
  }
  if ((m = /^raw (HOUR\+|MIN\+|MASTER RESET|SEC RESET|SET) node(?: \((.+)\))?$/.exec(k))) {
    const faName = { 'MASTER RESET': 'MASTER RESET', 'SEC RESET': 'SEC RESET' }[m[1]] || m[1];
    if (m[2]) {
      if (/LOW while pressed/.test(m[2]))
        return { fa: `گرهٔ خام ${faName} (پول‌آپ + خازن، هنگام فشار LOW)`, ru: `сырой узел ${m[1]} (подтяжка + конденсатор, LOW при нажатии)` };
    }
    return { fa: `گرهٔ خام ${faName}`, ru: `сырой узел ${m[1]}` };
  }
  if ((m = /^([A-Z]+) debounced pulse \(active HIGH\)$/.exec(k)))
    return { fa: `پالس دیبانس‌شدهٔ ${m[1]} (فعال HIGH)`, ru: `антидребезговый импульс ${m[1]} (активный HIGH)` };
  if ((m = /^([A-Z]+) raw node \(HIGH while pressed\)$/.exec(k)))
    return { fa: `گرهٔ خام ${m[1]} (هنگام فشار HIGH)`, ru: `сырой узел ${m[1]} (HIGH при нажатии)` };
  if ((m = /^(SCH_[A-Z0-9]+) (Qa|Qb) (base|collector)$/.exec(k))) {
    const part = m[3] === 'base' ? ['بیس', 'база'] : ['کلکتور', 'коллектор'];
    return { fa: `${part[0]} ${m[2]} در ${m[1]}`, ru: `${part[1]} ${m[2]} в ${m[1]}` };
  }
  if ((m = /^(SCH_[A-Z0-9]+) common emitter$/.exec(k)))
    return { fa: `امیتر مشترک ${m[1]}`, ru: `общий эмиттер ${m[1]}` };
  if ((m = /^(LED[12]) anode( \(via 1k\)| via 1k)$/.exec(k)))
    return { fa: `آند ${m[1]} (از طریق 1k)`, ru: `анод ${m[1]} (через 1 кОм)` };

  // ---- explicit entries ---------------------------------------------------
  const ex = {
    '+5V regulated USB rail': ['ریل +5V تنظیم‌شدهٔ USB', 'стабилизированная шина USB +5 В'],
    '+5V regulated rail': ['ریل +5V تنظیم‌شده', 'стабилизированная шина +5 В'],
    '0V common ground': ['زمین مشترک 0V', 'общая земля 0 В'],
    '1 = set mode': ['1 = حالت تنظیم', '1 = режим настройки'],
    '1 = set mode (U2 Q2)': ['1 = حالت تنظیم (U2 Q2)', '1 = режим настройки (U2 Q2)'],
    '32.768kHz Pierce oscillator output': ['خروجی اسیلاتور پیرس 32.768kHz', 'выход генератора Пирса 32,768 кГц'],
    'BTN_HOUR AND SET_MODE': ['ANDِ BTN_HOUR و SET_MODE', 'BTN_HOUR И SET_MODE'],
    'BTN_MIN AND SET_MODE': ['ANDِ BTN_MIN و SET_MODE', 'BTN_MIN И SET_MODE'],
    'CLK1HZ gated by nSET_MODE -> SU clock': ['CLK1HZ با گیت nSET_MODE → کلاک SU', 'CLK1HZ, управляемый nSET_MODE → такт SU'],
    'D6_MT OR HOUR_GATE -> HU clock': ['D6_MT OR HOUR_GATE → کلاک HU', 'D6_MT ИЛИ HOUR_GATE → такт HU'],
    'D6_ST OR MIN_GATE -> MU clock': ['D6_ST OR MIN_GATE → کلاک MU', 'D6_ST ИЛИ MIN_GATE → такт MU'],
    'MT_R6 OR HOUR_GATE -> HU clock': ['MT_R6 OR HOUR_GATE → کلاک HU', 'MT_R6 ИЛИ HOUR_GATE → такт HU'],
    'ST_R6 OR MIN_GATE -> MU clock': ['ST_R6 OR MIN_GATE → کلاک MU', 'ST_R6 ИЛИ MIN_GATE → такт MU'],
    'POR OR master reset; resets divider, FFs, SU, MU': ['ORِ POR و ریست اصلی؛ تقسیم‌کننده، فلیپ‌فلاپ‌ها، SU و MU را ریست می‌کند', 'POR ИЛИ общий сброс; сбрасывает делитель, триггеры, SU, MU'],
    'POR OR master-reset (diode-OR)': ['ORِ POR و ریست اصلی (دیود-OR)', 'POR ИЛИ общий сброс (диодное ИЛИ)'],
    'POR RC node (HIGH at power-up)': ['گرهٔ RC ریست روشن‌شدن (در زمان روشن شدن HIGH)', 'RC-узел POR (HIGH при включении)'],
    'POR Schmitt output': ['خروجی اشمیت POR', 'выход триггера Шмитта POR'],
    'POR pulse active HIGH ~0.87s': ['پالس POR فعال HIGH، حدود 0.87 ثانیه', 'импульс POR активный HIGH, около 0,87 с'],
    'Q1 base via 10k': ['بیس Q1 از طریق 10k', 'база Q1 через 10 кОм'],
    'RST_GLOBAL OR BTN_SECRST -> SU reset': ['RST_GLOBAL OR BTN_SECRST → ریست SU', 'RST_GLOBAL ИЛИ BTN_SECRST → сброс SU'],
    'RST_GLOBAL OR D24 -> HU+HT reset': ['RST_GLOBAL OR D24 → ریست HU+HT', 'RST_GLOBAL ИЛИ D24 → сброс HU+HT'],
    'RST_GLOBAL OR D6_MT -> MT reset': ['RST_GLOBAL OR D6_MT → ریست MT', 'RST_GLOBAL ИЛИ D6_MT → сброс MT'],
    'RST_SEC OR D6_ST -> ST reset': ['RST_SEC OR D6_ST → ریست ST', 'RST_SEC ИЛИ D6_ST → сброс ST'],
    'U1 Q14 = 2Hz': ['U1 Q14 = 2Hz', 'U1 Q14 = 2 Гц'],
    'U1 pin 10 to Rs (osc feedback)': ['پایهٔ 10 U1 به Rs (بازخورد اسیلاتور)', 'вывод 10 U1 к Rs (обратная связь генератора)'],
    'U2 Q1/ tied to D1 (toggle)': ['Q1/ در U2 به D1 وصل شده (تیگل)', 'Q1/ в U2 соединён с D1 (триггер)'],
    'U2 Q2/ tied to D2 (toggle)': ['Q2/ در U2 به D2 وصل شده (تیگل)', 'Q2/ в U2 соединён с D2 (триггер)'],
    'active HIGH': ['فعال HIGH', 'активный HIGH'],
    'after reverse-protection diode D1, regulator input': ['پس از دیود محافظت معکوس D1، ورودی رگولاتور', 'после диода защиты от обратной полярности D1, вход стабилизатора'],
    'clean 1Hz after Schmitt; first rising edge t=1.000s': ['1Hz تمیز پس از اشمیت؛ اولین لبهٔ بالارونده t=1.000s', 'чистый 1 Гц после Шмитта; первый фронт t=1,000 с'],
    'colon LED cathodes': ['کاتدهای LED کولن', 'катоды светодиодов двоеточия'],
    'colon LED cathodes = Q1 collector': ['کاتدهای LED کولن = کلکتور Q1', 'катоды светодиодов двоеточия = коллектор Q1'],
    'colon driver base via 10k': ['بیس درایور کولن از طریق 10k', 'база драйвера двоеточия через 10 кОм'],
    'colon driver emitter': ['امیتر درایور کولن', 'эмиттер драйвера двоеточия'],
    'common cathode': ['کاتد مشترک', 'общий катод'],
    'crystal node A = U1 pin 11 (osc in)': ['گرهٔ کریستال A = پایهٔ 11 U1 (ورودی اسیلاتور)', 'узел кристалла A = вывод 11 U1 (вход генератора)'],
    'crystal node A = base side': ['گرهٔ کریستال A = سمت بیس', 'узел кристалла A = сторона базы'],
    'crystal node B = C2/Rc/Rs junction': ['گرهٔ کریستال B = اتصال C2/Rc/Rs', 'узел кристалла B = соединение C2/Rc/Rs'],
    'crystal node B = collector side': ['گرهٔ کریستال B = سمت کلکتور', 'узел кристалла B = сторона коллектора'],
    'discharge on power-down': ['تخلیه هنگام قطع برق', 'разряд при выключении питания'],
    'exact 1Hz, first rising edge t=1.000s after reset release': ['1Hz دقیق، اولین لبهٔ بالارونده t=1.000s پس از آزادسازی ریست', 'точный 1 Гц, первый фронт t=1,000 с после снятия сброса'],
    'global reset bus (active HIGH, buffered)': ['گذرگاه ریست سراسری (فعال HIGH، بافر شده)', 'шина общего сброса (активный HIGH, с буфером)'],
    'hour = 24 decode (HT.Q1 AND HU.Q2)': ['ساعت = دیکد 24 (HT.Q1 AND HU.Q2)', 'час = декодер 24 (HT.Q1 И HU.Q2)'],
    'hour = 24 decode (HT2 AND HU4); reset pulse': ['ساعت = دیکد 24 (HT2 AND HU4)؛ پالس ریست', 'час = декодер 24 (HT2 И HU4); импульс сброса'],
    'hours reset (global OR 24-decode)': ['ریست ساعت‌ها (ORِ سراسری و دیکد 24)', 'сброс часов (общий ИЛИ декодер 24)'],
    'hours reset diode-OR': ['دیود-OR ریست ساعت‌ها', 'диодное ИЛИ сброса часов'],
    'inputs tied => inverter': ['ورودی‌ها به هم وصل → اینورتر', 'входы соединены → инвертор'],
    'internal osc output; leave open per Fig.13': ['خروجی اسیلاتور داخلی؛ طبق شکل 13 باز بماند', 'выход внутреннего генератора; оставить свободным по рис. 13'],
    'inverted Q14 (U15/4) = clock of divide-by-2 FF': ['Q14 معکوس (U15/4) = کلاک فلیپ‌فلاپ تقسیم بر 2', 'инверсный Q14 (U15/4) = такт триггера делителя на 2'],
    'inverted SET_MODE': ['SET_MODE معکوس', 'инверсный SET_MODE'],
    'minutes-tens = 6 decode (e.f.g); reset+carry pulse': ['دهگان دقیقه = دیکد 6 (e.f.g)؛ پالس ریست+کری', 'десятки минут = декодер 6 (e.f.g); импульс сброса+переноса'],
    'seconds-tens = 6 decode (e.f.g); reset+carry pulse': ['دهگان ثانیه = دیکد 6 (e.f.g)؛ پالس ریست+کری', 'десятки секунд = декодер 6 (e.f.g); импульс сброса+переноса'],
    'not connected': ['متصل نشده', 'не подключено'],
    'oscillator emitter': ['امیتر اسیلاتور', 'эмиттер генератора'],
    'pins 1-2 joined': ['پایه‌های 1-2 به هم وصل', 'выводы 1-2 соединены'],
    'pins 3-4 joined': ['پایه‌های 3-4 به هم وصل', 'выводы 3-4 соединены'],
    'power-on reset RC node (LOW at power-up)': ['گرهٔ RC ریست روشن‌شدن (در زمان روشن شدن LOW)', 'RC-узел сброса при включении (LOW при включении)'],
    'preset Q1=1 during reset => first 1Hz edge 1.000s after POR release': ['پیش‌تنظیم Q1=1 هنگام ریست → اولین لبهٔ 1Hz در 1.000s پس از آزادسازی POR', 'предустановка Q1=1 при сбросе → первый фронт 1 Гц через 1,000 с после снятия POR'],
    'reverse-polarity protection': ['محافظت در برابر قطبیت معکوس', 'защита от обратной полярности'],
    'raw 9-12V input at connector': ['ورودی خام 9-12V در کانکتور', 'сырой вход 9–12 В на разъёме'],
    'seconds reset (global OR sec-reset button)': ['ریست ثانیه‌ها (ORِ سراسری و دکمهٔ ریست ثانیه)', 'сброс секунд (общий ИЛИ кнопка сброса секунд)'],
    'seconds reset diode-OR': ['دیود-OR ریست ثانیه‌ها', 'диодное ИЛИ сброса секунд'],
    'segments always on': ['سگمنت‌ها همیشه روشن', 'сегменты всегда включены'],
    'tab = pin 2': ['تب = پایهٔ 2', 'фланец = вывод 2'],
    'tie LOW: count on CLOCK rising edge': ['به LOW وصل کنید: شمارش در لبهٔ بالاروندهٔ CLOCK', 'подключить к LOW: счёт по фронту CLOCK'],
    'to Rs then XTAL_B per Fig.13': ['به Rs و سپس XTAL_B طبق شکل 13', 'к Rs, затем XTAL_B по рис. 13'],
    'unused gate: inputs tied LOW': ['گیت بلااستفاده: ورودی‌ها به LOW وصل', 'неиспользуемый вентиль: входы подключены к LOW'],
  };
  if (ex[k]) return { fa: ex[k][0], ru: ex[k][1] };
  return null;
}

let missing = [], changed = 0;
for (const k of Object.keys(reg)) {
  const t = tr(k);
  if (!t) { missing.push(k); continue; }
  if (reg[k].fa !== t.fa || reg[k].ru !== t.ru) changed++;
  reg[k] = t;
}
if (missing.length) {
  console.error('UNTRANSLATED KEYS:', missing.length);
  for (const k of missing) console.error('  ' + k);
  process.exit(1);
}
fs.writeFileSync(file, JSON.stringify(reg, null, 1) + '\n', 'utf8');
console.log('i18n_data: rebuilt', Object.keys(reg).length, 'entries,', changed, 'changed');
