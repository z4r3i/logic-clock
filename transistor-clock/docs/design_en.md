<div dir="ltr">

> 🌐 **Language:** [English](design_en.md) · [Русский](design_ru.md) · [فارسی](design_fa.md)

# All-transistor digital clock - design document and value analysis

> Completely discrete version (Discrete): no IC, no microcontroller, no Arduino, no FPGA, no programming.
> All the logic is made with 2N3904 transistor, 1N4148 diode, resistor and capacitor.
> Purpose of this document: to show the **actual hardness** and **cost** of this version compared to the CMOS version (project `digital-clock`).

---

## 0) verification status (honest)

| section | Verification method | status |
|---|---|---|
| Logic counters (MOD-60/60/24) | Behavioral simulation 25 hours (`sim/verify.js`) | ✅ Validated in logic simulation |
| Segment equations (0 to 9) | Check table by table in the simulator | ✅ Confirmed |
| Reset without_race (direct injection into base) | Edge analysis + simulation | ✅ Confirmed in logic |
| Pinout 2N3904 / 1N4148 | Manufacturer's official datasheet | ✅ Confirmed |
| **analog TFF cell (bias, steering, speed) ** | **manual calculation from datasheet** | ⚠️ **requires SPICE + benchtest — not declared verified** |
| **Discrete 32.768kHz Pierce Oscillator** | **manual calculation** | ⚠️ **requires benchtest — not declared approved** |
| **discrete Schmitt trigger** | **manual calculation** | ⚠️ **need benchtest** |
| The entire circuit is on hardware | — | ❌ **Not yet built/tested** |

**General rule:** Wherever analog simulation (SPICE) or on-board testing is required, that part is not declared ** "validated"**. Only digital logic is verified in the behavioral simulator.

---

## 1) General architecture and parts count

The signal chain is exactly the same as the CMOS version, but each block is reconstructed with discrete gates:

```
Crystal 32.768kHz
   │ (Discrete Pierce Oscillator: 1x2N3904)
   ▼
15-stage divider ÷32768 → 1Hz
   │ (15x TFF cells = 30 transistors)
   ▼
Schmitt trigger shaping (1Hz clean)
   ▼
MOD-60 seconds counter (units 0-9 + tens 0-5)
Minute counter MOD-60 (units 0-9 + tens 0-5)
MOD-24 hour counter (units 0-9 + tens 0-2)
   │ (each digit: 4x TFF bits + diode matrix decoder + segment driver)
   ▼
6-digit 7-segment common cathode display (SC52-11EWA)
```

### Approximate parts count (total hours)

| Block | 2N3904 | 1N4148 | resistor | capacitor |
|---|---|---|---|---|
| Pierce Oscillator | 1 | 2 | 4 | 3 |
| 15 stage divider (15×TFF) | 30 | 30 | 90 | 30 |
| Schmitt trigger (×7 tracks) | 14 | 7 | 28 | 7 |
| 6 digits x (4 TFF bits) = 24 TFF | 48 | 48 | 144 | 48 |
| 6 digit diode matrix decoder | 0 | ~300 | ~60 | 0 |
| Segment driver (6x7 emitter-follower) | 42 | 42 | 84 | 0 |
| RESET/SET/POR/COLON logic + buffers | ~34 | ~66 | ~130 | ~18 |
| **exact sum (from `netlist/gen_netlist.py`)** | **169** | **496** | **644** | **106** |

**total number of parts = 1430** (versus ~115 in CMOS version) — precision machine count in `netlist/bom.csv`; The above table is an approximate block breakdown. netlist rows = **3079 pins**, nets = **561**.

---

## 2) TFF cell - the heart of the design (Discrete Toggle Flip-Flop)

Each counter bit is a **bistable** multivibrator that is toggled by a falling edge pulse. This is the discrete equivalent of a T flip-flop.

### Schematic of the cell (a TFF)

