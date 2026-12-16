<div dir="ltr">

> 🌐 **Language:** [English](design_en.md) · [Русский](design_ru.md) · [فارسی](design_fa.md)

# Full hardware 24-hour digital clock — complete design document

> Navigation: [Physical Wiring Layout](../visuals/physical_wiring.html) · [Composite Lab](../visuals/circuit_lab.html) · [Netlist](../netlist/netlist.csv) · [BOM](../netlist/bom.csv) · [net descriptions](../netlist/nets.csv)

Time base: crystal 32.768 kHz + CD4060B + divide by 2 with CD4013B
Count: six CD4026B (MOD-60 / MOD-60 / MOD-24) — without any microcontroller, program or FPGA
Power supply: 9–12 V DC → 7805 → 5 V
Display: six 7-segment displays **common cathode** SC52-11EWA + Colon flashing 1 Hz

---

## 0) Verification status - honest and according to the mandatory rule

| section | Verification method | status |
|---|---|---|
| Count logic, carries, 60/60/24 boundaries, set and reset | JS functional simulation for 9061 seconds (25 hours) + bounds testing | **verified** (`sim/verify.js`: ALL VERIFICATION PASSED) |
| Time base phase and frequency (first edge 1.000s after POR release, then 1 Hz) | Accurate cycle simulation of 163840 oscillator cycles | **Approved** (`sim/divider_check.js`) |
| Pinouts and pin names | Manufacturer's official datasheet (TI/Harris for CMOS, ON Semi for 7805, Kingbright for display) | **confirmed** (images rendered in `research/`) |
| Worst case reset/carry pulse width | Calculated from datasheet typ/max delays | **calculated**; Margin ≥ 2.5 times |
| Crystal trigger, slow feed ramp, analog bias, LED current | Orbital calculation | **calculated — requires verification on actual board** |
| Real test board / analog simulation | — | ** not done; This document does not declare the design "finally approved" ** |

According to the mandatory rule: wherever simulation is required, it is explicitly marked. Uncertain methods (asynchronous decoding on CD4518 synchronous counter, diode-logic without polarity analysis) **** are rejected and the reason for rejection is given in section 16.

---

## 1) Block diagram (11 blocks)

```
 [B1 power supply] 9-12V --D1--> 7805 --+5V(VCC)--> all blocks
      |
 [B2 POR] R100k/C10u/1N4148 --> POR_RST --+
 [B10 keys] 5x (100k+1uF+switch+CD4093) --+--> RST_GLOBAL = POR_RST + BTN_MSTRST
      |                                   |
      |   BTN_SET/HOUR/MIN/SECRST         v
 [B3 oscillator+divider] Y1 32.768k + CD4060(U1) --Q14=2Hz--> [B4 ÷2: CD4013 FF1] --CLK1HZ--+
      ^ RST_GLOBAL                                                                  |
      |                                                                             v
 [B5 SET control] CD4013 FF2 (toggle with BTN_SET) = SET_MODE --> nSET_MODE --> [B9a clock gate]
                                                                                    |
 [B6 second MOD-60] U3(SU) --C_SU--> U4(ST) --D6_ST(e.f.g)--+ |
 [B7 min MOD-60] U5(MU) --C_MU--> U6(MT) --D6_MT(e.f.g)--+ |
 [B8 Clock MOD-24] U7(HU) --C_HU--> U8(HT) --D24(HT2.HU4)--+ |
                                                           v                          v
 [B9 carry/reset path] U12,U13 (OR): RST_SEC/RST_ST/RST_MT/RST_HOURS and CLK_SEC/CLK_MU/CLK_HU
                                                           |
 [B11 show] DS1..DS6 (CC) + 42x470R; Colon: CLK1HZ -> 10k -> 2N3904 -> 2x LED+1k
```

Block table:

| Block | performance | Parts |
|---|---|---|
| B1 | Stable 5 V power supply + polarity protection | J1, D1, U16, C_IN1/2, C_OUT1/2, C_BULK, 15×C_BYP |
| B2 | Automatic power-on reset (~0.87 s) | R_POR, C_POR, D2, U15/3 |
| B3 | Pierce oscillator + division 2^14 | Y1, C1, C2, R_C, R_S, U1 |
| B4 | Divide by 2 exact → 1 Hz | U2 (FF1), U15/4 |
| B5 | setting mode (toggle) | U2 (FF2), U15/2, U11/3, U11/4 |
| B6 | Seconds 59-00 | U3, U4, U9/1, U9/2 |
| B7 | Minutes 59-00 | U5, U6, U9/3, U9/4 |
| B8 | 23-00 hours | U7, U8, U10/1..4, U11/1 |
| B9 | Reset/carry adder and clock gate | U12, U13, U11/2 |
| B10 | debouncing and formation of 5 keys | SW×5, R_PU×5, C_BTN×5, U14, U15/1 |
| B11 | Display + colon | DS1..DS6, 42×R, R_CB, R_CL1/2, Q1, LED1/2 |

