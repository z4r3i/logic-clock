<div dir="ltr">

> 🌐 **Язык:** [English](design_en.md) · [Русский](design_ru.md) · [فارسی](design_fa.md)

# Полноценные цифровые 24-часовые часы — полный проектный документ.

> Навигация: [Схема физического строительства](../visuals/physical_wiring.html) · [Композитная лаборатория](../visuals/circuit_lab.html) · [Список соединений](../netlist/netlist.csv) · [Спецификация](../netlist/bom.csv) · [Примечания Описание](../netlist/nets.csv)

Развертка: кварц 32,768 кГц + CD4060B + деление на 2 с помощью CD4013B
Количество: шесть CD4026B (MOD-60/MOD-60/MOD-24) — без какого-либо микроконтроллера, программы или ПЛИС.
Источник питания: 9–12 В пост. тока → 7805 → 5 В.
Дисплей: шесть 7-сегментных индикаторов **общий катод** SC52-11EWA + двоеточие, мигает 1 Гц

---

## 0) Статус верификации - честный и соответствующий обязательным правилам

| раздел | Метод проверки | статус |
|---|---|---|
| Логика счета, переносы, границы 60/60/24, установка и сброс | Функциональное моделирование JS за 9061 секунду (25 часов) + тестирование границ | **проверено** (`sim/verify.js`: ВСЕ ПРОВЕРКА ПРОЙДЕНА) |
| Фаза и частота временной развертки (первый фронт 1000 с после отпускания POR, затем 1 Гц) | Точное моделирование 163840 циклов генератора. | **Утверждено** (`sim/divider_check.js`) |
| Распиновка и названия контактов | Официальный паспорт производителя (TI/Harris для CMOS, ON Semi для 7805, Kingbright для дисплея) | **подтверждено** (изображения визуализированы в `research/`) |
| Ширина импульса сброса/переноса в худшем случае | Рассчитано на основе таблицы типовых/максимальных задержек. | **рассчитано**; Маржа ≥ 2,5 раза |
| Кристаллический триггер, медленное линейное изменение подачи, аналоговое смещение, ток светодиода | Орбитальный расчет | **рассчитано — требуется проверка на реальной плате** |
| Реальная тестовая плата/аналоговое моделирование | — | ** не выполнено; В этом документе проект не объявляется «окончательно утвержденным» ** |

По обязательному правилу: везде, где требуется моделирование, оно явно отмечается. Неопределенные методы (асинхронное декодирование на синхронном счетчике CD4518, диодная логика без анализа полярности) **** отвергаются, причина отклонения указана в разделе 16.

---

## 1) Блок-схема (11 блоков)

```
 [Источник питания B1] 9–12 В --D1 --> 7805 --+5 В (VCC) --> все блоки
      |
 [B2 POR] R100k/C10u/1N4148 --> POR_RST --+
 [Клавиши B10] 5x (100к+1мкФ+переключатель+CD4093) --+--> RST_GLOBAL = POR_RST + BTN_MSTRST
      |                                   |
      |   BTN_SET/HOUR/MIN/SECRST         v
 [Генератор B3+делитель] Y1 32,768k + CD4060(U1) --Q14=2Гц --> [B4 ÷2: CD4013 FF1] --CLK1HZ--+
      ^ RST_GLOBAL                                                                  |
      |                                                                             v
 [Управление B5 SET] CD4013 FF2 (переключение с помощью BTN_SET) = SET_MODE --> nSET_MODE --> [тактовый вентиль B9a]
                                                                                    |
 [B6 второй MOD-60] U3(SU) --C_SU--> U4(ST) --D6_ST(e.f.g)--+ |
 [B7 мин MOD-60] U5(MU) --C_MU--> U6(MT) --D6_MT(e.f.g)--+ |
 [B8 Clock MOD-24] U7(HU) --C_HU--> U8(HT) --D24(HT2.HU4)--+ |
                                                           v                          v
 [Путь переноса/сброса B9] U12, U13 (ИЛИ): RST_SEC/RST_ST/RST_MT/RST_HOURS и CLK_SEC/CLK_MU/CLK_HU
                                                           |
 [показ B11] DS1..DS6 (CC) + 42x470R; Двоеточие: CLK1HZ -> 10к -> 2N3904 -> 2x светодиод+1к
```

Таблица блоков:

| Блокировать | производительность | Детали |
|---|---|---|
| B1 | Стабильный источник питания 5 В + защита от полярности | J1, D1, U16, C_IN1/2, C_OUT1/2, C_BULK, 15×C_BYP |
| B2 | Автоматический сброс при включении питания (~0,87 с) | R_POR, C_POR, D2, U15/3 |
| B3 | Осциллятор Пирса + деление 2^14 | Y1, C1, C2, R_C, R_S, U1 |
| B4 | Разделить на 2 точно → 1 Гц | U2 (FF1), U15/4 |
| B5 | режим настройки (переключение) | U2 (FF2), U15/2, U11/3, U11/4 |
| B6 | Секунды 59-00 | U3, U4, U9/1, U9/2 |
| B7 | минут 59-00 | U5, U6, U9/3, U9/4 |
| B8 | 23-00 часов | U7, U8, U10/1..4, U11/1 |
| B9 | Сброс/перенос сумматора и тактового вентиля | U12, U13, U11/2 |
| B10 | антидребезгы и формирование 5 ключей | SW×5, R_PU×5, C_BTN×5, U14, U15/1 |
| B11 | Дисплей + двоеточие | DS1..DS6, 42×R, R_CB, R_CL1/2, Q1, LED1/2 |

---

## 2) Описание производительности

1. При подключенном питании B2 удерживает вывод POR_N близким к 0; U15/3 инвертирует его и устанавливает POR_RST=1; U13/1 выводит RST_GLOBAL=1. Этот уровень содержит делитель U1, оба триггера U2 и счетчики U3 и U5 напрямую, а также U4/U6/U7/U8 через ИЛИ U12 в сбросе → отображение **00:00:00**.
2. Через ≈0,87 секунды POR_N пересекает верхний порог Шмитта (≈2,9 В), POR_RST=0 и RST_GLOBAL=0. Осциллятор уже включен; Делитель начинается с нуля.
3. Q14 = 2 Гц. U15/4 инвертирует его, а FF1 (с D=Q) переключает его по нарастающему фронту. Поскольку FF1 предварительно устанавливается во время сброса с помощью SET1=1 (Q1=1), **первый нарастающий фронт CLK1HZ возникает ровно через 1000 секунд после отпускания сброса**, а фронт каждые 1000 секунд после этого (доказательство: `sim/divider_check.js`).
4. CLK_SEC = CLK1HZ · nSET_MODE переходит к тактовому сигналу U3. U3 дает U4 перенос (C_SU, высокий фронт при переходе 9 → 0) каждые 10 фронтов. Когда U4 достигает 6, декодер e·f·g генерирует импульс, который сбрасывает U4 (MOD-6) и отправляет фронт тактовой частоты на U5 через U13/2 → min +1. Таким образом, второй - МОД-60.
5. Минутная цепочка имеет точно такую ​​же структуру (U5/U6 + D6_MT), а ее перенос (D6_MT) становится часами U7.
6. Время: отряды U7 и деганы U8. D24 = (HT=2)·(HU=4) сбрасывает оба, как только достигает 24 → 00. Внутренний перенос U7 (C_HU) является тактовым сигналом U8.
7. Режим настройки: нажатие BTN_SET переключает триггер FF2 → SET_MODE=1. Затем CLK_SEC=0 (замораживает секунды), HOUR_GATE=BTN_HOUR и MIN_GATE=BTN_MIN активируются, и каждое нажатие = одному приращению. SEC RESET сбрасывает секунды на ноль в обоих режимах. MASTER RESET сбрасывает все на ноль. Выйдите из настройки, снова нажав SET.
8. Двоеточие: CLK1HZ управляет базой Q1 через 10 кОм; Два светодиодов двоеточия питаются через резистор 1 кОм от VCC и мигают с частотой 1 Гц.

---

## 3) Полная схема

Полная и читаемая схема поставляется в трех формах, все три созданы из одного источника **** (`netlist/gen_netlist.py`), поэтому несовместимость между ними невозможна:

1. **`netlist/netlist.csv`** — полная таблица «контакт → сеть» для всех 484 контактов (все контакты микросхемы, резисторы, конденсаторы, диоды, переключатели, дисплеи, разъемы). Каждое соединение = два или более контакта одной сети. Этот файл является единственной ссылкой на сборку на плате.
2. **`visuals/circuit_lab.html`** — полная интерактивная схема + живая сетецентрическая модель с формой распространения волны и микрошагом.
3. **таблицы выводов раздела 4** — тот же нетлист в виде читаемой таблицы.

Схемы критического положения (ASCII):

**осциллятор (согласно рис.13 даташита CD4060B):**
```
                 R_C 10M
   XTAL_A o------/\/\------o XTAL_B
      |         |            |
     --- C1    [Y1]         --- C2        U1 CD4060B:
     18p     32.768kHz      18p           pin11 = XTAL_A
      |         |            |            pin10 --/\/\-- XTAL_B  (R_S 220k)
     GND        |           GND           pin9  = NC
                |
   (Кристалл и R_C между A и B; C1 от A до GND; C2 от B до GND)
```
Это в точности топология рис.13 даташита: узел B идет только на GND через C2 и на вывод 10 через R_S.

**POR:**
```
 VCC o--/\/\--o POR_N o----|<|----o VCC (D2: анод POR_N, катод VCC)
      100k    |         1N4148
             --- C_POR 10u
              |
             GND        POR_N --> U15 pins 8,9 --> pin10 = POR_RST
```

**Diance каждой клавиши (пример SET):**
```
 VCC o--/\/\--o BTN_SET_n o-----o U14 pins 1,2
      100k    |           |
             --- 1uF     [SW_SET]
              |           |
             GND         GND        U14 pin 3 = BTN_SET
```

**Секунды цепочки переноса/сброса:**
```
 U3.5 (C_SU) ----> U4.1
 U4.11(e),U4.6(f) --> U9.1,2 → U9.3 = ST_EF
 ST_EF + U4.7(g) --> U9.5,6 → U9.4 = D6_ST
 D6_ST --> U12.8 (+ RST_SEC на U12.9) → U12.10 = RST_ST → U4.15
 D6_ST --> U13.5 (+ MIN_GATE на U13.6) → U13.4 = CLK_MU → U5.1
```

---

## 4) Полная таблица фундаментов и соединений

Соблюдались правила: никаких плавающих записей; неиспользуемые входы затвора к GND; Выводы NC явно отмечены; СБРОС Все CD4026/CD4060 **Активный ВЫСОКИЙ **; SET/RESET CD4013 **Активный ВЫСОКИЙ асинхронный **; Тактовый сигнал CD4013 и CD4026 **нарастающий фронт** (CD4026 с CLOCK INHIBIT=0).

### 1-4) Выводы микросхем и транзистор/регулятор