```
                 +5V (VCC)
                  │
         ┌────────┴────────┐
        RCA 2.2k          RCB 2.2k
         │                 │
         ├──── QA          ├──── QB
         │                 │
      ┌──┴──┐           ┌──┴──┐
      │ C │ │ C │ (3 = collector)
   QA─┤B Q1 │ QB─┤B Q2 │ (2 = base)
      │ E │ │ E │ (1 = Emitter)
      └──┬──┘           └──┬──┘
         │                 │
        GND               GND

  Cross-Coupling:
    QA ── RXA 22k ── base Q2
    QB ── RXB 22k ── Base Q1
    Base Q1 ── RBA 47k ── GND
    Base Q2 ── RBB 47k ── GND

  Steering capacitors:
    QA ── Cc 100pF ── Base Q2
    QB ── Cc 100pF ── Base Q1

  Clock input (S) with steering diodes:
    S ──┬── DS1 (1N4148) ── base Q1 (anode=S, cathode=base)
        └── DS2 (1N4148) ── base Q2 (anode=S, cathode=base)
    S ── RS 100k ── +5V   (pull-up)

  Asynchronous reset:
    RESET_BUS ── DRST (1N4148) ── base Q1 (anode=reset, cathode=base → QA=0)
```

**2N3904 pinout (TO-92, CASE 29 STYLE 1, flat side facing you, pins down):**
`1 = emitter (E) , 2 = base (B) , 3 = collector (C)` — from ON Semi's official datasheet.

### Bias calculations (from datasheet)

Assumption: Q2 is on (saturated), Q1 is off. So QB ≈ VCE(sat), QA ≈ VCC.

- **Q2 collector voltage (ON):** from RXB/RBB divider and Q1 base current:
Current flows from QA (≈5V) through RXB=22k to the base of Q2, and RBB=47k to GND.
Q2 base voltage in saturation ≈ VBE(sat) = 0.75V (range 0.65-0.85).
RXB current: `(5 − 0.75)/22k ≈ 0.193mA`; RBB current: `0.75/47k ≈ 0.016mA`.
**base current Q2 ≈ 0.193 − 0.016 = 0.177mA** (enough to saturate).
- **QA collector voltage (off):** Q1 is off, so QA pulls RCA high but RXA's load to the base of Q2 (on, 0.75V) pulls it down:
QA ≈ Divide between RCA=2.2k at 5V and RXA=22k at 0.75V:
  `QA ≈ (5/2.2k + 0.75/22k)/(1/2.2k + 1/22k) ≈ (2.273 + 0.034)/(0.4545 + 0.0455)m ≈ 4.61V`.
- **Q2 collector current (on):** `Ic ≈ (5 − 0.2)/2.2k ≈ 2.18mA` (with VCE(sat)=0.2V @10mA/1mA).
- **β Mandatory:** `Ic/Ib ≈ 2.18/0.177 ≈ 12.3`. Because hFE(min)=100 @10mA, deep saturation is guaranteed (β_forced ≪ hFE). ✅

### Steering calculation (does the clock pulse toggle?)

When S goes from high to low (the falling edge of the clock), the Cc=100pF capacitors couple the negative pulse to the bases. Diodes DS1/DS2 conduct the pulse to the base of the **on** transistor to turn it off → the circuit is toggled.

- Required load to turn off the active base: `Q_need ≈ Ib × t_storage ≈ 0.177mA × 200ns ≈ 35pC` (ts(max)=200ns from the datasheet).
- Load available from Cc with swing ≈ 4.4V: `Q_avail = Cc × ΔV = 100pF × 4.4V = 440pC`.
- **reliability ratio ≈ 440/35 ≈ 12.5×** → steering is very reliable. ✅ (requires SPICE approval)

### Speed ​​calculation (does it work for 32.768kHz?)

- Recovery time constant: `τ ≈ RX × Cc = 22k × 100pF = 2.2µs`.
- Full toggle time ≈ `td + tr + ts + tf ≈ 35 + 35 + 200 + 50 = 320ns` (max from datasheet).
- Fastest clock = 32.768kHz → period `1/32768 ≈ 30.5µs`, half period ≈ 15.26µs.
- **speed margin ≈ 15.26µs / 320ns ≈ 48×** → TFF cell can handle 32.768kHz easily. ✅ (requires SPICE approval)

### fan-out

