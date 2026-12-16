<div dir="ltr">

> 🌐 **Language:** [English](ring_vs_cmos_en.md) · [Русский](ring_vs_cmos_ru.md) · [فارسی](ring_vs_cmos_fa.md)

# Comparison of discrete ring clock (image reference) with CMOS version

> This document compares the **ring-counter** architecture seen in the reference image (built-in discrete clock) with the CMOS version (`digital-clock`) and also with our own binary discrete version.
> The ring version numbers are **order estimates** (from the image architecture), not exact netlist counts; The definitive number requires the creation of a circular netlist. CMOS and discrete binary numbers are calculated from the actual netlist.

---

## 1) Ring reference architecture (from the image)

| Block | Implementation |
|---|---|
| The basis of time | 32.768kHz crystal + 15-step division → 1Hz |
| seconds | Cascade of rings 5 ​​x 4 x 3 = 60 (without showing seconds) |
| minutes | Circle 10 (units) × circle 6 (tens) = 60 → diode decoder → central display |
| hour | 12-step ring; Each step turns on a display on the perimeter of the circle |
| 7-segment decoding | Diode-OR direct from loop lines (each stage = one value) |

Number of loop/division steps ≈ 15 (divisions) + 12 (seconds) + 16 (minutes) + 12 (hours) = **55 steps**.
Number of displays ≈ **14** (12 hour rings + 2 minute digits). Seconds are not displayed.

---

## 2) Three-way comparison table

| Criterion | CMOS (`digital-clock`) | ring discretization (reference) | binary discrete (us) |
|---|---|---|---|
| IC | 16 | **0** | **0** |
| parts (whole) | **115** | ≈600–1200 (estimated) | **1430** |
| Transistor | 1 | ≈200-100 (estimate) | **169** |
| Display | 6 (HH:MM:SS) | 14 (12 clock rings + 2 minutes) | 6 |
| Show seconds | ✅ | ❌ | ✅ |
| count stability | **high** (logic inside the IC) | **good** (one-hot, without race reset) | **weak** (race reset + steering bug) |
| Adjustment/calibration points | Low (oscillator/displacement according to the datasheet) | Average (bias, ring seed, discrete division) | Many + known bugs |
| construction time | 10-20 hours | ≈80-150 hours (estimated) | 100-200 hours |
| cost | ~$20 | ≈$60–100 (estimate) | ~$80 |
| power | ~0.6W | ≈1–2W (estimate) | ~1.2–1.5W |
| precision | Crystal (±several s/day) | The same crystal | The same crystal |
| Verification status | Simulation logic | made in reference (bench) | Only logic ✅, analog ❌ |

---

## 3) Why is the loop more stable than our binary, but still lower than CMOS

** circular against our binary: **
- A "1" token rotates in the ring; Each stage is set with the previous neighbor and cleared with the next neighbor → local transition, **without racing global reset pulse**. This removes the same race that was present in our binary (R10/R6/D24).
- Decode = diode-OR of an active line; No Mainterm Matrix, no Carey Glitch.
- The loop cell is a simple latch, not an edge-sensitive steering TFF → it doesn't have our diode/match direction bug.

**Ring vs CMOS:**
- CMOS manages all races **inside IC**; Outside, only the standard oscillator/debance/POR of the datasheet remains → the least set-up and the most reproducibility.
- The loop is still discrete analog: biasing each stage, **seeding token on power-up** (stuck if the loop doesn't come up empty/multi-token), 15-stage discrete divider, and crystal startup → requires per-unit setup/bench.
- So the loop solves the "binary stability problem" (the reference works), but it doesn't come close to CMOS repeatability.

---

## 4) functional difference (comparison fairness)

- Shows the hour reference as the **light position on the 12-dial ring** (watch face style), not the HH number; and ** does not have **.
- CMOS has six full HH:MM:SS digits.
- So the reference is weaker in terms of "representability" but more stable in terms of "counting architecture" than our binary.

---

## 5) Judgment

- **For practical build:** CMOS still wins — 115 parts, least setup, most stable, most complete display (HH:MM:SS).
- ** if you insist on discrete:** architecture **ring** is the right way (reference proves it works); Our binary was the wrong way (race + steering bug).
- **Educational/Artistic Value: ** Ring is the best discrete option — it both works and teaches the one-hot/ring concept deeply; But still ≈5-10x effort/cost of CMOS without benefit of accuracy.

**Honest reminder: ** circular numbers are estimates; CMOS and binary logic verified in simulation, analog none on our board. The loop reference works on its manufacturer's board, but we didn't build it.

</div>