| Ref | Модель | количество | упаковка | вывод | Имя контакта | Сеть | объяснение |
|---|---|---|---|---|---|---|---|
| U1 | CD4060B | - | DIP-16 | 1 | Q12 | NC |  |
| U1 | CD4060B | - | DIP-16 | 2 | Q13 | NC |  |
| U1 | CD4060B | - | DIP-16 | 3 | Q14 | CLK2HZ |  |
| U1 | CD4060B | - | DIP-16 | 4 | Q6 | NC |  |
| U1 | CD4060B | - | DIP-16 | 5 | Q5 | NC |  |
| U1 | CD4060B | - | DIP-16 | 6 | Q7 | NC |  |
| U1 | CD4060B | - | DIP-16 | 7 | Q4 | NC |  |
| U1 | CD4060B | - | DIP-16 | 8 | VSS | GND |  |
| U1 | CD4060B | - | DIP-16 | 9 | OSC OUT (phi0) | NC | internal osc output; leave open per Fig.13 |
| U1 | CD4060B | - | DIP-16 | 10 | OSC OUT/ (phi0bar) | OSC_FB | to Rs then XTAL_B per Fig.13 |
| U1 | CD4060B | - | DIP-16 | 11 | OSC IN (phi1) | XTAL_A |  |
| U1 | CD4060B | - | DIP-16 | 12 | RESET | RST_GLOBAL | active HIGH |
| U1 | CD4060B | - | DIP-16 | 13 | Q9 | NC |  |
| U1 | CD4060B | - | DIP-16 | 14 | Q8 | NC |  |
| U1 | CD4060B | - | DIP-16 | 15 | Q10 | NC |  |
| U1 | CD4060B | - | DIP-16 | 16 | VDD | VCC |  |
| U2 | CD4013B | - | DIP-14 | 1 | Q1 | CLK1HZ |  |
| U2 | CD4013B | - | DIP-14 | 2 | Q1/ | FF1_D |  |
| U2 | CD4013B | - | DIP-14 | 3 | CLOCK1 | CLK2HZ_INV |  |
| U2 | CD4013B | - | DIP-14 | 4 | RESET1 | GND |  |
| U2 | CD4013B | - | DIP-14 | 5 | D1 | FF1_D |  |
| U2 | CD4013B | - | DIP-14 | 6 | SET1 | RST_GLOBAL | preset Q1=1 during reset => first 1Hz edge 1.000s after POR release |
| U2 | CD4013B | - | DIP-14 | 7 | VSS | GND |  |
| U2 | CD4013B | - | DIP-14 | 8 | SET2 | GND |  |
| U2 | CD4013B | - | DIP-14 | 9 | D2 | FF2_D |  |
| U2 | CD4013B | - | DIP-14 | 10 | RESET2 | RST_GLOBAL |  |
| U2 | CD4013B | - | DIP-14 | 11 | CLOCK2 | BTN_SET |  |
| U2 | CD4013B | - | DIP-14 | 12 | Q2/ | FF2_D |  |
| U2 | CD4013B | - | DIP-14 | 13 | Q2 | SET_MODE |  |
| U2 | CD4013B | - | DIP-14 | 14 | VDD | VCC |  |
| U3 | CD4026B | - | DIP-16 | 1 | CLOCK | CLK_SEC |  |
| U3 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U3 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U3 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U3 | CD4026B | - | DIP-16 | 5 | CARRY OUT | C_SU |  |
| U3 | CD4026B | - | DIP-16 | 10 | segment a | SEG_SU_A |  |
| U3 | CD4026B | - | DIP-16 | 12 | segment b | SEG_SU_B |  |
| U3 | CD4026B | - | DIP-16 | 13 | segment c | SEG_SU_C |  |
| U3 | CD4026B | - | DIP-16 | 9 | segment d | SEG_SU_D |  |
| U3 | CD4026B | - | DIP-16 | 11 | segment e | SEG_SU_E |  |
| U3 | CD4026B | - | DIP-16 | 6 | segment f | SEG_SU_F |  |
| U3 | CD4026B | - | DIP-16 | 7 | segment g | SEG_SU_G |  |
| U3 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U3 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U3 | CD4026B | - | DIP-16 | 15 | RESET | RST_SEC | active HIGH |
| U3 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U4 | CD4026B | - | DIP-16 | 1 | CLOCK | C_SU |  |
| U4 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U4 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U4 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U4 | CD4026B | - | DIP-16 | 5 | CARRY OUT | NC |  |
| U4 | CD4026B | - | DIP-16 | 10 | segment a | SEG_ST_A |  |
| U4 | CD4026B | - | DIP-16 | 12 | segment b | SEG_ST_B |  |
| U4 | CD4026B | - | DIP-16 | 13 | segment c | SEG_ST_C |  |
| U4 | CD4026B | - | DIP-16 | 9 | segment d | SEG_ST_D |  |
| U4 | CD4026B | - | DIP-16 | 11 | segment e | SEG_ST_E |  |
| U4 | CD4026B | - | DIP-16 | 6 | segment f | SEG_ST_F |  |
| U4 | CD4026B | - | DIP-16 | 7 | segment g | SEG_ST_G |  |
| U4 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U4 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U4 | CD4026B | - | DIP-16 | 15 | RESET | RST_ST | active HIGH |
| U4 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U5 | CD4026B | - | DIP-16 | 1 | CLOCK | CLK_MU |  |
| U5 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U5 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U5 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U5 | CD4026B | - | DIP-16 | 5 | CARRY OUT | C_MU |  |
| U5 | CD4026B | - | DIP-16 | 10 | segment a | SEG_MU_A |  |
| U5 | CD4026B | - | DIP-16 | 12 | segment b | SEG_MU_B |  |
| U5 | CD4026B | - | DIP-16 | 13 | segment c | SEG_MU_C |  |
| U5 | CD4026B | - | DIP-16 | 9 | segment d | SEG_MU_D |  |
| U5 | CD4026B | - | DIP-16 | 11 | segment e | SEG_MU_E |  |
| U5 | CD4026B | - | DIP-16 | 6 | segment f | SEG_MU_F |  |
| U5 | CD4026B | - | DIP-16 | 7 | segment g | SEG_MU_G |  |
| U5 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U5 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U5 | CD4026B | - | DIP-16 | 15 | RESET | RST_GLOBAL | active HIGH |
| U5 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U6 | CD4026B | - | DIP-16 | 1 | CLOCK | C_MU |  |
| U6 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U6 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U6 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U6 | CD4026B | - | DIP-16 | 5 | CARRY OUT | NC |  |
| U6 | CD4026B | - | DIP-16 | 10 | segment a | SEG_MT_A |  |
| U6 | CD4026B | - | DIP-16 | 12 | segment b | SEG_MT_B |  |
| U6 | CD4026B | - | DIP-16 | 13 | segment c | SEG_MT_C |  |
| U6 | CD4026B | - | DIP-16 | 9 | segment d | SEG_MT_D |  |
| U6 | CD4026B | - | DIP-16 | 11 | segment e | SEG_MT_E |  |
| U6 | CD4026B | - | DIP-16 | 6 | segment f | SEG_MT_F |  |
| U6 | CD4026B | - | DIP-16 | 7 | segment g | SEG_MT_G |  |
| U6 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U6 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U6 | CD4026B | - | DIP-16 | 15 | RESET | RST_MT | active HIGH |
| U6 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U7 | CD4026B | - | DIP-16 | 1 | CLOCK | CLK_HU |  |
| U7 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U7 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U7 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U7 | CD4026B | - | DIP-16 | 5 | CARRY OUT | C_HU |  |
| U7 | CD4026B | - | DIP-16 | 10 | segment a | SEG_HU_A |  |
| U7 | CD4026B | - | DIP-16 | 12 | segment b | SEG_HU_B |  |
| U7 | CD4026B | - | DIP-16 | 13 | segment c | SEG_HU_C |  |
| U7 | CD4026B | - | DIP-16 | 9 | segment d | SEG_HU_D |  |
| U7 | CD4026B | - | DIP-16 | 11 | segment e | SEG_HU_E |  |
| U7 | CD4026B | - | DIP-16 | 6 | segment f | SEG_HU_F |  |
| U7 | CD4026B | - | DIP-16 | 7 | segment g | SEG_HU_G |  |
| U7 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U7 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U7 | CD4026B | - | DIP-16 | 15 | RESET | RST_HOURS | active HIGH |
| U7 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U8 | CD4026B | - | DIP-16 | 1 | CLOCK | C_HU |  |
| U8 | CD4026B | - | DIP-16 | 2 | CLOCK INHIBIT | GND | tie LOW: count on CLOCK rising edge |
| U8 | CD4026B | - | DIP-16 | 3 | DISPLAY ENABLE IN | VCC | segments always on |
| U8 | CD4026B | - | DIP-16 | 4 | DISPLAY ENABLE OUT | NC |  |
| U8 | CD4026B | - | DIP-16 | 5 | CARRY OUT | NC |  |
| U8 | CD4026B | - | DIP-16 | 10 | segment a | SEG_HT_A |  |
| U8 | CD4026B | - | DIP-16 | 12 | segment b | SEG_HT_B |  |
| U8 | CD4026B | - | DIP-16 | 13 | segment c | SEG_HT_C |  |
| U8 | CD4026B | - | DIP-16 | 9 | segment d | SEG_HT_D |  |
| U8 | CD4026B | - | DIP-16 | 11 | segment e | SEG_HT_E |  |
| U8 | CD4026B | - | DIP-16 | 6 | segment f | SEG_HT_F |  |
| U8 | CD4026B | - | DIP-16 | 7 | segment g | SEG_HT_G |  |
| U8 | CD4026B | - | DIP-16 | 8 | VSS | GND |  |
| U8 | CD4026B | - | DIP-16 | 14 | UNGATED C | NC |  |
| U8 | CD4026B | - | DIP-16 | 15 | RESET | RST_HOURS | active HIGH |
| U8 | CD4026B | - | DIP-16 | 16 | VDD | VCC |  |
| U9 | CD4081B | - | DIP-14 | 1 | AND in A | SEG_ST_E |  |
| U9 | CD4081B | - | DIP-14 | 2 | AND in B | SEG_ST_F |  |
| U9 | CD4081B | - | DIP-14 | 3 | AND out Y | ST_EF |  |
| U9 | CD4081B | - | DIP-14 | 5 | AND in A | ST_EF |  |
| U9 | CD4081B | - | DIP-14 | 6 | AND in B | SEG_ST_G |  |
| U9 | CD4081B | - | DIP-14 | 4 | AND out Y | D6_ST |  |
| U9 | CD4081B | - | DIP-14 | 8 | AND in A | SEG_MT_E |  |
| U9 | CD4081B | - | DIP-14 | 9 | AND in B | SEG_MT_F |  |
| U9 | CD4081B | - | DIP-14 | 10 | AND out Y | MT_EF |  |
| U9 | CD4081B | - | DIP-14 | 12 | AND in A | MT_EF |  |
| U9 | CD4081B | - | DIP-14 | 13 | AND in B | SEG_MT_G |  |
| U9 | CD4081B | - | DIP-14 | 11 | AND out Y | D6_MT |  |
| U9 | CD4081B | - | DIP-14 | 7 | VSS | GND |  |
| U9 | CD4081B | - | DIP-14 | 14 | VDD | VCC |  |
| U10 | CD4081B | - | DIP-14 | 1 | AND in A | SEG_HT_A |  |
| U10 | CD4081B | - | DIP-14 | 2 | AND in B | SEG_HT_D |  |
| U10 | CD4081B | - | DIP-14 | 3 | AND out Y | HT_AD |  |
| U10 | CD4081B | - | DIP-14 | 5 | AND in A | HT_AD |  |
| U10 | CD4081B | - | DIP-14 | 6 | AND in B | SEG_HT_G |  |
| U10 | CD4081B | - | DIP-14 | 4 | AND out Y | HT2 |  |
| U10 | CD4081B | - | DIP-14 | 8 | AND in A | SEG_HU_C |  |
| U10 | CD4081B | - | DIP-14 | 9 | AND in B | SEG_HU_F |  |
| U10 | CD4081B | - | DIP-14 | 10 | AND out Y | HU_CF |  |
| U10 | CD4081B | - | DIP-14 | 12 | AND in A | HU_CF |  |
| U10 | CD4081B | - | DIP-14 | 13 | AND in B | SEG_HU_G |  |
| U10 | CD4081B | - | DIP-14 | 11 | AND out Y | HU4 |  |
| U10 | CD4081B | - | DIP-14 | 7 | VSS | GND |  |
| U10 | CD4081B | - | DIP-14 | 14 | VDD | VCC |  |
| U11 | CD4081B | - | DIP-14 | 1 | AND in A | HT2 |  |
| U11 | CD4081B | - | DIP-14 | 2 | AND in B | HU4 |  |
| U11 | CD4081B | - | DIP-14 | 3 | AND out Y | D24 |  |
| U11 | CD4081B | - | DIP-14 | 5 | AND in A | CLK1HZ |  |
| U11 | CD4081B | - | DIP-14 | 6 | AND in B | nSET_MODE |  |
| U11 | CD4081B | - | DIP-14 | 4 | AND out Y | CLK_SEC |  |
| U11 | CD4081B | - | DIP-14 | 8 | AND in A | BTN_HOUR |  |
| U11 | CD4081B | - | DIP-14 | 9 | AND in B | SET_MODE |  |
| U11 | CD4081B | - | DIP-14 | 10 | AND out Y | HOUR_GATE |  |
| U11 | CD4081B | - | DIP-14 | 12 | AND in A | BTN_MIN |  |
| U11 | CD4081B | - | DIP-14 | 13 | AND in B | SET_MODE |  |
| U11 | CD4081B | - | DIP-14 | 11 | AND out Y | MIN_GATE |  |
| U11 | CD4081B | - | DIP-14 | 7 | VSS | GND |  |
| U11 | CD4081B | - | DIP-14 | 14 | VDD | VCC |  |
| U12 | CD4071B | - | DIP-14 | 1 | OR in A | RST_GLOBAL |  |
| U12 | CD4071B | - | DIP-14 | 2 | OR in B | BTN_SECRST |  |
| U12 | CD4071B | - | DIP-14 | 3 | OR out Y | RST_SEC |  |
| U12 | CD4071B | - | DIP-14 | 5 | OR in A | RST_GLOBAL |  |
| U12 | CD4071B | - | DIP-14 | 6 | OR in B | D24 |  |
| U12 | CD4071B | - | DIP-14 | 4 | OR out Y | RST_HOURS |  |
| U12 | CD4071B | - | DIP-14 | 8 | OR in A | RST_SEC |  |
| U12 | CD4071B | - | DIP-14 | 9 | OR in B | D6_ST |  |
| U12 | CD4071B | - | DIP-14 | 10 | OR out Y | RST_ST |  |
| U12 | CD4071B | - | DIP-14 | 12 | OR in A | RST_GLOBAL |  |
| U12 | CD4071B | - | DIP-14 | 13 | OR in B | D6_MT |  |
| U12 | CD4071B | - | DIP-14 | 11 | OR out Y | RST_MT |  |
| U12 | CD4071B | - | DIP-14 | 7 | VSS | GND |  |
| U12 | CD4071B | - | DIP-14 | 14 | VDD | VCC |  |
| U13 | CD4071B | - | DIP-14 | 1 | OR in A | POR_RST |  |
| U13 | CD4071B | - | DIP-14 | 2 | OR in B | BTN_MSTRST |  |
| U13 | CD4071B | - | DIP-14 | 3 | OR out Y | RST_GLOBAL |  |
| U13 | CD4071B | - | DIP-14 | 5 | OR in A | D6_ST |  |
| U13 | CD4071B | - | DIP-14 | 6 | OR in B | MIN_GATE |  |
| U13 | CD4071B | - | DIP-14 | 4 | OR out Y | CLK_MU |  |
| U13 | CD4071B | - | DIP-14 | 8 | OR in A | D6_MT |  |
| U13 | CD4071B | - | DIP-14 | 9 | OR in B | HOUR_GATE |  |
| U13 | CD4071B | - | DIP-14 | 10 | OR out Y | CLK_HU |  |
| U13 | CD4071B | - | DIP-14 | 12 | OR in A | GND | unused gate: inputs tied LOW |
| U13 | CD4071B | - | DIP-14 | 13 | OR in B | GND | unused gate: inputs tied LOW |
| U13 | CD4071B | - | DIP-14 | 11 | OR out Y | NC | unused gate: inputs tied LOW |
| U13 | CD4071B | - | DIP-14 | 7 | VSS | GND |  |
| U13 | CD4071B | - | DIP-14 | 14 | VDD | VCC |  |
| U14 | CD4093B | - | DIP-14 | 1 | Schmitt NAND in A | BTN_SET_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 2 | Schmitt NAND in B | BTN_SET_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 3 | Schmitt NAND out Y | BTN_SET |  |
| U14 | CD4093B | - | DIP-14 | 5 | Schmitt NAND in A | BTN_HOUR_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 6 | Schmitt NAND in B | BTN_HOUR_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 4 | Schmitt NAND out Y | BTN_HOUR |  |
| U14 | CD4093B | - | DIP-14 | 8 | Schmitt NAND in A | BTN_MIN_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 9 | Schmitt NAND in B | BTN_MIN_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 10 | Schmitt NAND out Y | BTN_MIN |  |
| U14 | CD4093B | - | DIP-14 | 12 | Schmitt NAND in A | BTN_SECRST_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 13 | Schmitt NAND in B | BTN_SECRST_n | inputs tied => inverter |
| U14 | CD4093B | - | DIP-14 | 11 | Schmitt NAND out Y | BTN_SECRST |  |
| U14 | CD4093B | - | DIP-14 | 7 | VSS | GND |  |
| U14 | CD4093B | - | DIP-14 | 14 | VDD | VCC |  |
| U15 | CD4093B | - | DIP-14 | 1 | Schmitt NAND in A | BTN_MSTRST_n | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 2 | Schmitt NAND in B | BTN_MSTRST_n | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 3 | Schmitt NAND out Y | BTN_MSTRST |  |
| U15 | CD4093B | - | DIP-14 | 5 | Schmitt NAND in A | SET_MODE | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 6 | Schmitt NAND in B | SET_MODE | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 4 | Schmitt NAND out Y | nSET_MODE |  |
| U15 | CD4093B | - | DIP-14 | 8 | Schmitt NAND in A | POR_N | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 9 | Schmitt NAND in B | POR_N | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 10 | Schmitt NAND out Y | POR_RST |  |
| U15 | CD4093B | - | DIP-14 | 12 | Schmitt NAND in A | CLK2HZ | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 13 | Schmitt NAND in B | CLK2HZ | inputs tied => inverter |
| U15 | CD4093B | - | DIP-14 | 11 | Schmitt NAND out Y | CLK2HZ_INV |  |
| U15 | CD4093B | - | DIP-14 | 7 | VSS | GND |  |
| U15 | CD4093B | - | DIP-14 | 14 | VDD | VCC |  |
| U16 | MC7805/LM7805 | - | TO-220 | 1 | INPUT | VIN2 |  |
| U16 | MC7805/LM7805 | - | TO-220 | 2 | GROUND | GND | tab = pin 2 |
| U16 | MC7805/LM7805 | - | TO-220 | 3 | OUTPUT | VCC |  |
| Q1 | 2N3904 | - | TO-92 | 1 | E | GND |  |
| Q1 | 2N3904 | - | TO-92 | 2 | B | COLON_B |  |
| Q1 | 2N3904 | - | TO-92 | 3 | C | COLON_K |  |

