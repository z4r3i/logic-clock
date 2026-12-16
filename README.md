<div dir="ltr">

> 🌐 **Language:** [English](README.md) · [Русский](README.ru.md) · [فارسی](README.fa.md)

# 24-hour full hardware digital clock

Digital clock **Fully hardware** — without any microcontroller, software or FPGA.
Time base: crystal 32.768 kHz → CD4060B (divide by 2¹⁴) → CD4013B (divide by 2) → **1 Hz exact**.
Count and Display: Six CD4026Bs as MOD-60 / MOD-60 / MOD-24 on six 7-segment common cathode displays, with 1 Hz Colon flashing.
Power supply: 9-12 V DC input → 7805 regulator → 5 V.

**137 nets (136 wireable + NC) · 484 pins · 115 components · 16 IC** — All connections with exact pin number in [netlist](netlist/netlist.csv) and [net descriptions](netlist/nets.csv).

---

## quick view

| Page | explanation |
|---|---|
| [Project profile](https://z4r3i.github.io/logic-clock/index.html) | Home page for GitHub Pages |
| [Combined schematic and simulator laboratory](https://z4r3i.github.io/logic-clock/visuals/circuit_lab.html) | All Live Parts and pins, I/O, Release Microstep, Event Review, Waveform and Training Scenarios; **net-oriented logic model** (from netlist), not SPICE |
| [Beginner's construction and wiring guide](https://z4r3i.github.io/logic-clock/visuals/build_guide_fa.html) | block placement + net-to-net wiring + resistor color code and capacitor code; [Printable PDF](visuals/build_guide_en.pdf) |
| [Physical construction plan (board + varnished wire)](https://z4r3i.github.io/logic-clock/visuals/physical_wiring.html) | Actual layout of 115 components and 253 point-to-point wires **without any overlap**; 391 stages of construction with cutting length and testing of each section; The mirror view of the soldering side; [12-page phase-by-phase PDF with wiring table](visuals/physical_wiring_en.pdf) |

All HTMLs are **independent and without external dependencies**; Just open the file in a browser (or view via GitHub Pages).

## Alternative: All-transistor version (without any IC)

The [transistor-clock/](transistor-clock/) folder is a **completely discrete** version of this clock: just a 2N3904 transistor, a 1N4148 diode, a resistor/capacitor — no IC, microcontroller or program. Same architecture (crystal 32.768 kHz → divide by 32768 → 1 Hz → six digits MOD-60/60/24) with TFF/DTL cells/diode decoder.

| Page | explanation |
|---|---|
| [Difficulty and value check (interactive dashboard)](transistor-clock/visuals/assessment.html) | Comparison of CMOS with discrete, count of parts of each block, circuit of cells, judgment of value |
| [Complete design document](transistor-clock/docs/design_en.md) | Bias/steering/velocity calculations, segment equations, rejection of uncertain methods |
| [Comparison of CMOS and transistor ](transistor-clock/docs/ring_vs_cmos_en.md) | An honest comparison of the reference ring architecture with CMOS and discrete binary versions |
| [Netlist 3079 Pin](transistor-clock/netlist/netlist.csv) · [BOM](transistor-clock/netlist/bom.csv) | Discrete version wiring reference |
| [README Transistor Version](transistor-clock/README.md) | Key numbers, test execution, low-risk path |

**verdict (honestly):** 1430 parts / 169 transistors / 3079 pins vs. 115 parts / 484 pins CMOS — that is ≈12.4x parts and ≈6.4x pins, ≈10x build time (100-200 hours), ≈4x cost and ≈2x consumption, with **same accuracy**. It is not worth ** as a practical watch**; It is worth ** as an educational project **. The recommended option for manufacturing is this CMOS version.

> Transistor version verification status: logic (25 hours + boundaries + decoders) with `transistor-clock/sim/verify.js` verified; Analog behavior (pierce oscillator, TFF cell, drivers) **requires SPICE + benchtest** and is not declared "hardware verified".

## Documents

- [Building Guide](docs/design_fa.md) — Calculations, Architecture and Setup Checklist
- [Parts purchase checklist](docs/shopping_checklist_fa.html) — [PDF](docs/shopping_checklist_en.pdf)
- [Complete net list](netlist/netlist.csv) · [Net descriptions](netlist/nets.csv) · [Parts list (BOM)](netlist/bom.csv)

## Repository structure

```
digital-clock/
├── index.html → main page of GitHub Pages
├── docs/
│ ├── design_fa.md ← Complete design document (calculations + verification)
│ └── shopping_checklist_fa.html/.pdf ← Shopping checklist
├── netlist/
│ ├── netlist.csv ← single wiring reference (484 pins)
│ ├── nets.csv ← description of 137 nets
│ ├── bom.csv → parts list
│ └── gen_netlist.py → Netlist/BOM generator
├── sim/
│ ├── clock_engine.js → netlist equivalent function engine
│ ├── circuit_engine.js ← net-oriented logic model (from COMP netlist)
│ ├── verify.js ← Verification logic 25 hours + boundaries
│ ├── divider_check.js → Check the exact time base cycle
│ ├── engine_test.js ← Test POR/25 hours/60fps function engine
│ └── circuit_engine_test.js ← Net-oriented model test + 484 pins
├── visuals/
│ ├── circuit_lab.html ← Lab: full schematic + live model + waveform
│ ├── physical_wiring.html ← Construction physical wiring layout (board + varnished wire) + PDF
│ ├── build_guide_fa.html ← Beginner build guide + PDF
│ ├── physical_wiring_ui.html ← interface template + pw_draw.js/pw_app.js (rendering and step by step)
│ ├── gen_full_schematic.py ← Generating circuit_lab.html (and full schematic) from netlist.csv
│ ├── gen_build_guide.py → Build guide generator
│ ├── gen_physical_wiring.py → physical wiring layout generator
│ ├── gen_physical_print.py → phase-by-phase print version generator
│ ├── board_layout.py → Board layout
│ ├── board_model.py → wiring model/steps
│ └── board_router.py → Routing without overlap
└── transistor-clock/ → Alternative option: all-transistor version
    ├── docs/design_fa.md ← Discrete design document + calculations + value judgment
    ├── docs/ring_vs_cmos_fa.md → ring/CMOS/binary comparison
    ├── netlist/ ← netlist.csv / nets.csv / bom.csv + generator
    ├── sim/verify.js ← Verification logic 25 hours discrete version
    └── visuals/assessment.html ← Difficulty/Value Interactive Dashboard
```


## Verification Status — Honest

| section | method | status |
|---|---|---|
| Count logic, carry/reset, 60/60/24 boundaries, set and reset | JS functional simulation on 9061 seconds (25 hours) | ✅ Confirmed (`sim/verify.js`) |
| Time base phase and frequency (first edge 1.000s after POR release) | Accurate cycle simulation of 163840 oscillator cycles | ✅ Confirmed (`sim/divider_check.js`) |
| Function engine with netlist names/pins | POR, first tick 1.87s, 25 hours, borders and 60fps | ✅ Confirmed (`sim/engine_test.js`) |
| net-oriented logic model (circuit_lab) | Gates/Flip-Flops from COMP Netlist + 484 Pins | ✅ 19 tests (`sim/circuit_engine_test.js`) |
| Pinouts and pulse widths | Official datasheet + typ/max calculation | ✅ Verified/calculated |
| Crystal setup, analog bias, LED current, power supply behavior | Orbital calculation | ⚠️ Requires verification on the actual board |
| Analog simulation / Hardware test benchware | — | ❌ Not Done — This repository does not claim to be "Hardware Finalized". |

## Running tests

Requirement: [Node.js](https://nodejs.org) only (without any external packages).

```bash
node sim/verify.js # full logic 25 hours + bounds + pulse width
node sim/divider_check.js # Time base phase/frequency (exact cycle)
node sim/engine_test.js # netlist equivalent functional engine
```

Expected outputs:

- `verify.js` → `ALL VERIFICATION PASSED`
- `divider_check.js` → `DIVIDER PHASE OK`
- `engine_test.js` → `ALL ENGINE TESTS PASSED`

The combined page independent training model also captures decode/reset transient pulses and actual netlist gates:

```bash
node sim/circuit_engine_test.js
```

"Propagation microstep" is the logical order of the model, not the measured delay of the part. Analog values ​​are denoted by `A` and unconnected pins by `NC`; Fixing POR in 0.87 seconds and keys without jumping are among the assumptions of this model. The test of this model ends with the message `19 tests passed ... 484 physical pins checked`.

## Reproduce outputs

Requirement: Python 3 (no external packages).

```bash
python netlist/gen_netlist.py              # netlist.csv / nets.csv / bom.csv
python visuals/gen_full_schematic.py --lab # circuit_lab.html (schematic + net-oriented model)
python visuals/gen_build_guide.py          # build_guide_fa.html
python visuals/gen_physical_wiring.py # physical_wiring.html (+ JSON model)
python visuals/gen_physical_print.py # physical_wiring_print.html (from JSON model)
```

Existing PDFs are created from these HTMLs with **Print → Save as PDF** browser (A4; A4 landscape physical wiring layout). After each change, regenerate the corresponding HTML and then print the PDF from the same file.

## Key specifications

- ** time accuracy: ** crystal 32.768 kHz; Zero division error (pure digital division). Final error = crystal error (typically ±20 ppm ≈ 1.7 seconds per day).
- **Auto Power On Reset (POR):** ≈0.87 seconds → display `00:00:00`; First valid tick in ≈1.87 seconds.
- **5 debounced keys** (RC + Schmitt trigger CD4093): SET, HOUR+, MIN+, SEC RESET, MASTER RESET.
- **U1:** CD4060B in package **DIP-16** (on socket); In line with the rest of the dip ICs.
- **display:** SC52-11EWA common cathode + 42 resistors 470 Ω (≈1.5 mA per segment; typ ≈45 mA, worst ≈78 mA); Colon with 2N3904 transistor and two LEDs.
- **Estimated consumption:** typ ≈45 mA and worst ≈78 mA at 5 V (depending on the number of lit segments).

</div>