---

## 2) Performance description

1. With power connected, B2 holds the POR_N pin close to 0; U15/3 inverts it and makes POR_RST=1; U13/1 outputs RST_GLOBAL=1. This level holds divider U1, both flip-flops U2 and counters U3 and U5 directly, and U4/U6/U7/U8 via ORs U12 in reset → display **00:00:00**.
2. After ≈0.87 seconds POR_N crosses the upper Schmitt threshold (≈2.9 V), POR_RST=0 and RST_GLOBAL=0. The oscillator is already on; The divisor starts at zero.
3. Q14 = 2 Hz. U15/4 inverts it and FF1 (with D=Q̄) toggles on its rising edge. Because FF1 is preset during reset with SET1=1 (Q1=1), **the first rising edge of CLK1HZ occurs exactly 1,000 seconds after the release of reset**, and an edge every 1,000 seconds after that (proof: `sim/divider_check.js`).
4. CLK_SEC = CLK1HZ · nSET_MODE goes to clock U3. U3 gives U4 a carry (C_SU, high edge in transition 9→0) every 10 edges. When U4 reaches 6, the e·f·g decoder generates a pulse that both resets U4 (MOD-6) and sends a clock edge to U5 via U13/2 → min +1. Thus the second is MOD-60.
5. The minute chain is exactly the same structure (U5/U6 + D6_MT) and its carry (D6_MT) becomes the U7 clock.
6. Time: U7 units and U8 dehgans. D24 = (HT=2)·(HU=4) resets both as soon as it reaches 24 → 00. Internal carry of U7 (C_HU) is the clock of U8.
7. Setting mode: Pressing BTN_SET toggles flip-flop FF2 → SET_MODE=1. Then CLK_SEC=0 (freezes seconds), HOUR_GATE=BTN_HOUR and MIN_GATE=BTN_MIN are enabled and each push = one increment. SEC RESET resets the seconds to zero in both modes. MASTER RESET resets everything to zero. Exit setting by pressing SET again.
8. Colon: CLK1HZ drives Q1's base through 10k; Two Colon LEDs are powered with 1k from VCC and blink at 1 Hz.

---

## 3) Complete schematic

The complete and readable schematic is delivered in three forms, all three generated from a single **source** (`netlist/gen_netlist.py`) and therefore no incompatibility between them is possible:

1. **`netlist/netlist.csv`** — complete "pin → net" table for all 484 pins (all ICs pins, resistors, capacitors, diodes, switches, displays, connectors). Each connection = two or more pins of the same net. This file is the only reference for the build on the board.
2. **`visuals/circuit_lab.html`** — full interactive schematic + live net-centric model with propagation waveform and microstep.
3. **pin tables of section 4** — the same netlist in the form of a readable table.

Critical position schematics (ASCII):

**oscillator (according to Fig.13 CD4060B datasheet):**
```
                 R_C 10M
   XTAL_A o------/\/\------o XTAL_B
      |         |            |
     --- C1    [Y1]         --- C2        U1 CD4060B:
     18p     32.768kHz      18p           pin11 = XTAL_A
      |         |            |            pin10 --/\/\-- XTAL_B  (R_S 220k)
     GND        |           GND           pin9  = NC
                |
   (Crystal and R_C between A and B; C1 from A to GND; C2 from B to GND)
```
This is exactly the topology of Fig.13 of the datasheet: node B only goes to GND through C2 and to pin 10 through R_S.

**POR:**
```
 VCC o--/\/\--o POR_N o----|<|----o VCC (D2: Anode POR_N, Cathode VCC)
      100k    |         1N4148
             --- C_POR 10u
              |
             GND        POR_N --> U15 pins 8,9 --> pin10 = POR_RST
```

**Diance of each key (SET example):**
```
 VCC o--/\/\--o BTN_SET_n o-----o U14 pins 1,2
      100k    |           |
             --- 1uF     [SW_SET]
              |           |
             GND         GND        U14 pin 3 = BTN_SET
```

**Carry/reset chain seconds:**
```
 U3.5 (C_SU) ----> U4.1
 U4.11(e),U4.6(f) --> U9.1,2 → U9.3 = ST_EF
 ST_EF + U4.7(g) --> U9.5,6 → U9.4 = D6_ST
 D6_ST --> U12.8 (+ RST_SEC on U12.9) → U12.10 = RST_ST → U4.15
 D6_ST --> U13.5 (+ MIN_GATE on U13.6) → U13.4 = CLK_MU → U5.1
```