### 2-4) детали террасы, дисплеи, ключи, блок питания

| Ref | Модель | количество | упаковка | вывод | Имя контакта | Сеть | объяснение |
|---|---|---|---|---|---|---|---|
| Y1 | crystal 32.768kHz | CL=12.5pF | HC-49/S or cylinder | 1 | - | XTAL_A |  |
| Y1 | crystal 32.768kHz | CL=12.5pF | HC-49/S or cylinder | 2 | - | XTAL_B |  |
| C1 | cap ceramic NP0 | 18pF | radial | 1 | - | XTAL_A |  |
| C1 | cap ceramic NP0 | 18pF | radial | 2 | - | GND |  |
| C2 | cap ceramic NP0 | 18pF | radial | 1 | - | XTAL_B |  |
| C2 | cap ceramic NP0 | 18pF | radial | 2 | - | GND |  |
| R_C | resistor | 10M | 0.25W | 1 | - | XTAL_A |  |
| R_C | resistor | 10M | 0.25W | 2 | - | XTAL_B |  |
| R_S | resistor | 220k | 0.25W | 1 | - | XTAL_B |  |
| R_S | resistor | 220k | 0.25W | 2 | - | OSC_FB |  |
| R_SUA | resistor | 470R | 0.25W | 1 | - | SEG_SU_A |  |
| R_SUA | resistor | 470R | 0.25W | 2 | - | DSP_SU_A |  |
| R_SUB | resistor | 470R | 0.25W | 1 | - | SEG_SU_B |  |
| R_SUB | resistor | 470R | 0.25W | 2 | - | DSP_SU_B |  |
| R_SUC | resistor | 470R | 0.25W | 1 | - | SEG_SU_C |  |
| R_SUC | resistor | 470R | 0.25W | 2 | - | DSP_SU_C |  |
| R_SUD | resistor | 470R | 0.25W | 1 | - | SEG_SU_D |  |
| R_SUD | resistor | 470R | 0.25W | 2 | - | DSP_SU_D |  |
| R_SUE | resistor | 470R | 0.25W | 1 | - | SEG_SU_E |  |
| R_SUE | resistor | 470R | 0.25W | 2 | - | DSP_SU_E |  |
| R_SUF | resistor | 470R | 0.25W | 1 | - | SEG_SU_F |  |
| R_SUF | resistor | 470R | 0.25W | 2 | - | DSP_SU_F |  |
| R_SUG | resistor | 470R | 0.25W | 1 | - | SEG_SU_G |  |
| R_SUG | resistor | 470R | 0.25W | 2 | - | DSP_SU_G |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_SU_A |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_SU_B |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_SU_C |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_SU_D |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_SU_E |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_SU_F |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_SU_G |  |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS6 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| R_STA | resistor | 470R | 0.25W | 1 | - | SEG_ST_A |  |
| R_STA | resistor | 470R | 0.25W | 2 | - | DSP_ST_A |  |
| R_STB | resistor | 470R | 0.25W | 1 | - | SEG_ST_B |  |
| R_STB | resistor | 470R | 0.25W | 2 | - | DSP_ST_B |  |
| R_STC | resistor | 470R | 0.25W | 1 | - | SEG_ST_C |  |
| R_STC | resistor | 470R | 0.25W | 2 | - | DSP_ST_C |  |
| R_STD | resistor | 470R | 0.25W | 1 | - | SEG_ST_D |  |
| R_STD | resistor | 470R | 0.25W | 2 | - | DSP_ST_D |  |
| R_STE | resistor | 470R | 0.25W | 1 | - | SEG_ST_E |  |
| R_STE | resistor | 470R | 0.25W | 2 | - | DSP_ST_E |  |
| R_STF | resistor | 470R | 0.25W | 1 | - | SEG_ST_F |  |
| R_STF | resistor | 470R | 0.25W | 2 | - | DSP_ST_F |  |
| R_STG | resistor | 470R | 0.25W | 1 | - | SEG_ST_G |  |
| R_STG | resistor | 470R | 0.25W | 2 | - | DSP_ST_G |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_ST_A |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_ST_B |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_ST_C |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_ST_D |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_ST_E |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_ST_F |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_ST_G |  |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS5 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| R_MUA | resistor | 470R | 0.25W | 1 | - | SEG_MU_A |  |
| R_MUA | resistor | 470R | 0.25W | 2 | - | DSP_MU_A |  |
| R_MUB | resistor | 470R | 0.25W | 1 | - | SEG_MU_B |  |
| R_MUB | resistor | 470R | 0.25W | 2 | - | DSP_MU_B |  |
| R_MUC | resistor | 470R | 0.25W | 1 | - | SEG_MU_C |  |
| R_MUC | resistor | 470R | 0.25W | 2 | - | DSP_MU_C |  |
| R_MUD | resistor | 470R | 0.25W | 1 | - | SEG_MU_D |  |
| R_MUD | resistor | 470R | 0.25W | 2 | - | DSP_MU_D |  |
| R_MUE | resistor | 470R | 0.25W | 1 | - | SEG_MU_E |  |
| R_MUE | resistor | 470R | 0.25W | 2 | - | DSP_MU_E |  |
| R_MUF | resistor | 470R | 0.25W | 1 | - | SEG_MU_F |  |
| R_MUF | resistor | 470R | 0.25W | 2 | - | DSP_MU_F |  |
| R_MUG | resistor | 470R | 0.25W | 1 | - | SEG_MU_G |  |
| R_MUG | resistor | 470R | 0.25W | 2 | - | DSP_MU_G |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_MU_A |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_MU_B |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_MU_C |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_MU_D |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_MU_E |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_MU_F |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_MU_G |  |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS4 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| R_MTA | resistor | 470R | 0.25W | 1 | - | SEG_MT_A |  |
| R_MTA | resistor | 470R | 0.25W | 2 | - | DSP_MT_A |  |
| R_MTB | resistor | 470R | 0.25W | 1 | - | SEG_MT_B |  |
| R_MTB | resistor | 470R | 0.25W | 2 | - | DSP_MT_B |  |
| R_MTC | resistor | 470R | 0.25W | 1 | - | SEG_MT_C |  |
| R_MTC | resistor | 470R | 0.25W | 2 | - | DSP_MT_C |  |
| R_MTD | resistor | 470R | 0.25W | 1 | - | SEG_MT_D |  |
| R_MTD | resistor | 470R | 0.25W | 2 | - | DSP_MT_D |  |
| R_MTE | resistor | 470R | 0.25W | 1 | - | SEG_MT_E |  |
| R_MTE | resistor | 470R | 0.25W | 2 | - | DSP_MT_E |  |
| R_MTF | resistor | 470R | 0.25W | 1 | - | SEG_MT_F |  |
| R_MTF | resistor | 470R | 0.25W | 2 | - | DSP_MT_F |  |
| R_MTG | resistor | 470R | 0.25W | 1 | - | SEG_MT_G |  |
| R_MTG | resistor | 470R | 0.25W | 2 | - | DSP_MT_G |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_MT_A |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_MT_B |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_MT_C |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_MT_D |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_MT_E |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_MT_F |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_MT_G |  |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS3 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| R_HUA | resistor | 470R | 0.25W | 1 | - | SEG_HU_A |  |
| R_HUA | resistor | 470R | 0.25W | 2 | - | DSP_HU_A |  |
| R_HUB | resistor | 470R | 0.25W | 1 | - | SEG_HU_B |  |
| R_HUB | resistor | 470R | 0.25W | 2 | - | DSP_HU_B |  |
| R_HUC | resistor | 470R | 0.25W | 1 | - | SEG_HU_C |  |
| R_HUC | resistor | 470R | 0.25W | 2 | - | DSP_HU_C |  |
| R_HUD | resistor | 470R | 0.25W | 1 | - | SEG_HU_D |  |
| R_HUD | resistor | 470R | 0.25W | 2 | - | DSP_HU_D |  |
| R_HUE | resistor | 470R | 0.25W | 1 | - | SEG_HU_E |  |
| R_HUE | resistor | 470R | 0.25W | 2 | - | DSP_HU_E |  |
| R_HUF | resistor | 470R | 0.25W | 1 | - | SEG_HU_F |  |
| R_HUF | resistor | 470R | 0.25W | 2 | - | DSP_HU_F |  |
| R_HUG | resistor | 470R | 0.25W | 1 | - | SEG_HU_G |  |
| R_HUG | resistor | 470R | 0.25W | 2 | - | DSP_HU_G |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_HU_A |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_HU_B |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_HU_C |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_HU_D |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_HU_E |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_HU_F |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_HU_G |  |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS2 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| R_HTA | resistor | 470R | 0.25W | 1 | - | SEG_HT_A |  |
| R_HTA | resistor | 470R | 0.25W | 2 | - | DSP_HT_A |  |
| R_HTB | resistor | 470R | 0.25W | 1 | - | SEG_HT_B |  |
| R_HTB | resistor | 470R | 0.25W | 2 | - | DSP_HT_B |  |
| R_HTC | resistor | 470R | 0.25W | 1 | - | SEG_HT_C |  |
| R_HTC | resistor | 470R | 0.25W | 2 | - | DSP_HT_C |  |
| R_HTD | resistor | 470R | 0.25W | 1 | - | SEG_HT_D |  |
| R_HTD | resistor | 470R | 0.25W | 2 | - | DSP_HT_D |  |
| R_HTE | resistor | 470R | 0.25W | 1 | - | SEG_HT_E |  |
| R_HTE | resistor | 470R | 0.25W | 2 | - | DSP_HT_E |  |
| R_HTF | resistor | 470R | 0.25W | 1 | - | SEG_HT_F |  |
| R_HTF | resistor | 470R | 0.25W | 2 | - | DSP_HT_F |  |
| R_HTG | resistor | 470R | 0.25W | 1 | - | SEG_HT_G |  |
| R_HTG | resistor | 470R | 0.25W | 2 | - | DSP_HT_G |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 7 | a | DSP_HT_A |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 6 | b | DSP_HT_B |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 4 | c | DSP_HT_C |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 2 | d | DSP_HT_D |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 1 | e | DSP_HT_E |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 9 | f | DSP_HT_F |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 10 | g | DSP_HT_G |  |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 3 | COM | GND | common cathode |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 8 | COM | GND | common cathode |
| DS1 | SC52-11EWA | CC red 0.52in | 10-pin | 5 | DP | NC |  |
| SW_SET | tact switch 6x6 | SPST-NO | 4-pin | 1 | - | BTN_SET_n | pins 1-2 joined |
| SW_SET | tact switch 6x6 | SPST-NO | 4-pin | 2 | - | BTN_SET_n | pins 1-2 joined |
| SW_SET | tact switch 6x6 | SPST-NO | 4-pin | 3 | - | GND | pins 3-4 joined |
| SW_SET | tact switch 6x6 | SPST-NO | 4-pin | 4 | - | GND | pins 3-4 joined |
| R_PU_SET | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_PU_SET | resistor | 100k | 0.25W | 2 | - | BTN_SET_n |  |
| C_BTN_SET | cap ceramic | 1uF | radial | 1 | - | BTN_SET_n |  |
| C_BTN_SET | cap ceramic | 1uF | radial | 2 | - | GND |  |
| SW_HOUR | tact switch 6x6 | SPST-NO | 4-pin | 1 | - | BTN_HOUR_n | pins 1-2 joined |
| SW_HOUR | tact switch 6x6 | SPST-NO | 4-pin | 2 | - | BTN_HOUR_n | pins 1-2 joined |
| SW_HOUR | tact switch 6x6 | SPST-NO | 4-pin | 3 | - | GND | pins 3-4 joined |
| SW_HOUR | tact switch 6x6 | SPST-NO | 4-pin | 4 | - | GND | pins 3-4 joined |
| R_PU_HOUR | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_PU_HOUR | resistor | 100k | 0.25W | 2 | - | BTN_HOUR_n |  |
| C_BTN_HOUR | cap ceramic | 1uF | radial | 1 | - | BTN_HOUR_n |  |
| C_BTN_HOUR | cap ceramic | 1uF | radial | 2 | - | GND |  |
| SW_MIN | tact switch 6x6 | SPST-NO | 4-pin | 1 | - | BTN_MIN_n | pins 1-2 joined |
| SW_MIN | tact switch 6x6 | SPST-NO | 4-pin | 2 | - | BTN_MIN_n | pins 1-2 joined |
| SW_MIN | tact switch 6x6 | SPST-NO | 4-pin | 3 | - | GND | pins 3-4 joined |
| SW_MIN | tact switch 6x6 | SPST-NO | 4-pin | 4 | - | GND | pins 3-4 joined |
| R_PU_MIN | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_PU_MIN | resistor | 100k | 0.25W | 2 | - | BTN_MIN_n |  |
| C_BTN_MIN | cap ceramic | 1uF | radial | 1 | - | BTN_MIN_n |  |
| C_BTN_MIN | cap ceramic | 1uF | radial | 2 | - | GND |  |
| SW_SECRST | tact switch 6x6 | SPST-NO | 4-pin | 1 | - | BTN_SECRST_n | pins 1-2 joined |
| SW_SECRST | tact switch 6x6 | SPST-NO | 4-pin | 2 | - | BTN_SECRST_n | pins 1-2 joined |
| SW_SECRST | tact switch 6x6 | SPST-NO | 4-pin | 3 | - | GND | pins 3-4 joined |
| SW_SECRST | tact switch 6x6 | SPST-NO | 4-pin | 4 | - | GND | pins 3-4 joined |
| R_PU_SECRST | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_PU_SECRST | resistor | 100k | 0.25W | 2 | - | BTN_SECRST_n |  |
| C_BTN_SECRST | cap ceramic | 1uF | radial | 1 | - | BTN_SECRST_n |  |
| C_BTN_SECRST | cap ceramic | 1uF | radial | 2 | - | GND |  |
| SW_MSTRST | tact switch 6x6 | SPST-NO | 4-pin | 1 | - | BTN_MSTRST_n | pins 1-2 joined |
| SW_MSTRST | tact switch 6x6 | SPST-NO | 4-pin | 2 | - | BTN_MSTRST_n | pins 1-2 joined |
| SW_MSTRST | tact switch 6x6 | SPST-NO | 4-pin | 3 | - | GND | pins 3-4 joined |
| SW_MSTRST | tact switch 6x6 | SPST-NO | 4-pin | 4 | - | GND | pins 3-4 joined |
| R_PU_MSTRST | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_PU_MSTRST | resistor | 100k | 0.25W | 2 | - | BTN_MSTRST_n |  |
| C_BTN_MSTRST | cap ceramic | 1uF | radial | 1 | - | BTN_MSTRST_n |  |
| C_BTN_MSTRST | cap ceramic | 1uF | radial | 2 | - | GND |  |
| R_POR | resistor | 100k | 0.25W | 1 | - | VCC |  |
| R_POR | resistor | 100k | 0.25W | 2 | - | POR_N |  |
| C_POR | cap electrolytic | 10uF | radial | 1 | + | POR_N |  |
| C_POR | cap electrolytic | 10uF | radial | 2 | - | GND |  |
| D2 | 1N4148 | - | DO-35 | 1 | A | POR_N | discharge on power-down |
| D2 | 1N4148 | - | DO-35 | 2 | K | VCC |  |
| R_CB | resistor | 10k | 0.25W | 1 | - | CLK1HZ |  |
| R_CB | resistor | 10k | 0.25W | 2 | - | COLON_B |  |
| R_CL1 | resistor | 1k | 0.25W | 1 | - | VCC |  |
| R_CL1 | resistor | 1k | 0.25W | 2 | - | COLON_A1 |  |
| R_CL2 | resistor | 1k | 0.25W | 1 | - | VCC |  |
| R_CL2 | resistor | 1k | 0.25W | 2 | - | COLON_A2 |  |
| LED1 | LED red | Vf~2.0V | 5mm | 1 | A | COLON_A1 |  |
| LED1 | LED red | Vf~2.0V | 5mm | 2 | K | COLON_K |  |
| LED2 | LED red | Vf~2.0V | 5mm | 1 | A | COLON_A2 |  |
| LED2 | LED red | Vf~2.0V | 5mm | 2 | K | COLON_K |  |
| J1 | DC jack / terminal | 9-12V in | 2-pin | 1 | + | VIN |  |
| J1 | DC jack / terminal | 9-12V in | 2-pin | 2 | - | GND |  |
| D1 | 1N4007 | - | DO-41 | 1 | A | VIN | reverse-polarity protection |
| D1 | 1N4007 | - | DO-41 | 2 | K | VIN2 |  |
| C_IN1 | cap ceramic/film | 0.33uF | radial | 1 | - | VIN2 |  |
| C_IN1 | cap ceramic/film | 0.33uF | radial | 2 | - | GND |  |
| C_IN2 | cap electrolytic | 100uF | radial | 1 | + | VIN2 |  |
| C_IN2 | cap electrolytic | 100uF | radial | 2 | - | GND |  |
| C_OUT1 | cap ceramic | 100nF | radial | 1 | - | VCC |  |
| C_OUT1 | cap ceramic | 100nF | radial | 2 | - | GND |  |
| C_OUT2 | cap electrolytic | 100uF | radial | 1 | + | VCC |  |
| C_OUT2 | cap electrolytic | 100uF | radial | 2 | - | GND |  |
| C_BULK | cap electrolytic | 470uF | radial | 1 | + | VCC |  |
| C_BULK | cap electrolytic | 470uF | radial | 2 | - | GND |  |
| C_BYP1 | cap ceramic | 100nF | radial | 1 | - | VCC | at U1 VDD |
| C_BYP1 | cap ceramic | 100nF | radial | 2 | - | GND | at U1 VSS |
| C_BYP2 | cap ceramic | 100nF | radial | 1 | - | VCC | at U2 VDD |
| C_BYP2 | cap ceramic | 100nF | radial | 2 | - | GND | at U2 VSS |
| C_BYP3 | cap ceramic | 100nF | radial | 1 | - | VCC | at U3 VDD |
| C_BYP3 | cap ceramic | 100nF | radial | 2 | - | GND | at U3 VSS |
| C_BYP4 | cap ceramic | 100nF | radial | 1 | - | VCC | at U4 VDD |
| C_BYP4 | cap ceramic | 100nF | radial | 2 | - | GND | at U4 VSS |
| C_BYP5 | cap ceramic | 100nF | radial | 1 | - | VCC | at U5 VDD |
| C_BYP5 | cap ceramic | 100nF | radial | 2 | - | GND | at U5 VSS |
| C_BYP6 | cap ceramic | 100nF | radial | 1 | - | VCC | at U6 VDD |
| C_BYP6 | cap ceramic | 100nF | radial | 2 | - | GND | at U6 VSS |
| C_BYP7 | cap ceramic | 100nF | radial | 1 | - | VCC | at U7 VDD |
| C_BYP7 | cap ceramic | 100nF | radial | 2 | - | GND | at U7 VSS |
| C_BYP8 | cap ceramic | 100nF | radial | 1 | - | VCC | at U8 VDD |
| C_BYP8 | cap ceramic | 100nF | radial | 2 | - | GND | at U8 VSS |
| C_BYP9 | cap ceramic | 100nF | radial | 1 | - | VCC | at U9 VDD |
| C_BYP9 | cap ceramic | 100nF | radial | 2 | - | GND | at U9 VSS |
| C_BYP10 | cap ceramic | 100nF | radial | 1 | - | VCC | at U10 VDD |
| C_BYP10 | cap ceramic | 100nF | radial | 2 | - | GND | at U10 VSS |
| C_BYP11 | cap ceramic | 100nF | radial | 1 | - | VCC | at U11 VDD |
| C_BYP11 | cap ceramic | 100nF | radial | 2 | - | GND | at U11 VSS |
| C_BYP12 | cap ceramic | 100nF | radial | 1 | - | VCC | at U12 VDD |
| C_BYP12 | cap ceramic | 100nF | radial | 2 | - | GND | at U12 VSS |
| C_BYP13 | cap ceramic | 100nF | radial | 1 | - | VCC | at U13 VDD |
| C_BYP13 | cap ceramic | 100nF | radial | 2 | - | GND | at U13 VSS |
| C_BYP14 | cap ceramic | 100nF | radial | 1 | - | VCC | at U14 VDD |
| C_BYP14 | cap ceramic | 100nF | radial | 2 | - | GND | at U14 VSS |
| C_BYP15 | cap ceramic | 100nF | radial | 1 | - | VCC | at U15 VDD |
| C_BYP15 | cap ceramic | 100nF | radial | 2 | - | GND | at U15 VSS |