The QA/QB output is connected to a maximum of 2 diode inputs (decoder + next bit). Current drawn from RCA in worst case `< 0.5mA` plus → voltage drop `< 1.1V` on RCA=2.2k, still valid QA > 3.5V = HIGH. ✅

---

## 3) DTL gates and discrete Schmitt trigger

### NAND2 / INV gate (DTL)

```
        +5V
         │
        Rc 2.2k
         │
         ├──── OUT
         │
      ┌──┴──┐ C(3)
 OUT──┤B Q  │ B(2)
      └──┬──┘ E(1)
         │
        GND
  Inputs through 1N4148 diode (cathode=input, anode=base) + 22k base resistor to GND
```

- **INV:** An input. HIGH→transistor on→OUT=LOW.
- **NAND2:** two diodes in series to base; Only when both are HIGH, the transistor turns on → OUT=LOW.
- **AND2 = NAND2 + INV.** **OR = diode-OR (wire-OR of two gate outputs is never allowed).**

### Diode-OR (allowed)

Several outputs are connected to a pull-down node through a diode (anode = source, cathode = common node). This is not a direct **wire-OR**; Diodes block the return path. ✅ According to the main rule.

### discrete Schmitt trigger (emitter-coupled)

Two transistors with common emitter and emitter resistor → hysteresis. To clean the 1Hz edge and buttons. Thresholds are set by the ratio of resistors. ⚠️ need bench test.

---

## 4) Pierce oscillator + 15-stage divider

### Discrete Pierce oscillator

```
        +5V
         │
        Rf 1M (feedback bias)
         │
   ┌─────┴───── base Q(2)
   │        ┌──┴──┐
  XTAL      │  Q  │ C(3)──┬── OUT (32.768kHz)
 32.768k    └──┬──┘       │
   │           │ E(1)    Rd 2.2k
   ├───────────┤          │
  C1 22p GND +5V (via Rc)
   │
  GND
  + C2 22p from collector to GND
```

32.768kHz crystal between base and collector, 22pF load capacitors. Exact frequency = `32768Hz`. ⚠️ Stability and startup need benchtest.

### Divisor ÷32768 = 2^15

15 cascade TFF cells (ripple). Each step ÷2:
`32768 → 16384 → ... → 2 → 1Hz`.
Output of step 15 = **1Hz**. (Exactly equivalent to CD4060B + CD4013 in CMOS version, but with 30 transistors.)

**race note:** because it is a ripple, the output edge of the last stage has a cumulative delay: `15 × 320ns ≈ 4.8µs` → against the period of 1s is quite negligible. Phase error ≤ 5µs. ✅

---

## 5) MOD-60 / MOD-60 / MOD-24 counters + reset without race

Each digit = 4 bits TFF (Q0..Q3) + decoder. Binary count 0 to 9 (units) or 0 to 5 (tenths of seconds/minutes) or 0 to 2 (tenths of hours).

### Reset decoding (asynchronous, without race)

| the counter | end state | Reset equation |
|---|---|---|
| One second/minute (MOD-10) | 1010 (=10) | `R10 = Q3 · Q1` |
| Tens of seconds/minutes (MOD-6) | 0110 (=6) | `R6 = Q2 · Q1` |
| Clock MOD-24 | 24 = HT=2,HU=4 | `D24 = NAND(HT.Q1 , HU.Q2)` |

**reset method without race (important): ** reset is done by **direct current injection to base ** (DRST to base bit on). This produces a **rising** edge at the collector → as the TFFs toggle on the **falling** edge, no ripple race occurs.

**Deprecated method:** toggle bits for reset → artificial falling edge → ripple race and false count. Rejected.

### carry between digits

When one goes from 9 to 0, it produces a falling edge → Decimal clock. Decimal when it goes from 5 to 0 (seconds/minutes) → next digit clock. Clock: D24 resets both clock digits to 00.

### 1Hz phase (preset)

FF15 (the last stage of division) is preset to Q=1 at the moment of reset → the first rising edge of CLK1HZ occurs at approximately `t = 1.000s` (±≤15µs). This ensures that the first second is counted correctly.

---

## 6) 7-segment decoder with diode matrix