---

## 4) Complete table of foundations and connections

Rules followed: no floating entries; unused gate inputs to GND; NC pins explicitly marked; RESET All CD4026/CD4060 **Active HIGH **; SET/RESET CD4013 **Active HIGH asynchronous **; CD4013 and CD4026 clock **rising edge** (CD4026 with CLOCK INHIBIT=0).

### 1-4) IC pins and transistor/regulator

| Ref | Model | amount | package | pin | Pin name | Net | explanation |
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

### 2-4) patio parts, displays, keys, power supply

| Ref | Model | amount | package | pin | Pin name | Net | explanation |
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

### 4-3) Net naming

| Net | description |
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

## 5) Logic table of counters

| group | one | Villagers | Total modulus | Reset decoding | net reset | Carrie's source to the next group |
|---|---|---|---|---|---|---|
| seconds | U3 MOD-10 natural | U4 MOD-6 with reset in 6 | 60 | D6_ST = e·f·g | RST_ST = RST_SEC + D6_ST | D6_ST (pulse reset = carry) |
| minutes | U5 MOD-10 natural | U6 MOD-6 with reset in 6 | 60 | D6_MT = e·f·g | RST_MT = RST_GLOBAL + D6_MT | D6_MT |
| hour | Conditional U7 MOD-10 | U8 only 0/1/2 | 24 | D24 = HT2·HU4 | RST_HOURS = RST_GLOBAL + D24 | — (last group) |

Behavior of edges:

| passing | Input clock edge | effect | Carry out |
|---|---|---|---|
| SU 9→0 | CLK1HZ ↑ | SU=0 | C_SU ↑ (U4 +1) |
| ST 5→6 | C_SU ↑ | Temporary ST=6 → D6_ST=1 → Reset → ST=0 | D6_ST ↑ (U5 +1) |
| MU 9→0 | CLK_MU ↑ | MU=0 | C_MU ↑ (U6 +1) |
| MT 5→6 | C_MU ↑ | MT=6 temporary → reset → 0 | D6_MT ↑ (U7 +1) |
| HU 9→0 (HT<2) | CLK_HU ↑ | HU=0 | C_HU ↑ (U8 +1) |
| HU 3→4 with HT=2 | CLK_HU ↑ | HU=4 temporary → D24=1 → HU,HT reset → 00 | — |

Note on intermediate states: state "6" is in tens and "24" is only a few hundred nanoseconds in a clock (Reset Pulse Width, Section 7). Because the CD4026 is a **Johnson** counter, each pass changes only one internal bit, and the decodes used on the way to the target state are **monotonic** (glitch analysis in Section 3.7).

---

## 6) Decode correctness table + Boolean equations + number of gates

Model of CD4026 segments (datasheet):

| Digit | a | b | c | d | e | f | g | e·f·g | a·d·g | c·f·g |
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

**why uniqueness exists (accessibility analysis):**
- `e·f·g` is correct on numbers 6 and 8; But seconds/minutes decimals never reach 8 (reset at 6) → unique on reachable set {0..6}.
- `a·d·g` is true on {2,6,8,9}; tens clock sees only {0,1,2} → unique.
- `c·f·g` is true on {4,8,9}; A clock only sees {0..4} when the decade is 2 (it resets at 4); When tens≠2, HT2=0 and D24 remains off → unique.
This uniqueness in `sim/verify.js` is checked as assert on all accessible states.

**Equations and gate assignment (exact pin number):**

| Eq | gate | Input → Output pins |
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
| (unused) | U13/4 | 12,13→11 (Inputs GND) |
| BTN_SET = /BTN_SET_n | U14/1 | 1,2→3 |
| BTN_HOUR = /BTN_HOUR_n | U14/2 | 5,6→4 |
| BTN_MIN = /BTN_MIN_n | U14/3 | 8,9→10 |
| BTN_SECRST = /BTN_SECRST_n | U14/4 | 12,13→11 |
| BTN_MSTRST = /BTN_MSTRST_n | U15/1 | 1,2→3 |
| nSET_MODE = /SET_MODE | U15/2 | 5,6→4 |
| POR_RST = /POR_N | U15/3 | 8,9→10 |
| CLK2HZ_INV = /CLK2HZ | U15/4 | 12,13→11 |