### 4-3) Культура нот

| Сеть | описание |
|---|---|
| BTN_HOUR | debounced HOUR+ pulse |
| BTN_HOUR_n | raw HOUR+ node |
| BTN_MIN | debounced MIN+ pulse |
| BTN_MIN_n | raw MIN+ node |
| BTN_MSTRST | debounced master-reset pulse |
| BTN_MSTRST_n | raw MASTER RESET node |
| BTN_SECRST | debounced seconds-zero pulse |
| BTN_SECRST_n | raw SEC RESET node |
| BTN_SET | debounced SET pulse (active HIGH) |
| BTN_SET_n | raw SET node (pull-up + cap, LOW while pressed) |
| CLK1HZ | exact 1Hz, first rising edge t=1.000s after reset release |
| CLK2HZ | U1 Q14 = 2Hz |
| CLK2HZ_INV | inverted Q14 (U15/4) = clock of divide-by-2 FF |
| CLK_HU | D6_MT OR HOUR_GATE -> HU clock |
| CLK_MU | D6_ST OR MIN_GATE -> MU clock |
| CLK_SEC | CLK1HZ gated by nSET_MODE -> SU clock |
| COLON_A1 | LED1 anode via 1k |
| COLON_A2 | LED2 anode via 1k |
| COLON_B | Q1 base via 10k |
| COLON_K | colon LED cathodes = Q1 collector |
| C_HU | HU carry -> HT clock |
| C_MU | MU carry -> MT clock |
| C_SU | SU carry (1/10 Hz) -> ST clock |
| D24 | hour = 24 decode (HT2 AND HU4); reset pulse |
| D6_MT | minutes-tens = 6 decode (e.f.g); reset+carry pulse |
| D6_ST | seconds-tens = 6 decode (e.f.g); reset+carry pulse |
| DSP_HT_A | HT segment a (display side of 470R) |
| DSP_HT_B | HT segment b (display side of 470R) |
| DSP_HT_C | HT segment c (display side of 470R) |
| DSP_HT_D | HT segment d (display side of 470R) |
| DSP_HT_E | HT segment e (display side of 470R) |
| DSP_HT_F | HT segment f (display side of 470R) |
| DSP_HT_G | HT segment g (display side of 470R) |
| DSP_HU_A | HU segment a (display side of 470R) |
| DSP_HU_B | HU segment b (display side of 470R) |
| DSP_HU_C | HU segment c (display side of 470R) |
| DSP_HU_D | HU segment d (display side of 470R) |
| DSP_HU_E | HU segment e (display side of 470R) |
| DSP_HU_F | HU segment f (display side of 470R) |
| DSP_HU_G | HU segment g (display side of 470R) |
| DSP_MT_A | MT segment a (display side of 470R) |
| DSP_MT_B | MT segment b (display side of 470R) |
| DSP_MT_C | MT segment c (display side of 470R) |
| DSP_MT_D | MT segment d (display side of 470R) |
| DSP_MT_E | MT segment e (display side of 470R) |
| DSP_MT_F | MT segment f (display side of 470R) |
| DSP_MT_G | MT segment g (display side of 470R) |
| DSP_MU_A | MU segment a (display side of 470R) |
| DSP_MU_B | MU segment b (display side of 470R) |
| DSP_MU_C | MU segment c (display side of 470R) |
| DSP_MU_D | MU segment d (display side of 470R) |
| DSP_MU_E | MU segment e (display side of 470R) |
| DSP_MU_F | MU segment f (display side of 470R) |
| DSP_MU_G | MU segment g (display side of 470R) |
| DSP_ST_A | ST segment a (display side of 470R) |
| DSP_ST_B | ST segment b (display side of 470R) |
| DSP_ST_C | ST segment c (display side of 470R) |
| DSP_ST_D | ST segment d (display side of 470R) |
| DSP_ST_E | ST segment e (display side of 470R) |
| DSP_ST_F | ST segment f (display side of 470R) |
| DSP_ST_G | ST segment g (display side of 470R) |
| DSP_SU_A | SU segment a (display side of 470R) |
| DSP_SU_B | SU segment b (display side of 470R) |
| DSP_SU_C | SU segment c (display side of 470R) |
| DSP_SU_D | SU segment d (display side of 470R) |
| DSP_SU_E | SU segment e (display side of 470R) |
| DSP_SU_F | SU segment f (display side of 470R) |
| DSP_SU_G | SU segment g (display side of 470R) |
| FF1_D | U2 Q1/ tied to D1 (toggle) |
| FF2_D | U2 Q2/ tied to D2 (toggle) |
| GND | 0V common ground |
| HOUR_GATE | BTN_HOUR AND SET_MODE |
| HT2 | HT = 2 decode |
| HT_AD | HT a AND d |
| HU4 | HU = 4 decode |
| HU_CF | HU c AND f |
| MIN_GATE | BTN_MIN AND SET_MODE |
| MT_EF | MT e AND f |
| NC | not connected |
| OSC_FB | U1 pin 10 to Rs (osc feedback) |
| POR_N | power-on reset RC node (LOW at power-up) |
| POR_RST | POR pulse active HIGH ~0.87s |
| RST_GLOBAL | POR OR master reset; resets divider, FFs, SU, MU |
| RST_HOURS | RST_GLOBAL OR D24 -> HU+HT reset |
| RST_MT | RST_GLOBAL OR D6_MT -> MT reset |
| RST_SEC | RST_GLOBAL OR BTN_SECRST -> SU reset |
| RST_ST | RST_SEC OR D6_ST -> ST reset |
| SEG_HT_A | HT segment a (IC pin) |
| SEG_HT_B | HT segment b (IC pin) |
| SEG_HT_C | HT segment c (IC pin) |
| SEG_HT_D | HT segment d (IC pin) |
| SEG_HT_E | HT segment e (IC pin) |
| SEG_HT_F | HT segment f (IC pin) |
| SEG_HT_G | HT segment g (IC pin) |
| SEG_HU_A | HU segment a (IC pin) |
| SEG_HU_B | HU segment b (IC pin) |
| SEG_HU_C | HU segment c (IC pin) |
| SEG_HU_D | HU segment d (IC pin) |
| SEG_HU_E | HU segment e (IC pin) |
| SEG_HU_F | HU segment f (IC pin) |
| SEG_HU_G | HU segment g (IC pin) |
| SEG_MT_A | MT segment a (IC pin) |
| SEG_MT_B | MT segment b (IC pin) |
| SEG_MT_C | MT segment c (IC pin) |
| SEG_MT_D | MT segment d (IC pin) |
| SEG_MT_E | MT segment e (IC pin) |
| SEG_MT_F | MT segment f (IC pin) |
| SEG_MT_G | MT segment g (IC pin) |
| SEG_MU_A | MU segment a (IC pin) |
| SEG_MU_B | MU segment b (IC pin) |
| SEG_MU_C | MU segment c (IC pin) |
| SEG_MU_D | MU segment d (IC pin) |
| SEG_MU_E | MU segment e (IC pin) |
| SEG_MU_F | MU segment f (IC pin) |
| SEG_MU_G | MU segment g (IC pin) |
| SEG_ST_A | ST segment a (IC pin) |
| SEG_ST_B | ST segment b (IC pin) |
| SEG_ST_C | ST segment c (IC pin) |
| SEG_ST_D | ST segment d (IC pin) |
| SEG_ST_E | ST segment e (IC pin) |
| SEG_ST_F | ST segment f (IC pin) |
| SEG_ST_G | ST segment g (IC pin) |
| SEG_SU_A | SU segment a (IC pin) |
| SEG_SU_B | SU segment b (IC pin) |
| SEG_SU_C | SU segment c (IC pin) |
| SEG_SU_D | SU segment d (IC pin) |
| SEG_SU_E | SU segment e (IC pin) |
| SEG_SU_F | SU segment f (IC pin) |
| SEG_SU_G | SU segment g (IC pin) |
| SET_MODE | 1 = set mode (U2 Q2) |
| ST_EF | ST e AND f |
| VCC | +5V regulated rail |
| VIN | raw 9-12V input at connector |
| VIN2 | after reverse-protection diode D1, regulator input |
| XTAL_A | crystal node A = U1 pin 11 (osc in) |
| XTAL_B | crystal node B = C2/Rc/Rs junction |
| nSET_MODE | inverted SET_MODE |