Instead of the CD4026B/CD4511, a **diode matrix** is used: each segment is a diode OR of the main terms of bits. The following equations are verified for the digits 0 to 9 **table by table** (in the simulator).

Notation: Bits Q0..Q3, their complement QN0..QN3 (from other TFF output).

### Segment Equations (Unit, 0-9)

```
a = Q3 + Q1 + Q2·Q0 + QN2·QN0
b = QN2 + QN1·QN0 + Q1·Q0
c = Q2 + QN1 + Q0
d = Q3 + QN2·QN0 + QN2·Q1 + Q1·QN0 + Q2·QN1·Q0
e = QN2·QN0 + Q1·QN0
f = Q3 + Q2·QN1 + Q2·QN0 + QN1·QN0
g = Q3 + Q2·QN1 + Q2·QN0 + QN2·Q1
```

### Simplified equations of decimals of hours (HT, only 0, 1, 2)

```
a = d = e = QN0
b = 1 (always on; segment node is tied to VCC)
c = QN1
f = QN1·QN0
g = Q1·QN0
```

(Check table by table: HT=0 → QN0=1, QN1=1 → a,b,c,d,e,f on = "0"; HT=1 → QN0=0,QN1=1,b=1 → only b,c = "1"; HT=2 → QN0=1,QN1=0,Q1=1,b=1 → a,b,d,e,g = "2". ✅ Confirm in the simulator became.)

Each multiplication term = a series diode row; Each sum = diode-OR to segment node. Then the **emitter-follower** (because the display is cathode-common) brings the segment to +5V.

### Segment driver (emitter-follower NPN)

```
  Segment Node ── Base Q(2)
  +5V ── collector C(3)
  Emitter E(1) ── R 330Ω ── Display segment anode
  Display cathode ── GND
```
Current of each segment ≈ `(5 − 0.7 − VF_LED)/330 ≈ (5−0.7−2)/330 ≈ 7mA`. With hFE≥100, base current ≈ 0.07mA → negligible load on diode matrix. ✅

---

## 7) Buttons, SET, POR, base reset, colon

- **Buttons (SET/HOUR/MIN):** discrete Schmitt trigger + RC debounce (`R=10k, C=100nF → τ=1ms`). No floating input (pull-up/pull-down is always there).
- **SET:** disables 1Hz clock and injects manual clock (2Hz from Schmitt) to seconds/minutes.
- **POR (Power-On Reset):** `R=100k, C=10µF → τ≈1s`; At the moment of turning on the bus, it keeps the reset active until all TFFs are zeroed.
- **Reset Bus:** A common node that injects the right bits to the base through DRST (Active HIGH). Two gate outputs are never directly connected.
- **Colon Flashing: ** from 1Hz direct to two colon LEDs (with emitter-follower). 0.5Hz on/off.

---

## 8) Display and power supply

- **Display:** 6x SC52-11EWA common cathode (red, VF≈2V, If≈10-20mA). anode segments of emitter-followers; Cathode common to GND.
- **Power supply:** **5V regulated from USB** (without regulator IC). Since it was not possible to download the official datasheet of the power transistor (BD139/P2N2222A), the discrete regulator was omitted and the preset USB 5V input was assumed.
  - Total current ≈ **240mA typical / 300mA worst case **.
  - Power ≈ **1.2 to 1.5 W**.
  - A 5V/1A USB port is sufficient. ✅
- **Decoupling capacitors:** 100nF on every 10 transistors + 100µF electrolyte on the power input.

---

## 9) Accurate counting of parts and power

| quantity | amount |
|---|---|
| 2N3904 transistor | **169** |
| 1N4148 diode | **496** |
| Resistor (0.25W) | **644** |
| capacitor | **106** |
| Display / Key / LED / Crystal / USB | 6 / 5 / 2 / 1 / 1 |
| **sum of parts** | **1430** |
| **sum of pins (netlist row)** | **3079** |
| Supply current | ~240mA |
| Worst-case current | ~300mA |
| power | ~1.2–1.5W |
| Solder points | ~3079 (one point per pin) |

All 0.25W resistors are sufficient (maximum power at RCA=2.2k with 2.2mA ≈ `I²R = (2.2mA)²×2.2k ≈ 10.6mW` ≪ 250mW). ✅