Sources of segment signals: SEG_ST_E=U4.11, SEG_ST_F=U4.6, SEG_ST_G=U4.7; SEG_MT_E=U6.11, SEG_MT_F=U6.6, SEG_MT_G=U6.7; SEG_HT_A=U8.10, SEG_HT_D=U8.9, SEG_HT_G=U8.7; SEG_HU_C=U7.13, SEG_HU_F=U7.6, SEG_HU_G=U7.7.

**Gate count:** AND = 12 (3x CD4081 fully loaded); OR = 7 uses + 1 reserve (2x CD4071); NAND Schmitt = 8 (2x CD4093 fully loaded). No gate output is connected to another gate output; All additions are done with OR (not wire-OR).

---

## 7) Carry and Reset circuit + pulse width analysis and common delay

### 7-1) Direct currys
C_SU (U3.5)→U4.1, C_MU (U5.5)→U6.1, C_HU (U7.5)→U8.1. These are the CD4026's own CARRY output: a square wave with a clock frequency of ÷10 and a rising edge of ** exactly at the transition 9→0**. High level width = 5 input clock cycles (for C_SU: five seconds) ≫ at least 220 ns. No extra gates in the way → no glitches.

### 2-7) Self-start pulse = Curry (MOD-6 and MOD-24)
D6_ST chain: reaching 6 → e,f,g=1 → D6_ST ↑ → two branches:
- Reset branch: U12/3 (OR) → RST_ST → U4.15
- Carry branch: U13/2 (OR) → CLK_MU → U5.1