---

## 5) Логическая таблица счетчиков

| группа | один | Десятки | Общий модуль | Сбросить декодирование | чистый сброс | Источник Кэрри в следующей группе |
|---|---|---|---|---|---|---|
| секунды | У3 МОД-10 натуральный | U4 MOD-6 со сбросом через 6 | 60 | D6_ST = e·f·g | RST_ST = RST_SEC + D6_ST | D6_ST (импульсный сброс = перенос) |
| минуты | У5 МОД-10 натуральный | U6 MOD-6 со сбросом в 6 | 60 | D6_MT = e·f·g | RST_MT = RST_GLOBAL + D6_MT | D6_MT |
| час | Условный У7 МОД-10 | U8 только 0/1/2 | 24 | D24 = HT2·HU4 | RST_HOURS = RST_GLOBAL + D24 | — (последняя группа) |

Поведение ребер:

| прохождение | Входной фронт тактовой частоты | эффект | Выполнять |
|---|---|---|---|
| SU 9→0 | CLK1HZ ↑ | SU=0 | C_SU ↑ (U4 +1) |
| ST 5→6 | C_SU ↑ | Временное ST=6 → D6_ST=1 → Сброс → ST=0 | D6_ST ↑ (U5 +1) |
| MU 9→0 | CLK_MU ↑ | MU=0 | C_MU ↑ (U6 +1) |
| MT 5→6 | C_MU ↑ | MT=6 временно → сброс → 0 | D6_MT ↑ (U7 +1) |
| HU 9→0 (HT<2) | CLK_HU ↑ | HU=0 | C_HU ↑ (U8 +1) |
| ХУ 3→4 с ХТ=2 | CLK_HU ↑ | HU=4 временно → D24=1 → сброс HU,HT → 00 | — |