---

## 10) Comparison of CMOS with all-transistor + value judgment

| Criterion | CMOS version (`digital-clock`) | All-transistor version | ratio |
|---|---|---|---|
| Number of components | ~115 | 1430 | **12.4×** |
| Solder pins | 484 | 3079 | **~6.4×** |
| Wiring nets | 137 | 561 | **~4.1×** |
| power consumption | ~0.6W | ~1.2–1.5W | **~2×** |
| construction time (estimate) | 10-20 hours | **100-200 hours** | **~10×** |
| The cost of parts | ~$20 | ~$80 | **~4×** |
| Accuracy of timekeeping | ± few seconds/day (crystal) | same (same crystal) | **1×** |
| troubleshooting | simple (modular) | Very hard (169 transistors) | — |
| Possible wiring error | low | **very much** | — |

### Final verdict: Is it worth it?

**As a practical and reliable watch: ❌ No, not worth it.**
- 12 times the parts, 10 times the build time, 4 times the cost, 2 times the consumption — and ** the same accuracy**.
- Troubleshooting 169 transistors and 3079 solder points is practically a nightmare; A cold connection disables the entire counter.
- It has no performance advantage over CMOS (same accuracy, lower reliability).

**As an educational/artistic project: ✅ Yes, it's worth it.**
- Deep understanding of bistable multivibrator, steering, DTL, diode matrix, race and reset.
- The value of "making a watch from scratch with your own hands" and showing it.
- If the goal is **learning** not **hours everyday**, this project is great.

### Recommended low-risk route

1. ** First build and test the CMOS version ** (actual working clock).
2. **Before committing to 1430 parts:** Just build **a digit cell** (4 TFF + decoder + driver ≈ 20 transistors) and **a divider stage** on the board and verify with an oscilloscope/multimeter.
3. If the cell works fine and you enjoy troubleshooting → expand gradually.
4. Otherwise, keep the same CMOS and document the transistor version as a "design study".

---

## 11) Rejected methods and risks

| method | Why was it rejected? |
|---|---|
| Reset by toggling bits | Artificial falling edge → ripple race → false count ❌ |
| direct wire-OR of two gate outputs | Short circuit of two opposite states → high current/false logic ❌ (diode-OR is allowed ✅) |
| Discrete regulator with power transistor | BD139/P2N2222A official datasheet failed to download → 5V regulated USB input replaced |
| Common-anode display | PNP/high-level driver required → more complexity; Cathode-common + emitter-follower NPN simpler ✅ |
| floating input | Noise/unknown state → always put pull-up/pull-down ✅ |

### Residual risks (requires a bench test)

- **discrete Pierce oscillator startup:** may not oscillate in some crystals → need to adjust Rf/Rd.
- **Steering margin at high temperature:** ts increases → SPICE verification required at 0-70°C.
- ** power supply noise with 159 transistors: ** insufficient decoupling → false count. 100nF every 10 transistors required.
- **Cumulative Solder Error:** With 3900 points, the probability of a cold joint is high → step-by-step testing is necessary.

---

## 12) data sheet sources (manufacturer's official)

| component | data sheet | local file |
|---|---|---|
| 2N3904 (NPN, TO-92 CASE 29 STYLE 1) | ON Semi 2N3903/D Rev.9, Aug 2021 | `research/2n3904.pdf` |
| 1N4148 (switch diode, DO-35) | ON Semi 1N914/D | `research/1n4148.pdf` |
| Zener 1N47xx (if needed) | Vishay 85816 Rev.2.7, Nov 2024 | `research/1n47xx_zener.pdf` |

**pinout confirmed from datasheet:**
- 2N3904: `1=E, 2=B, 3=C` (bed side facing you, legs down).
- 1N4148: cathode = black strip on glass body.

**HONEST REMINDER:** Digital logic is verified in `sim/verify.js` (25 hours). Analog parts (TFF, oscillator, Schmitt) only have **manual calculation** and **need SPICE + benchtest**; They are not declared "approved". The whole circuit is not yet built/tested in hardware.

</div>