Pulse width on node D6_ST (= width seen by clock U5, since OR gives equal delay to both edges):
`W_carry = t_OR(rise) + t_RESET→DECODE + 2·t_AND(fall)`
- typ @5V: 125 + 300 + 2×125 = **675 ns**
- max (slowest corner): 250 + 600 + 2x250 = **1350 ns**
- Fast corner (latencies ≈0.4×typ, conservative estimate as datasheet doesn't give min): ≈270 ns

Reset pulse width on U4.15 pin: `W_reset = t_RESET→DECODE + 2·t_AND(fall)` = typ **550 ns**, max 1100 ns, fast corner ≈220 ns.

CD4026 datasheet guaranteed minimums @5V: clock ≥ **220 ns**, reset ≥ **120 ns** (max column of AC table = guaranteed acceptable minimum). Margin: typ carry 675/220 ≈ 3.1×; typ reset 550/120 ≈ 4.6×; Even the estimated fast corner 270≥220 and 220≥120. **no need for one-shot**; However, if the actual board reduces the margin in fast corner/high temperature, valid alternative: CD4538 as monostable with 1 µs width on carry path (not in BOM because it's not needed; declared and supported method).

D24: `W = t_OR + t_RESET→DECODE + 3·t_AND` = typ 125+300+375 = **800 ns** (max 1600). It is only a reset (it does not carry to the next group).

### 3-7) Glitch analysis and reset/carry sharing
- fan-out of D6_ST node is only **input** two gates (high impedance) → no contention.
- U5 counts D6_ST on the rising edge of ****; Falling edge (after U4 reset) has no effect on U5 → exactly one increment.
- U4 reset turns off only segment g (6→0: only g changes) → D6_ST goes monotonically low; The second pulse is not generated.
- transition 5→6 ​​turns on segment e only (f,g already 1) → D6_ST rises monotonically; Glitch before 6 impossible.
- HT (1→2) and HU (3→4) transitions change some segments, but all changes are **co-directional** (rising to reach decode state) → AND output only goes high when the last segment is sat; There is no false glitch.
- Sharing RST_GLOBAL with carry paths: RST_GLOBAL only goes to **input** ORs and RESET pins; It is not concatenated with carry anywhere except inside OR, which is a safe logical sum.
- Power-on reset release: U3/U5 are released first; U4/U6/U7/U8 two later OR delays (~250 ns). There is no clock edge in this window (first edge of CLK1HZ at t=1s; C_SU at reset level 1 fixed) → zero false count.

---

## 8) Power-On Reset circuit

Components: R_POR=100k (VCC→POR_N), C_POR=10µF (POR_N→GND), D2=1N4148 (POR_N anode, VCC cathode), Schmitt inverter U15/3.
- Active level: POR_RST **Active HIGH**; RST_GLOBAL Active HIGH.
- Duration: `t = −RC·ln(1−V_T+/VCC) = −(100k·10µ)·ln(1−2.9/5) ≈ 0.87 s` (V_T+ Schmitt CD4093 @5V ≈ 2.9 V typ, hysteresis ≈ 0.9 V).
- Drain path: VCC drops when power is off; As soon as `VCC < POR_N − 0.6` the conducting diode D2 discharges the capacitor to the rail → the circuit is armed for the next turn-on in ~50 ms (power-cycle test).
- Slow power-supply ramp: RC=1s ≫ ramp time (e.g. 100 ms) → POR_N remains below the threshold until the rail stabilizes and the full pulse continues after stabilization; An incomplete reset does not occur.
- This pulse resets all counters + dividers + flip-flops to zero (part 2) → defined start 00:00:00.

---

## 9) The circuit of keys and debouncing

Five keys: SET, HOUR+, MIN+, SEC RESET, MASTER RESET. Each: a 100k pull-up to VCC, a 1µF capacitor to GND, a switch to GND, and a CD4093 Schmitt inverter (pins in the table in Section 6).
- Push: Raw node discharges in a few µs → Schmitt output gives a clean rising edge. Bounces during closing: the capacitor holds the node down; Recharging at open bounce intervals (≤5 ms each) raises only ≈0.25 V ≪ V_T−≈2.0 V → **multiple registration impossible**.
- release: charge with τ=100k·1µ=100 ms; crossing V_T+ in ≈87 ms; Free bounces every time fast dump → a clean bottom edge after the last break +87ms.
- Pulse width = pressure duration + 87 ms ≫ CD4013/CD4026 minimum clock (order of ns).
- Hold behavior: since all consumers are edge-oriented, hold = **one** increment/one toggle (does not auto-repeat — optional by spec).
- SET: toggle FF2; In SET mode seconds freezes (CLK_SEC=0), HOUR+/MIN+ active; In normal mode, HOUR+/MIN+ is ineffective (output AND=0) → **no disturbance in normal counting**.
- SEC RESET: RST_SEC = RST_GLOBAL + BTN_SECRST → both U3 and U4 (via RST_ST) are set to zero.
- MASTER RESET: RST_GLOBAL → reset everything + FF1 preset → clean start with first edge at t=1s.
- Announced behavioral note: in SET mode, if the minute goes from 59 to 00 with MIN+, D6_MT cascading carry will also +1 the clock (normal behavior of the counter chain; definitive and without glitches). User can modify the clock with HOUR+.

---

## 10) Power supply circuit

```
 J1(9-12V) --D1 1N4007--> VIN2 -- U16.1 [7805] U16.3 --> VCC=5V
 VIN2: C_IN1 0.33u + C_IN2 100u to GND VCC: C_OUT1 100n + C_OUT2 100u + C_BULK 470u
 U16.2 = GND (tab also pin2) 15x C_BYP 100n attached to VDD/VSS of any logic IC
```
- Input/output capacitors according to datasheet 7805 (Cin≥0.33µ, Co≥0.1µ); Electrolytes for damping transients.
- Reverse polarity protection: D1 series; No current flows in the reverse connection.
- Overvoltage: declared operating range 9–12 V; abs max regulator is 35V but heat losses grow (24V example in section 12) → for input >12V this design is not valid **without heatsink** (explicitly declared).
- Minimum input in the connector: `5 + 2(dropout) + 0.7(D1) = 7.7 V` → good margin up to 9 V.
- Common ground: single star GND; All capacitors and COM monitors to the same ground plane.

---

## 11) Complete BOM

| # | Ref | Name of the component | Model | amount | number | package | Description |
|---|---|---|---|---|---|---|---|
| 1 | U1 | 14 stage counter/divider with oscillator | CD4060B | - | 1 | DIP-16 | source of time; Q14=2Hz |
| 2 | U2 | Double D flip-flop | CD4013B | - | 1 | DIP-14 | FF1 divided by 2; FF2 toggle SET mode |
| 3 | U3-U8 | Decimal counter + 7 segment driver | CD4026B | - | 6 | DIP-16 | SU,ST,MU,MT,HU,HT |
| 4 | U9-U11 | Four two-input AND gates | CD4081B | - | 3 | DIP-14 | 6/6/24 decoding and clock gates |
| 5 | U12-U13 | Four two-input OR gates | CD4071B | - | 2 | DIP-14 | reset/carry sum; An unused U13 gate |
| 6 | U14-U15 | Four NAND Schmitt Triggers | CD4093B | - | 2 | DIP-14 | debouncing of switches, inverters, POR |
| 7 | U16 | 5 volt regulator | MC7805/LM7805 | - | 1 | TO-220 | no heatsink; P≈0.49W max |
| 8 | Q1 | NPN transistor | 2N3904 | - | 1 | TO-92 | Colon flashing driver |
| 9 | DS1-DS6 | 7 segment common cathode display | SC52-11EWA | Red 0.52in | 6 | 10-pin | COM=3,8; a=7,b=6,c=4,d=2,e=1,f=9,g=10,DP=5 |
| 10 | Y1 | Crystal watch | 32.768kHz | CL=12.5pF | 1 | HC-49S | with C1=C2=18pF and Cstray≈3.5pF |
| 11 | R_SA..R_SUG | segment limiting resistor | 470R | 0.25W | 42 | AXIAL | one number for each segment; I≈1.5mA |
| 12 | R_CL1,R_CL2 | LED Colon resistor | 1k | 0.25W | 2 | AXIAL | I≈2.8mA per LED |
| 13 | R_CB | Pin resistor Q1 | 10k | 0.25W | 1 | AXIAL | IB≈0.43mA; Deep saturation |
| 14 | R_PU_SET..R_PU_MSTRST,R_POR | pull-up resistor | 100k | 0.25W | 6 | AXIAL | 5 keys + POR circuit |
| 15 | R_S | Crystal current limiting resistor | 220k | 0.25W | 1 | AXIAL | Fig.13 CD4060 datasheet |
| 16 | R_C | Oscillator bias resistor | 10M | 0.25W | 1 | AXIAL | Fig.13 CD4060 datasheet |
| 17 | C1,C2 | Crystal load capacitor | 18pF | NP0 | 2 | RADIAL | CL=(18*18)/(36)+3.5=12.5pF |
| 18 | C_BTN_SET..C_BTN_MSTRST | The capacitor of the key difference | 1uF | X7R | 5 | RADIAL | With 100k and Schmitt CD4093 |
| 19 | C_POR | The reset capacitor turns on | 10uF | 16V | 1 | RADIAL | Reset pulse ≈0.87s |
| 20 | D2 | POR drain diode | 1N4148 | - | 1 | DO-35 | Anode=POR_N, Cathode=VCC |
| 21 | D1 | Reverse polarity protection diode | 1N4007 | - | 1 | DO-41 | Series with power input |
| 22 | C_IN1 | Regulator input capacitor | 0.33uF | film/ceramic | 1 | RADIAL | According to datasheet 7805 |
| 23 | C_IN2 | Input electrolyte capacitor | 100uF | 25V | 1 | RADIAL | near pin 1 of U16 |
| 24 | C_OUT1 | Regulator output capacitor | 100nF | ceramic | 1 | RADIAL | Stabilization 7805 |
| 25 | C_OUT2 | Output electrolytic capacitor | 100uF | 16V | 1 | RADIAL | Near the 3rd pin of U16 |
| 26 | C_BULK | Storage capacitor board | 470uF | 16V | 1 | RADIAL | Preventing rail from falling when segments are turned on |
| 27 | C_BYP1..C_BYP15 | Bypass capacitor of each IC | 100nF | ceramic | 15 | RADIAL | Attached to VDD/VSS of any logic IC |
| 28 | SW_SET,SW_HOUR,SW_MIN,SW_SECRST,SW_MSTRST | tact key | SPST-NO | 6x6mm | 5 | 4-pin | SET / HOUR+ / MIN+ / SEC RESET / MASTER RESET |
| 29 | LED1,LED2 | Red Colon LED | Vf≈2.0V | 5mm | 2 | LED | 1 Hz flashing |
| 30 | J1 | Power connector | 9-12V DC | - | 1 | 2-pin | DC jack or screw terminal |

Sum of resistances: 42+2+1+6+1+1 = **53**. Sum of capacitors: 18p×2 + 100n×16 (15 bypass + C_OUT1) + 0.33µ×1 + 1µ×5 + 10µ×1 + 100µ×2 + 470µ×1 = **28**.
Compatible replacements: CD4060B≡HEF4060B≡MC14060B; CD4026B≡HEF4026B; CD4013B≡HEF4013B; CD4081/4071/4093 ≡ HEF4081/4071/4093; 7805≡LM7805≡MC7805≡L7805CV (same TO-220 pinout: 1=IN,2=GND,3=OUT); Display: Any ten-pin CC with pinout table (SC52-11EWA approved; SA52-11EWA **common anode and should not be used**).

---

## 12 calculations (frequency, current, timing, heat)

**Frequency:** 32768 = 2^15 Hz. Q14 = ÷2^14 = 2 Hz. ÷2 (FF1) = 1 Hz. The first high edge occurs exactly 1,000 s ** after the release of POR** (ie t≈1.87 s from turn-on) (exact cycle proof). Long-term error = crystal error (±20 ppm typ → ≈1.7 s/day).

** crystal load: ** `CL = C1·C2/(C1+C2) + Cstray = 9p + 3.5p = 12.5p` → select crystal with CL=12.5pF; C1=C2=18pF NP0. R_S=220k drive limiter; R_C=10M bias (Fig.13).

**segments:** CD4026 @5V guarantees IOH≥1.6mA at VO≥2.5V. Display Vf @1.5mA ≈1.8–1.9V (datasheet curve; typ 2.0V @20mA). `I = (VO−Vf)/R = (2.5−1.9)/470 ≈ 1.3mA` to `(2.6−1.8)/470 ≈ 1.7mA` → 470Ω safe and visible (Iv min 3000µcd@10mA → ≈450µcd@1.5mA). Worst digit "8": 7x1.7 ≈ 12mA per IC ≪ package limit.

**Colon:** `I_LED = (5−2.0−0.2)/1k ≈ 2.8mA` each LED; `IB = (5−0.7)/10k = 0.43mA`; forced β = 5.6/0.43 ≈ 13 ≪ hFE(min)=100 → deep saturation, VCE≈0.2V.

**current budget:** typ: 6 digits × ~4.3 segments × 1.5mA ≈ 39mA + colon 5.6mA + logic <1mA ≈ **45mA**. worst ("88:88:88" + colon): 42x1.7+5.6+1 ≈ **78mA**.

**7805 temperature (RθJA=65°C/W without heatsink):**
- @12V: `P=(12−0.7−5)×0.078 = 0.49W → ΔT≈32°C → Tj≈57°C` ≪ 150°C ✔
- @9V: `P=(9−0.7−5)×0.078 = 0.26W → ΔT≈17°C` ✔
- Example out of range @24V: `P=(24−0.7−5)×0.078=1.43W → ΔT≈93°C → Tj≈118°C` — near limit; Therefore, the working range of 9-12 V is announced.

**Timing:** Section 7 table (pulses 675/550/800 ns typ vs 220/120 ns minimum). Debance: 87 ms release, POR: 0.87 s. Direct carry delay: only the IC's own t_CARRY (typ 250ns) which is the internal clean edge.

---

## 13) Key waveforms

(interactive version in `visuals/circuit_lab.html`)

```
t(s):        0(reset release) 0.25  0.5   0.75  1.0   1.5   2.0
CLK2HZ(Q14): ____/‾‾‾\____/‾‾‾\____/‾‾‾\____        2Hz
CLK2HZ_INV : ‾‾‾‾\____/‾‾‾\____/‾‾‾\____/‾‾ Inverse
CLK1HZ : ‾‾‾‾‾‾‾‾‾\_________/‾‾‾‾‾\______ First ↑ exactly 1.0s
C_SU : (after 10 edges) ↑ at 9→0 transition, 0.1Hz square
D6_ST : ____/‾(675ns typ)\____ at moment 59→60; Both U4 reset and U5 clock
RST_GLOBAL : ‾‾‾‾‾‾‾‾‾‾‾‾‾\_______ (0.87s from power on)
BTN_SET_n : ‾‾‾\_(compressed)_/‾‾‾ with analog bounce; BTN_SET = clean pulse +87ms sequence
COLON: on/off with 1Hz (0.5s half-cycle)
```

---

## 14) Construction on the board (lacquered wire, point to point)

The build reference is **[physical_wiring.html](../visuals/physical_wiring.html)** and its twelve-page PDF:

1. The actual arrangement of 115 components with physical dimensions on a board of about 270 x 183 mm; ICs are soldered onto sockets, crystal/LEDs/capacitors with bent leads, SMD parts (CD4060) and soldered with lacquered wire.
2. First, two +5V rails and two GND rails are drawn with bare wire; Feed pins and bypass capacitors are soldered directly to the rail.
3. Dimension of 253 lacquered wires point by point, exactly in the order of 391 steps of the schematic; Each wire has a number, “from pin → to pin” and cut length. No two wires overlap and it is safe to cross another wire perpendicularly due to the insulating varnish.
4. At the end of each section there is a specific test (5 volts on the rail → Colon blink → counting digits); Do not close the next section until that failed test.
5. If you are working from the solder side, the "View Back" button will mirror the schematic so that the footings are exactly what you see.

---

## 15) Final test checklist

| # | scenario | waiting | Observation method |
|---|---|---|---|
| 1 | light up | 00:00:00 then first tick in 1.0s | Scope CLK1HZ + display |
| 2 | 00:00:00→00:00:10 | Continuous counting without jumps | Display + analyzer |
| 3 | 00:00:58→00:01:02 | Passing 59 → 00 minutes +1, 00 seconds | analyzer on D6_ST/CLK_MU |
| 4 | 00:59:58→01:00:02 | D6_MT one pulse; +1 hour | analyzer |
| 5 | 23:59:58→00:00:02 | D24 one pulse; all zero | analyzer |
| 6 | SET then MIN+ x3, HOUR+ x2 | Only change minutes/hours; ice seconds | Display |
| 7 | Simultaneous pressing of HOUR+ and MIN+ in SET | both increase once; No interference | analyzer |
| 8 | Hold MIN+ | Only +1 | Display |
| 9 | SEC RESET during counting | 00 seconds, minutes/hours intact | Display |
| 10 | MASTER RESET during counting | 00:00:00 and a clean start | analyzer RST_GLOBAL |
| 11 | power-cycle (off <100ms then on) | Full POR again | Scope POR_N |
| 12 | slow power-supply ramp (100ms) | Reset until rail stability continues | Scoop |
| 13 | Key bounce (ideal switch simulation + real test) | A clean pulse | BTN raw vs out scope |
| 14 | 25-hour performance | 90061 seconds without loss/extra carry | Compare with reference (same as verify.js) |
| 15 | Colon | 1Hz blink, equal half cycle | Scope COLON_K |
| 16 | total current | ≤80mA worst | Ammeter series with source |

Status: Lines 1-10 and 14 logically verified in JS; **All rows on the actual board have not yet been executed** (section 0).

---

## 16) Error analysis (cause / effect / detection / fix)

| error | effect | diagnosis | fix |
|---|---|---|---|
| Wrong pinout (eg 7805 or 2N3904) | Malfunction/Damage | Comparison with the manufacturer's datasheet | The table of section 4 is only from the official datasheet |
| Reset polarity is reversed | The counter does not reset or is always reset | POR test | All resets are marked as Active HIGH |
| Wrong clock edge | Half/double count | analyzer | CD4013/CD4026 top edge; INHIBIT=0 |
| Incomplete division (Q14 without ÷2) | 2Hz → double fast clock | Frequency meter | FF1 + inverter U15/4 |
| AND/OR shift | Decode always 0/1 | Accuracy table | Section 6 |
| MOD-6 wrong (reset in 5 or 7) | 50 or 70 minutes | Boundary test | Decode e·f·g uniquely on {0..6} |
| MOD-24 wrong | Show 24 hours | Test 23:59:59 | D24=HT2·HU4 |
| Short carry (<220ns) | The missing increment | Pulse width scope | calculation of section 7; Backup CD4538 |
| Invalid reset (pulse <120ns) | Incomplete reset | Scoop | the same |
| Uncertain POR | Random start | Ramp/cycle test | RC=1s + Schmitt + discharge diode |
| Floating entrance | Random behavior/consumption | Netlist inspection | All entrances are closed; unused→GND |
| CMOS output overload | VO drop/warm-up | current calculation | 470Ω → ≤1.7mA/segment |
| LED overcurrent | Burning LED | Calculate | 1k colon, 470 segments |
| SET interference with the clock | Leap seconds in setting | analyzer | CLK_SEC gate with nSET_MODE |
| Gate delay in common reset | Glitch/double counting | Analysis of section 7-3 | Johnson + monotonic decoding |
| Launch Crystal | Stop the time source | Scope XTAL_A | R_C/R_S according to Fig13; Correct CL |
| Rail crash when turning on segments | false reset | VCC scope | C_BULK 470µ + bypass per-IC |
| **CD4518+CD4511 (rejected method)** | Asynchronous decoding glitch on transition 7→8 (two bits at the same time) | Skew analysis | **rejected**; Replacement: Johnson CD4026 |
| **diode-logic for reset/carry summation (rejected) ** | voltage drop + polarity dependent on diode direction; Weak HIGH level for CMOS | Calculation of VOH | **rejected**; Sum only with OR (CD4071) |
| wire-ORing the outputs | contention | inspection | prohibited; All combinations are OR gates |

---

## Attachment: Delivered files

| file | content |
|---|---|
| `netlist/netlist.csv` | 484 pin → net (the only reference for making) |
| `netlist/nets.csv` | 137 nets |
| `netlist/bom.csv` | BOM according to the schematic |
| `visuals/physical_wiring.html` + PDF | Point-to-point construction physical wiring layout (board + varnished wire) with 391 steps |
| `netlist/gen_netlist.py` | Production unit source + sanity checks |
| `sim/verify.js` | 25-hour logic verification + limits + set/reset |
| `sim/divider_check.js` | Time base phase/frequency proof |
| `visuals/circuit_lab.html` | Full interactive schematic + net-oriented live model + waveform |
| `research/` | Official datasheets + renderings of verification pages |

Datasheet sources: TI CD4060B (SCHS049C), TI CD4026B, TI CD4013B, TI CD4081B/CD4071B/CD4093B, ON Semi MC7800 (mc7800-d), Kingbright SC52-11EWA (DSAC0696).

</div>