Примечание о промежуточных состояниях: состояние «6» соответствует десяткам, а «24» — всего лишь нескольким сотням наносекунд за такт (Длительность импульса сброса, Раздел 7). Поскольку CD4026 представляет собой счетчик **Джонсона**, каждый проход меняет только один внутренний бит, а на пути к целевому состоянию используются декодирования **монотонные** (анализ сбоев в разделе 3.7).

---

## 6) Таблица корректности декодирования + логические уравнения + количество вентилей

Модель сегментов CD4026 (даташит):

| цифра | a | b | c | d | e | f | g | e·f·g | a·d·g | c·f·g |
|---|---|---|---|---|---|---|---|---|---|---|
| 0 | 1 | 1 | 1 | 1 | 1 | 1 | 0 | 0 | 0 | 0 |
| 1 | 0 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 2 | 1 | 1 | 0 | 1 | 1 | 0 | 1 | 0 | **1** | 0 |
| 3 | 1 | 1 | 1 | 1 | 0 | 0 | 1 | 0 | 0 | 0 |
| 4 | 0 | 1 | 1 | 0 | 0 | 1 | 1 | 0 | 0 | **1** |
| 5 | 1 | 0 | 1 | 1 | 0 | 1 | 1 | 0 | 0 | 0 |
| 6 | 1 | 0 | 1 | 1 | 1 | 1 | 1 | **1** | 0 | 0 |
| 7 | 1 | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| 8 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| 9 | 1 | 1 | 1 | 1 | 0 | 1 | 1 | 0 | 1 | 1 |

**почему существует уникальность (анализ доступности):**
- `e·f·g` верно для цифр 6 и 8; Но десятичные значения секунд/минут никогда не достигают 8 (сбрасывается на 6) → уникально в достижимом наборе {0..6}.
- `a·d·g` истинно для {2,6,8,9}; Часы Дехагана видят только {0,1,2} → уникальные.
- `c·f·g` истинно для {4,8,9}; Часы видят {0..4} только тогда, когда декада равна 2 (они сбрасываются в 4); Когда Дехаган≠2, HT2=0 и D24 остается выключенным → уникальный.
Эта уникальность в `sim/verify.js` проверяется как утверждение во всех доступных состояниях.

**Уравнения и назначение вентилей (точное число выводов):**

| уравнение | вентили | Вход → Выходные контакты |
|---|---|---|
| ST_EF = SEG_ST_E·SEG_ST_F | U9/1 | 1,2→3 |
| D6_ST = ST_EF·SEG_ST_G | U9/2 | 5,6→4 |
| MT_EF = SEG_MT_E·SEG_MT_F | U9/3 | 8,9→10 |
| D6_MT = MT_EF·SEG_MT_G | U9/4 | 12,13→11 |
| HT_AD = SEG_HT_A·SEG_HT_D | U10/1 | 1,2→3 |
| HT2 = HT_AD·SEG_HT_G | U10/2 | 5,6→4 |
| HU_CF = SEG_HU_C·SEG_HU_F | U10/3 | 8,9→10 |
| HU4 = HU_CF·SEG_HU_G | U10/4 | 12,13→11 |
| D24 = HT2·HU4 | U11/1 | 1,2→3 |
| CLK_SEC = CLK1HZ·nSET_MODE | U11/2 | 5,6→4 |
| HOUR_GATE = BTN_HOUR·SET_MODE | U11/3 | 8,9→10 |
| MIN_GATE = BTN_MIN·SET_MODE | U11/4 | 12,13→11 |
| RST_SEC = RST_GLOBAL+BTN_SECRST | U12/1 | 1,2→3 |
| RST_HOURS = RST_GLOBAL+D24 | U12/2 | 5,6→4 |
| RST_ST = RST_SEC+D6_ST | U12/3 | 8,9→10 |
| RST_MT = RST_GLOBAL+D6_MT | U12/4 | 12,13→11 |
| RST_GLOBAL = POR_RST+BTN_MSTRST | U13/1 | 1,2→3 |
| CLK_MU = D6_ST+MIN_GATE | U13/2 | 5,6→4 |
| CLK_HU = D6_MT+HOUR_GATE | U13/3 | 8,9→10 |
| (не используется) | U13/4 | 12,13→11 (Входы GND) |
| BTN_SET = /BTN_SET_n | U14/1 | 1,2→3 |
| BTN_HOUR = /BTN_HOUR_n | U14/2 | 5,6→4 |
| BTN_MIN = /BTN_MIN_n | U14/3 | 8,9→10 |
| BTN_SECRST = /BTN_SECRST_n | U14/4 | 12,13→11 |
| BTN_MSTRST = /BTN_MSTRST_n | U15/1 | 1,2→3 |
| nSET_MODE = /SET_MODE | U15/2 | 5,6→4 |
| POR_RST = /POR_N | U15/3 | 8,9→10 |
| CLK2HZ_INV = /CLK2HZ | U15/4 | 12,13→11 |

Источники сегментных сигналов: SEG_ST_E=U4.11, SEG_ST_F=U4.6, SEG_ST_G=U4.7; SEG_MT_E=U6.11, SEG_MT_F=U6.6, SEG_MT_G=U6.7; SEG_HT_A=U8.10, SEG_HT_D=U8.9, SEG_HT_G=U8.7; SEG_HU_C=U7.13, SEG_HU_F=U7.6, SEG_HU_G=U7.7.

**Количество шлюзов:** И = 12 (3x CD4081 полностью загружены); ИЛИ = 7 использований + 1 резерв (2x CD4071); NAND Schmitt = 8 (2x CD4093 полностью загружены). Ни один выход затвора не подключен к другому выходу затвора; Все сложения выполняются с помощью ИЛИ (не проводного ИЛИ).

---

## 7) Схема переноса и сброса + анализ ширины импульса и общая задержка

### 7-1) Прямые карри
C_SU (U3.5)→U4.1, C_MU (U5.5)→U6.1, C_HU (U7.5)→U8.1. Это собственный выход CARRY CD4026: прямоугольный сигнал с тактовой частотой ÷10 и нарастающим фронтом ** точно на переходе 9→0**. Ширина высокого уровня = 5 входных тактовых импульсов (для C_SU: пять секунд) ≫ не менее 220 нс. Никаких лишних вентилей на пути → никаких глюков.

### 2-7) Импульс самозапуска = Карри (MOD-6 и MOD-24)
Цепочка D6_ST: достижение 6 → e,f,g=1 → D6_ST ↑ → две ветви:
- Ветвь сброса: U12/3 (ИЛИ) → RST_ST → U4.15
- Ветка переноса: U13/2 (OR) → CLK_MU → U5.1

Ширина импульса на узле D6_ST (= ширина, видимая часами U5, поскольку ИЛИ дает равную задержку для обоих фронтов):
`W_carry = t_OR(rise) + t_RESET→DECODE + 2·t_AND(fall)`
- typ @5V: 125 + 300 + 2×125 = **675 ns**
- макс (самый медленный угол): 250 + 600 + 2x250 = **1350 нс**
- Быстрый угол (задержки ≈0,4×тип., консервативная оценка, поскольку в таблице данных не указан минимум): ≈270 нс

Длительность импульса сброса на выводе U4.15: `W_reset = t_RESET→DECODE + 2·t_AND(fall)` = тип. **550 нс**, макс. 1100 нс, быстрый угол ≈220 нс.

В таблице данных CD4026 гарантированный минимум при 5 В: тактовая частота ≥ **220 нс**, сброс ≥ **120 нс** (максимальный столбец таблицы переменного тока = гарантированный приемлемый минимум). Маржа: тип перенос 675/220 ≈ 3,1×; типичный сброс 550/120 ≈ 4,6×; Даже расчетный быстрый повентилей 270≥220 и 220≥120. **нет необходимости в одноразовом использовании**; Однако, если фактическая плата снижает запас при быстром повентилейе/высокой температуре, допустимая альтернатива: CD4538 как моностабильный с шириной пути переноса 1 мкс (нет в спецификации, потому что это не требуется; объявленный и поддерживаемый метод).

D24: `W = t_OR + t_RESET→DECODE + 3·t_AND` = тип. 125+300+375 = **800 нс** (макс. 1600). Это только сброс (на следующую группу не переносит).

