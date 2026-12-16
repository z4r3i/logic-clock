<div dir="ltr">

> 🌐 **Language:** [English](README.md) · [Русский](README.ru.md) · [فارسی](README.fa.md)

# All-Discrete Transistor Clock

**fully discrete** version of 24-hour digital clock — **no IC**, no microcontroller,
No Arduino, no FPGA, no programming. All logic (oscillators, dividers, counters,
7 segment decoder, drivers) is made with **2N3904** transistor, **1N4148** diode, resistor and capacitor.

> This project is made separately from the CMOS version (`digital-clock`) to show the construction of a watch
> **How hard is all-transistor and is it worth it or not**.

---

## Short answer: Is it worth it?

| purpose | verdict |
|---|---|
| **practical and reliable watch** | ❌ **Not worth it** — 12x the parts, 10x the build time, 4x the cost, 2x the consumption, and **same accuracy** |
| **educational/artistic project** | ✅ **worth** — deep understanding of bistable, steering, DTL, diode matrix, race and reset |

**Low-risk path:** First make the CMOS version; Then only ** a ** digit cell (~20 transistors) and a step
Test the division on the board; If you enjoy it, spread the word.

---

## quick view

| file | content |
|---|---|
| [visuals/assessment.html](visuals/assessment.html) | **Hardness/Value Check Interactive Dashboard** — CMOS/Transistor Comparison, Parts Count per Block, Circuit Cells, Verification Status |
| [docs/design_en.md](docs/design_en.md) | Complete design document with calculations (bias, steering, speed, fan-out, power) + value judgment |
| [netlist/netlist.csv](netlist/netlist.csv) | Pin-by-pin netlist (3079 rows) with exact numbers of TO-92 pins |
| [netlist/bom.csv](netlist/bom.csv) | Parts list with exact count |
| [sim/verify.js](sim/verify.js) | Behavioral simulation of logic (25 hours + boundary tests) |

To open the dashboard: Open the `visuals/assessment.html` file in a browser (offline, no dependencies).

---

## Key numbers (calculated from netlist)

| quantity | amount |
|---|---|
| Whole parts | **1430** |
| 2N3904 transistor | **169** |
| 1N4148 diode | **496** |
| Resistor / capacitor | 644 / 106 |
| solder points (pins) | **3079** |
| Wiring nets | 561 |
| power | ~1.2–1.5W (USB 5V) |
| construction time (estimate) | 100-200 hours |

Versus the CMOS version: 115 bits, 484 pins, 137 nets, 10-20 hours, ~$20.

---

## Folder structure

```
transistor-clock/
├── README.md → this file
├── .gitignore
├── docs/
│ └── design_fa.md ← design document + calculations + value judgment (Persian RTL)
├── netlist/
│ ├── gen_netlist.py ← Netlist generator (the only source of pin→net truth)
│ ├── netlist.csv ← 3079 rows of pins with the exact pin number
│ ├── nets.csv ← description of 561 nets
│ └── bom.csv → parts list with exact count
├── sim/
│ └── verify.js ← Behavioral simulation of logic (25 hours)
├── visuals/
│ ├── gen_assessment.py → dashboard generator from netlist
│ └── assessment.html → Difficulty/Value Interactive Dashboard
└── research/ ← official datasheets (ignored in git)
    ├── 2n3904.pdf / .txt / .png
    ├── 1n4148.pdf / .txt / .png
    └── 1n47xx_zener.pdf / .txt / .png
```

---

## Performance and reproduction

```bash
# Logic simulation (25 hours + limits + SET/reset)
node sim/verify.js

# Reproduction of netlist + BOM (with coverage assertions)
python netlist/gen_netlist.py

# Reproduce HTML dashboard from netlist
python visuals/gen_assessment.py
```

The output of `verify.js` should reach `ALL LOGIC VERIFICATION PASSED`.
The output of `gen_netlist.py` must reach `SANITY OK` (unique pin, no floating net, no wire-OR).

---

## Verification Status (Honest)

| section | status |
|---|---|
| Logic counters, segment equations, pinout | ✅ Confirmed (simulation + datasheet) |
| Analog TFF cell, Pierce, Schmitt, race reset oscillator | ⚠️ **requires SPICE + benchtest — not declared verified** |
| The entire circuit is on hardware | ❌ Not built/tested yet |

The behavioral simulator caught and corrected three real errors in the segment equations
(Seminars `f` and `g` for digits 6/7, and the segment `b` decimals of the hour which should always be on).

---

## Datasheet sources (manufacturer's official)

- **2N3904**: ON Semi 2N3903/D Rev.9 (Aug 2021) — Pinout TO-92 CASE 29 STYLE 1: `1=E, 2=B, 3=C`
- **1N4148**: ON Semi 1N914/D — cathode = black bar
- **zener 1N47xx**: Vishay 85816 Rev.2.7 (Nov 2024)

`research/` folder is ignored due to size and copyright in git;
The extracted `.txt`/`.png` files are for local reference only.

</div>