### 3-7) Анализ сбоев и сброс/совместное использование переноса
- разветвление узла D6_ST составляет только **вход** два вентиля (высокий импеданс) → нет конфликтов.
- U5 считает D6_ST по нарастающему фронту ****; Задний фронт (после сброса U4) не влияет на U5 → ровно одно приращение.
- Сброс U4 отключает только сегмент g (6→0: меняется только g) → D6_ST переходит в монотонно низкий уровень; Второй импульс не генерируется.
- переход 5→6 включает только сегмент e (f,g уже 1) → D6_ST монотонно возрастает; Глюк раньше 6 невозможен.
- Переходы HT (1→2) и HU (3→4) меняют некоторые сегменты, но все изменения являются **сонаправленными** (растущими до достижения состояния декодирования) → И выходной сигнал становится высоким только тогда, когда последний сегмент насыщен; Ложного сбоя нет.
- Совместное использование RST_GLOBAL с путями переноса: RST_GLOBAL идет только к контактам **input** OR и RESET; Он не объединяется с переносом нигде, кроме как внутри OR, который является безопасной логической суммой.
- Разблокировка сброса при включении питания: U3/U5 отпускаются первыми; U4/U6/U7/U8 две последующие задержки ИЛИ (~250 нс). В этом окне нет тактового фронта (первый фронт CLK1HZ при t=1 с; C_SU на уровне сброса 1 фиксирован) → нулевой ложный счетчик.

---

## 8) Схема сброса при включении питания

Компоненты: R_POR=100k (VCC→POR_N), C_POR=10мкФ (POR_N→GND), D2=1N4148 (анод POR_N, катод VCC), инвертор Шмитта U15/3.
- Активный уровень: POR_RST **Активный HIGH**; RST_GLOBAL Активный ВЫСОКИЙ уровень.
- Продолжительность: `t = −RC·ln(1−V_T+/VCC) = −(100k·10µ)·ln(1−2.9/5) ≈ 0.87 s` (V_T+ Schmitt CD4093 @5 В ≈ 2,9 В тип., гистерезис ≈ 0,9 В).
- Путь стока: VCC падает при отключении питания; Как только проводящий диод D2 разряжает конденсатор на шину `VCC < POR_N − 0.6` → схема готовится к следующему включению через ~50 мс (тест цикла питания).
- Медленное линейное изменение подачи: RC=1 с ≫ время линейного изменения (например, 100 мс) → POR_N остается ниже порогового значения до тех пор, пока рельс не стабилизируется и после стабилизации не продолжится полный импульс; Неполный сброс не происходит.
- Этот импульс сбрасывает все счетчики + делители + триггеры в ноль (часть 2) → определенное начало 00:00:00.

---

## 9) Схема ключей и антидребезгов

Пять клавиш: SET, HOUR+, MIN+, SEC RESET, MASTER RESET. Каждый из них: подтягивание 100 кОм к VCC, конденсатор 1 мкФ к GND, переключатель к GND и инвертор Шмитта CD4093 (контакты в таблице в разделе 6).
- Нажатие: необработанный узел разряжается за несколько мкс → выход Шмитта дает чистый нарастающий фронт. Подпрыгивает при закрытии: конденсатор удерживает узел вниз; Перезарядка в открытые интервалы дребезга (<5 мс каждый) повышает только ≈0,25 В ≪ V_T−≈2,0 В → **множественная регистрация невозможна**.
- выпуск: заряд с τ=100k·1µ=100 мс; пересечение V_T+ за ≈87 мс; Свободный отскок каждый раз при быстром сбросе → чистый нижний край после последнего перерыва +87 мс.
- Ширина импульса = длительность давления + 87 мс ≫ минимальная тактовая частота CD4013/CD4026 (порядка нс).
- Поведение удержания: поскольку все потребители ориентированы на края, удержание = **one** приращение/одно переключение (не повторяется автоматически — необязательно по спецификации).
- НАСТРОЙКА: переключить FF2; В режиме SET секунды замирают (CLK_SEC=0), активны HOUR+/MIN+; В нормальном режиме HOUR+/MIN+ недействителен (выход AND=0) → **нет нарушений нормального счета**.
- СБРОС SEC: RST_SEC = RST_GLOBAL + BTN_SECRST → оба U3 и U4 (через RST_ST) устанавливаются на ноль.
- ГЛАВНЫЙ СБРОС: RST_GLOBAL → сбросить все + предустановку FF1 → чистый старт с первым фронтом в момент t = 1 с.
- Объявлено поведенческое замечание: в режиме SET, если минута переходит с 59 на 00 с MIN+, каскадный перенос D6_MT также +1 к часам (нормальное поведение цепочки счетчиков; четкое и без сбоев). Пользователь может изменить часы с помощью HOUR+.

---

## 10) Схема питания

```
 J1(9-12V) --D1 1N4007--> VIN2 -- U16.1 [7805] U16.3 --> VCC=5V
 VIN2: C_IN1 0,33u + C_IN2 100u к GND VCC: C_OUT1 100n + C_OUT2 100u + C_BULK 470u
 U16.2 = GND (вкладка также контакт 2) 15x C_BYP 100n, подключенный к VDD/VSS любой логической микросхемы
```
- Входные/выходные конденсаторы согласно паспорту 7805 (Cin≥0,33 мкм, Co≥0,1 мкм); Электролиты для гашения переходных процессов.
- Защита от обратной полярности: серия D1; В обратном соединении ток не течет.
- Перенапряжение: заявленный рабочий диапазон 9–12 В; Регулятор abs max составляет 35 В, но тепловые потери растут (пример 24 В в разделе 12) → для входа >12 В эта конструкция недействительна **без радиатора** (явно заявлено).
- Минимальный вход в разъем: `5 + 2(dropout) + 0.7(D1) = 7.7 V` → хороший запас до 9 В.
- Общая земля: одиночная звезда GND; Все конденсаторы и COM-мониторы подключены к одной и той же заземляющей пластине.

---

## 11) Полная спецификация

| # | Ref | Название произведения | Модель | количество | число | упаковка | Описание |
|---|---|---|---|---|---|---|---|
| 1 | U1 | 14-ступенчатый счетчик/делитель с генератором | CD4060B | - | 1 | DIP-16 | источник времени; Q14=2Гц |
| 2 | U2 | Двойной D-триггер | CD4013B | - | 1 | DIP-14 | FF1 разделить на 2; FF2 переключить режим SET |
| 3 | U3-U8 | Десятичный счетчик + 7-сегментный драйвер | CD4026B | - | 6 | DIP-16 | SU,ST,MU,MT,HU,HT |
| 4 | U9-U11 | Четыре двухвходовых вентиля И | CD4081B | - | 3 | DIP-14 | Декодирование 6/6/24 и тактовые вентили |
| 5 | U12-U13 | Четыре двухвходовых вентиля ИЛИ | CD4071B | - | 2 | DIP-14 | сумма сброса/переноса; Неиспользованные вентили U13 |
| 6 | U14-U15 | Четыре триггера Шмитта NAND | CD4093B | - | 2 | DIP-14 | антидребезгы выключателей, инверторов, ПОР |
| 7 | U16 | регулятор 5 вольт | MC7805/LM7805 | - | 1 | TO-220 | нет радиатора; P≈0,49 Вт макс. |
| 8 | Q1 | NPN-транзистор | 2N3904 | - | 1 | TO-92 | Прошивка драйвера двоеточия |
| 9 | DS1-DS6 | 7-сегментный дисплей с общим катодом | SC52-11EWA | Красный 0,52 дюйма | 6 | 10-pin | COM=3,8; a=7,b=6,c=4,d=2,e=1,f=9,g=10,DP=5 |
| 10 | Y1 | Хрустальные часы | 32.768kHz | CL=12.5pF | 1 | HC-49S | с C1=C2=18пФ и Cstray≈3,5пФ |
| 11 | R_SA..R_SUG | ограничивающее сопротивление сегмента | 470R | 0.25W | 42 | AXIAL | по одному номеру для каждого сегмента; I≈1,5 мА |
| 12 | R_CL1,R_CL2 | резистор светодиода двоеточия | 1k | 0.25W | 2 | AXIAL | I≈2,8 мА на светодиод |
| 13 | R_CB | Резистор выводы Q1 | 10k | 0.25W | 1 | AXIAL | ИБ≈0,43мА; Глубокая насыщенность |
| 14 | R_PU_SET..R_PU_MSTRST,R_POR | сопротивление подтягиванию | 100k | 0.25W | 6 | AXIAL | 5 ключей + схема POR |
| 15 | R_S | Кварцевый токоограничивающий резистор | 220k | 0.25W | 1 | AXIAL | Рис.13 Техническое описание CD4060 |
| 16 | R_C | Сопротивление смещения генератора | 10M | 0.25W | 1 | AXIAL | Рис.13 Техническое описание CD4060 |
| 17 | C1,C2 | Кристаллический нагрузочный конденсатор | 18pF | NP0 | 2 | RADIAL | CL=(18*18)/(36)+3.5=12.5pF |
| 18 | C_BTN_SET..C_BTN_MSTRST | Конденсатор ключевого отличия | 1uF | X7R | 5 | RADIAL | Со 100к и Шмиттом CD4093 |
| 19 | C_POR | Конденсатор сброса включается | 10uF | 16V | 1 | RADIAL | Импульс сброса ≈0,87 с |
| 20 | D2 | POR стоковый диод | 1N4148 | - | 1 | DO-35 | Анод=POR_N, Катод=VCC |
| 21 | D1 | Диод защиты от обратной полярности | 1N4007 | - | 1 | DO-41 | Серия с входом питания |
| 22 | C_IN1 | Входной конденсатор регулятора | 0.33uF | film/ceramic | 1 | RADIAL | По даташиту 7805 |
| 23 | C_IN2 | Входной электролитический конденсатор | 100uF | 25V | 1 | RADIAL | возле вывода 1 U16 |
| 24 | C_OUT1 | Выходной конденсатор регулятора | 100nF | ceramic | 1 | RADIAL | Стабилизация 7805 |
| 25 | C_OUT2 | Выходной электролитический конденсатор | 100uF | 16V | 1 | RADIAL | Рядом с 3-м выводом U16. |
| 26 | C_BULK | Плата накопительного конденсатора | 470uF | 16V | 1 | RADIAL | Предотвращение падения рельса при включении сегментов |
| 27 | C_BYP1..C_BYP15 | Развязывающий конденсатор каждой микросхемы | 100nF | ceramic | 15 | RADIAL | Подключается к VDD/VSS любой логической микросхемы. |
| 28 | SW_SET,SW_HOUR,SW_MIN,SW_SECRST,SW_MSTRST | тактовый ключ | SPST-NO | 6x6mm | 5 | 4-pin | SET / HOUR+ / MIN+ / SEC RESET / MASTER RESET |
| 29 | LED1,LED2 | Красный светодиод двоеточия | Vf≈2.0V | 5mm | 2 | LED | Мигает с частотой 1 Гц |
| 30 | J1 | Разъем питания | 9-12V DC | - | 1 | 2-pin | Разъем постоянного тока или винтовая клемма |

Сумма сопротивлений: 42+2+1+6+1+1 = **53**. Сумма конденсаторов: 18p×2 + 100n×16 (15 байпас + C_OUT1) + 0,33мк×1 + 1мк×5 + 10мк×1 + 100мк×2 + 470мк×1 = **28**.
Совместимые замены: CD4060B≡HEF4060B≡MC14060B; CD4026B≡HEF4026B; CD4013B≡HEF4013B; CD4081/4071/4093 ≡ HEF4081/4071/4093; 7805≡LM7805≡MC7805≡L7805CV (такая же распиновка TO-220: 1=ВХОД, 2=ЗЕМЛЯ, 3=ВЫХОД); Дисплей: любой десятиконтактный CC с таблицей распиновки (одобрено SC52-11EWA; SA52-11EWA **общий анод и не должен использоваться**).

---

## 12 расчетов (частота, ток, время, тепло)

**Частота:** 32768 = 2^15 Гц. Q14 = ÷2^14 = 2 Гц. ÷2 (FF1) = 1 Гц. Первый высокий фронт возникает ровно через 1000 с ** после отпускания POR** (т.е. t≈1,87 с от включения) (точное доказательство цикла). Долговременная ошибка = погрешность кристалла (типично ±20 ppm → ≈1,7 с/день).

** кристаллическая нагрузка: ** `CL = C1·C2/(C1+C2) + Cstray = 9p + 3.5p = 12.5p` → выберите кристалл с CL=12,5пФ; C1=C2=18пФ NP0. R_S=220k ограничитель привода; Смещение R_C=10M (рис.13).

**сегменты:** CD4026 @5V гарантирует IOH≥1,6мА при VO≥2,5В. Отображение Vf при 1,5 мА ≈ 1,8–1,9 В (кривая таблицы данных; тип. 2,0 В при 20 мА). от `I = (VO−Vf)/R = (2.5−1.9)/470 ≈ 1.3mA` до `(2.6−1.8)/470 ≈ 1.7mA` → 470 Ом безопасно и видимо (Iv мин 3000 мккд при 10 мА → ≈ 450 мккд при 1,5 мА). Худшая цифра «8»: 7x1,7 ≈ 12 мА на микросхему ≪ предел корпуса.

**Двоеточие:** `I_LED = (5−2.0−0.2)/1k ≈ 2.8mA` каждый светодиод; `IB = (5−0.7)/10k = 0.43mA`; принудительное β = 5,6/0,43 ≈ 13 ≪ hFE(мин)=100 → глубокое насыщение, VCE≈0,2 В.

**бюджет тока:** тип: 6 цифр × ~4,3 сегмента × 1,5мА ​​≈ 39мА + двоеточие 5,6мА + логика <1мА ≈ **45мА**. худший («88:88:88» + двоеточие): 42x1,7+5,6+1 ≈ **78мА**.

Температура **7805 (RθJA=65°C/Вт без радиатора):**
- @12V: `P=(12−0.7−5)×0.078 = 0.49W → ΔT≈32°C → Tj≈57°C` ≪ 150°C ✔
- @9V: `P=(9−0.7−5)×0.078 = 0.26W → ΔT≈17°C` ✔
- Пример выхода за пределы диапазона при 24 В: `P=(24−0.7−5)×0.078=1.43W → ΔT≈93°C → Tj≈118°C` — около предела; Поэтому заявлен рабочий диапазон 9-12 В.

**Время:** Таблица раздела 7 (импульсы 675/550/800 нс тип. против 220/120 нс минимум). Дебанс: задержка 87 мс, POR: 0,87 с. Задержка прямого переноса: только собственный t_CARRY микросхемы (тип 250 нс), который является внутренним чистым фронтом.

---

## 13) Ключевые формы сигналов

(интерактивная версия в `visuals/circuit_lab.html`)

```
t(s):        0(reset release) 0.25  0.5   0.75  1.0   1.5   2.0
CLK2HZ(Q14): ____/‾‾‾\____/‾‾‾\____/‾‾‾\____        2Hz
CLK2HZ_INV : ‾‾‾‾\____/‾‾‾\____/‾‾‾\____/‾‾ Инверсия
CLK1HZ : ‾‾‾‾‾‾‾‾‾\_________/‾‾‾‾‾\______ Первый ↑ ровно 1,0 с
C_SU : (после 10 ребер) ↑ при переходе 9 → 0, квадрат 0,1 Гц
D6_ST : ____/‾(675нс тип.)\____ в момент 59→60; И сброс U4, и часы U5.
RST_GLOBAL : ‾‾‾‾‾‾‾‾‾‾‾‾‾\_______ (0,87 с с момента включения)
BTN_SET_n : ‾‾‾\_(сжатый)_/‾‾‾ с аналоговым отскоком; BTN_SET = чистый импульс + последовательность 87 мс
Двоеточие: вкл/выкл с частотой 1 Гц (полупериод 0,5 с)
```

---

## 14) Построение на плате (лакированная проволока, точка в точку)

Ссылка на сборку: **[physical_wiring.html](../visuals/physical_wiring.html)** и двенадцатистраничный PDF-файл:

1. Реальное расположение 115 штук физическими размерами на плате примерно 270 х 183 мм; Микросхемы припаиваются к патронам, кристаллам/светодиодам/конденсаторам с загнутыми выводами, SMD-деталям (CD4060) и припаиваются лакированной проволокой.
2. Сначала две линии +5 В и две линии GND рисуются оголенным проводом; Питающие контакты и байпасные конденсаторы припаяны непосредственно к шине.
3. Размерность 253 лакированных проводов по точкам, ровно в порядке 391 шага схемы; Каждый провод имеет номер «от вывода → до вывода» и длину отреза. Никакие два провода не перекрываются, и благодаря изолирующему лаку можно безопасно пересекать другой провод перпендикулярно.
4. В конце каждого раздела проводится определенный тест (5 вольт на шине → мигание двоеточия → подсчет цифр); Не закрывайте следующий раздел до тех пор, пока тест не провалится.
5. Если вы работаете со стороны пайки, кнопка «Обратный просмотр» отразит схему, так что опоры будут именно такими, как вы видите.

---

## 15) Контрольный список итогового теста

| # | сценарий | ожидающий | Метод наблюдения |
|---|---|---|---|
| 1 | зажечься | 00:00:00, затем первый тик через 1,0 с. | Прицел CLK1HZ + дисплей |
| 2 | 00:00:00→00:00:10 | Непрерывный счет без скачков. | Дисплей + анализатор |
| 3 | 00:00:58→00:01:02 | Прохождение 59 → 00 минут +1, 00 секунд | анализатор на D6_ST/CLK_MU |
| 4 | 00:59:58→01:00:02 | D6_MT один импульс; +1 час | analyzer |
| 5 | 23:59:58→00:00:02 | D24 один импульс; все ноль | analyzer |
| 6 | УСТАНОВИТЬ, затем МИН+ x3, ЧАС+ x2 | Меняйте только минуты/часы; ледяные секунды | Отображать |
| 7 | Одновременное нажатие HOUR+ и MIN+ в SET | оба увеличиваются один раз; Никаких помех | analyzer |
| 8 | Удерживайте МИН+ | Только +1 | Отображать |
| 9 | СБРОС SEC во время подсчета | 00 секунд, минут/часов без изменений | Отображать |
| 10 | МАСТЕР-СБРОС во время счета | 00:00:00 и чистый старт | analyzer RST_GLOBAL |
| 11 | выключение и включение питания (выкл. <100 мс, затем вкл.) | Полный POR снова | Область действия POR_N |
| 12 | медленная рампа подачи (100 мс) | Сброс до тех пор, пока стабильность рельса не сохранится. | Совок |
| 13 | Отскок клавиш (идеальная симуляция переключателя + реальный тест) | Чистый пульс | BTN сырой и вне области видимости |
| 14 | 25-часовое представление | 90061 секунда без потерь/дополнительного переноса | Сравнить со ссылкой (то же, что иverify.js) |
| 15 | двоеточие | Мигание с частотой 1 Гц, равное полупериоду | Область действия COLON_K |
| 16 | общий ток | ≤80mA worst | Серия амперметров с источником |

Статус: строки 1-10 и 14 логически проверены в JS; **Все строки на реальной доске еще не выполнены** (раздел 0).

---

## 16) Анализ ошибок (причина/следствие/обнаружение/исправление)

| ошибка | эффект | диагноз | исправить |
|---|---|---|---|
| Неправильная распиновка (например, 7805 или 2N3904) | Неисправность/Повреждение | Сравнение с даташитом производителя. | Таблица раздела 4 только из официального даташита |
| Сброс полярности перепутан | Счетчик не сбрасывается или всегда сбрасывается | ПОР-тест | Все сбросы отмечены как Active HIGH. |
| Неправильный фронт часов | Половинный/двойной счет | analyzer | CD4013/CD4026 верхний край; БЛОКИРОВАТЬ=0 |
| Неполное деление (Q14 без ÷2) | 2 Гц → двойная быстрая тактовая частота | Частотомер | FF1 + инвертор U15/4 |
| И/ИЛИ сдвиг | Декодирование всегда 0/1 | Таблица точности | Раздел 6 |
| MOD-6 неправильный (сброс через 5 или 7) | 50 или 70 минут | Граничный тест | Декодируйте e·f·g однозначно на {0..6} |
| МОД-24 неправильный | Показать 24 часа | Тест 23:59:59 | D24=HT2·HU4 |
| Короткий перенос (<220 нс) | Недостающий прирост | Диапазон ширины импульса | расчет раздела 7; Резервный CD4538 |
| Неверный сброс (импульс <120 нс) | Неполный сброс | Совок | одинаковый |
| Неопределенный POR | Случайный старт | Тест рампы/цикла | RC=1 с + Шмитт + разрядный диод |
| Плавающий вход | Случайное поведение/потребление | Проверка списка соединений | Все входы закрыты; не используется → GND |
| Перегрузка выхода CMOS | Снижение озвучки/разминка | Расчет расхода | 470 Ом → ≤1,7 мА/сегмент |
| LED overcurrent | Горящий светодиод | Рассчитать | 1 тысяча толстой кишки, 470 сегментов |
| SET помехи часам | Дополнительные секунды в настройке | analyzer | Гейт CLK_SEC с nSET_MODE |
| Задержка вентилей при общем сбросе | Глюк/двойной счет | Анализ раздела 7-3 | Джонсон + монотонное декодирование |
| Запустить кристалл | Остановить источник времени | Область действия XTAL_A | R_C/R_S согласно фиг.13; Правильный CL |
| Авария рельса при включении сегментов | ложный сброс | Область действия VCC | C_BULK 470 мкм + байпас для каждой микросхемы |
| **CD4518+CD4511 (метод отклонен)** | Сбой асинхронного декодирования на переходе 7→8 (два бита одновременно) | Анализ перекоса | **отклонено**; Замена: Джонсон CD4026 |
| **диодная логика для суммирования сброса/переноса (отклонено) ** | падение напряжения + полярность в зависимости от направления диода; Слабый уровень HIGH для CMOS | Расчет ВОХ | **отклонено**; Суммирование только с помощью OR (CD4071) |
| ИЛИ выходов | конфликт | инспекция | запрещенный; Все комбинации являются вентилями ИЛИ. |

---

## Вложение: Доставленные файлы

| файл | содержание |
|---|---|
| `netlist/netlist.csv` | 484 пин → сеть (единственная ссылка для изготовления) |
| `netlist/nets.csv` | Культура 137 нот |
| `netlist/bom.csv` | Спецификация согласно схеме |
| `visuals/physical_wiring.html` + PDF | Физическая схема поточечного строительства (доска + лакированная проволока) с 391 шагом |
| `netlist/gen_netlist.py` | Источник производственного подразделения + проверки работоспособности |
| `sim/verify.js` | 25-часовая проверка логики + лимиты + установка/сброс |
| `sim/divider_check.js` | Доказательство фазы/частоты временной развертки |
| `visuals/circuit_lab.html` | Полная интерактивная схема + сетевая живая модель + форма сигнала |
| `research/` | Официальные даташиты + рендеры проверочных страниц |

Источники технических описаний: TI CD4060B (SCHS049C), TI CD4026B, TI CD4013B, TI CD4081B/CD4071B/CD4093B, ON Semi MC7800 (mc7800-d), Kingbright SC52-11EWA (DSAC0696).

</div>
