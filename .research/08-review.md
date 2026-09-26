# 08: Review (second pass): findings, corrections, decisions

Date: 2026-09-25 · Snapshot: HEAD `590c3de` · Evidence: [evidence/EVIDENCE-LOG.md](evidence/EVIDENCE-LOG.md) (EV-01…EV-12) · KPIs: [09-kpis.md](09-kpis.md) · Architecture: [10-c4-model.md](10-c4-model.md)

## Method

Two independent passes:

1. **Evidence pass (me).** Measured the repo, replayed the qadi census history from git, ran the real TS and the generated Lean on the same inputs, ran `tsc` over all fixtures, benchmarked both front-ends, and compiled Lean 4.34 spikes for every Lean feature the blueprint depends on.
2. **Adversarial pass (independent reviewer agent).** Fact-checked every external and internal claim in 01–07 against sources (GitHub API, papers, release notes) and attacked the technical soundness of 06/07.

I re-verified the reviewer's highest-impact claims myself before accepting them (lean4 PR #15290, `sortStrings` ordering, `NumberGuardErasure`, the missing LICENSE). Everything below is marked **Verified** (evidence ID) or **Reported** (reviewer; source given, not independently reproduced).

---

## 1. Verdict

**The ts-lean direction (Aeneas-style, checker-backed, DRT-validated) is confirmed by evidence.** Three findings about the current tool are each serious on their own:

| # | Finding | Evidence |
|---|---|---|
| 1 | The idiom-by-idiom approach has flattened out: **+0.75 declarations per commit** over the last 8 census rounds; 40.8 % of real qadi extracts, and 8/42 modules are refusal-free | EV-03 |
| 2 | The current model **diverges from the program**: the same ledger input gives balance **−2 in TS and 0 in Lean** | EV-04 |
| 3 | The current front-end **verifies code `tsc` rejects**: **10 of 47 fixtures** have strict type errors, including wrong Effect error channels and an unsatisfied service requirement | EV-05 |

But **the research docs 01–07 contained errors that would have misdirected the build.** The most serious one: the Lean verification API I called "the most stable option" was **deprecated yesterday** (EV-12). Those errors are corrected in place (§4), and the design contradictions are resolved into explicit decisions (§5).

---

## 2. Findings on the current product (effect-lean @ HEAD)

| ID | Sev | Finding | Status | Evidence |
|---|---|---|---|---|
| P-1 | **High** | `number → Nat`: subtraction saturates, fractions/NaN/∞ can't be represented; ledger theorems are about a different program | Verified | EV-04, `src/extract.ts:27-31` |
| P-2 | **High** | Extractor accepts ill-typed TS (10/47 fixtures) and trusts wrong declared types | Verified | EV-05 |
| P-3 | **High** | Growth is idiom-bound (≈20 % of the extractor is project-specific resynthesis) with diminishing returns | Verified | EV-02, EV-03 |
| P-4 | Med | **Vacuous guard theorem**: `NumberGuardErasure` proves `Number.isInteger(p) && p > 0` "reduces to positivity". The guard exists to reject non-integers, which the Nat model can't express, so the proof says nothing about why the code is written that way | Verified | `proof/Proof/NumberGuardErasure.lean` header + theorem |
| P-5 | Med | JS `.sort()` on strings is emitted as code-point order; JS uses UTF-16 code units | Verified | EV-11 |
| P-6 | Med | `===` is lowered to structural `=`, which is unsound for object identity if object-typed `===` is admitted | Reported (to check) | `src/emitLean.ts:363` |
| P-7 | Med | Non-deterministic extraction happened once (leaked narrowing state); caught only by a manual double run | Verified | EV-03 (`f7e7a4f`) |
| P-8 | Med | Curated-corpus KPIs look perfect (100 %) while real code sits at 40.8 %, so the dashboards overstate readiness | Verified | EV-08 vs EV-03 |
| P-9 | Med | Build depends on an unpinned Go binary built from a sibling TypeScript checkout | Verified | EV-01, TSL-M4 = 3 |
| P-10 | Low | No LICENSE file and no `license` in `package.json`; this blocks publishing the two packages | Verified | `ls LICENSE*` → none |
| P-11 | Info | The working tree keeps adding idiom recognizers (extract.ts 4,743 → 5,009 uncommitted; SUB-R 124 → 128). That's the growth pattern this research recommends stopping | Verified | `wc -l` working tree vs HEAD |

**Recommendation:** freeze new idiom rounds (CCR-EL-085+ style) until the P0 front-end lands. Each round now costs more than it returns (TSL-M1).

---

## 3. Findings on the research itself

| ID | Sev | Error in docs | Correction | Status |
|---|---|---|---|---|
| R-1 | **High** | 06/07: "`Std.Do` + `mvcgen`/`vcgen` is the most stable way… being renamed `mvcgen` → `vcgen`" | `mvcgen'` → `vcgen` (PR #14146, 4.33). **`Std.Do` proof mode deprecated 2026-09-24** (PR #15290); `vcgen` moves to `Std.WP`, still gated by `experimental.vcgen`. `mvcgen` prints "experimental… avoid in production" on 4.34 | Verified (EV-07, EV-12); fixed in 06/07 |
| R-2 | **High** | 07 §5: checked-Int "closes" the number gap | It covers **operations only**. **Inputs** (1.5, NaN, ±∞, −0) still need a domain rule. `%` ≠ Lean `%`, `/` ≠ Lean `/`, −0 and ToInt32 bitwise ops were unspecified | Reported (sound reasoning); fixed in 07 §5 |
| R-3 | **High** | 07 §3: "immutable data is free" | False under JS identity (`===` on objects, object keys in Map/Set) and excess properties (structural typing is observable via keys/spread/stringify) | Reported; fixed in 07 §3 |
| R-4 | **High** | 03/06/07 give three incompatible loop strategies (fold / `for` + invariants / `partial_fixpoint`) | One decision, D-1 below | Fixed |
| R-5 | Med | 07: "ICFP 2022 proves the borrow checker" | **ICFP 2024**, "Sound Borrow-Checking for Rust via Symbolic Semantics" (doi 10.1145/3674640), covering LLBC symbolic semantics, not the full translation | Reported; fixed |
| R-6 | Med | 06/07: DRT "catches `number → Nat` automatically" | Only if generators emit negatives *and* the decoder reports the failure; JSON comparison also loses −0/NaN/undefined/identity/post-state | Reported; fixed (D-8) |
| R-7 | Med | Competitors understated | LemmaScript: 25 listed case studies incl. brownfield OSS (hono CVEs, casbin, xyflow, Infisical); Lean backend on forked Velvet/Loom at Lean 4.24; uses ts-morph (TS 5); `number` → unbounded `Int`. Strata: Python front-end moved to `Strata-Python`, a Java verifier `jverify`, and Laurel already has heap parameterization, exception elimination and coroutine passes; toolchain 4.29.1 | Reported (sources in reviewer report); fixed in 06 §1 |
| R-8 | Med | 05: Cedar "~900 LOC Lean model for ~13.7k LOC Rust"; "~5 µs/case"; cedar-wasm 4.9 | 897 Lean vs **4,877** Rust prod (evaluator+authorizer); **6 µs median** Lean vs 10 µs Rust; cedar-wasm **4.13.0** | Reported; fixed in 05 |
| R-9 | Low | 01/03/06: "`synN` called 92 times" | 92 **lines** / 139 occurrences; all counts are `grep -c` line counts at HEAD | Reported; fixed in 01 |
| R-10 | Low | 07: "Lean is Aeneas's most mature backend" | README: "most mature backends are Lean **and HOL4**" | Reported; fixed |
| R-11 | Low | 06: test262 as a broad regression net | test262 relies on harness files, descriptors, Proxies, Symbols and realms; only a small hand-curated subset is usable | Reported; fixed (KPI TSL-S7 scoped) |
| R-12 | Low | 04: 86 ms from one run on one fixture | Superseded by EV-06 (47 files, 216 ms with types); project-scale IPC cost still unmeasured → TSL-P2 | Verified |

---

## 4. Corrections applied to earlier docs

- **05:** Cedar figures and the cedar-wasm version corrected. The whole doc stays marked superseded.
- **06:** §1 prior-art rows for Lean core, LemmaScript and Strata corrected; §3.5 rewritten to point at D-1/D-2; §4 comparison re-weighted (Strata already has heap/exception passes).
- **07:** ICFP 2024; "Lean and HOL4"; §3 Tier 1 hazards list; §5 number domain and operator semantics; §2 table rows for loops and VC generation. A banner points to this review.
- **01:** count wording.

(The edits are in the files. Each changed doc carries an "Errata (08)" note at the top.)

---

## 5. Design decisions (resolving the contradictions)

| ID | Decision | Rationale / evidence |
|---|---|---|
| **D-1 Loops** | `for…of` over finite arrays/ranges → Lean `for` in `JsResult`, proved with loop invariants. `while` / `for(;;)` / general recursion → local defs with `partial_fixpoint`. **`JsResult := ExceptT JsFault Option`** (core `MonoBind` works; plain `Except` doesn't). Inherited limits, as in Aeneas: no `return` from nested loops, no labeled outer `break` in v1. Also: **JS `for…of` over an array is live** (sees pushes during iteration), so loops that mutate their own iterable are refused | EV-07; reviewer T6 |
| **D-2 VC generation** | Target `Std.WP` + `vcgen` (the post-#15290 API), behind a thin TsLean spec-lemma layer so user proofs don't call proof-mode tactics directly. Pin Lean per release and run a canary on the next RC | EV-12, TSL-E4 |
| **D-3 Numbers** | `JsNum := int (i : Int) \| nonInt` (an opaque tag covering fractional, NaN, ±∞, −0), so guards like `Number.isInteger` have real semantics. `+ - *` are checked (`fail` outside ±(2^53−1)); `%` → `Int.tmod` (0 divisor → `nonInt`); `Math.floor(a/b)` → `Int.fdiv`, `Math.trunc(a/b)` → `Int.tdiv`; `/` otherwise → `nonInt`; bitwise → ToInt32 wrap model; −0 carried where observable (`Object.is`, `1/x`) or refused. Every numeric **input** is either `JsNum` (full) or carries an explicit safe-int assumption in the report | EV-04, P-4, reviewer T1/T2 |
| **D-4 Identity** | Tier 1 allows `===`, `Map`/`Set` keys and `includes`/`indexOf` **only on primitive-typed operands**; object identity is refused (Tier 2 heap later). Audit the current `===` lowering (P-6) | reviewer T3 |
| **D-5 Structural typing** | Reflective operations (`Object.keys/entries`, spread, `JSON.stringify`, `for…in`, `in`) on a value whose static type isn't exact are refused or recorded as an "exactness" assumption | reviewer T4 |
| **D-6 Realm assumptions** | Every report states: builtins unmodified; no Proxies; no accessors/`valueOf` on data types; no cross-`await` shared mutable state; bounded recursion depth (no `RangeError` stack overflow). A mutated argument's **post-state on the `throw` path** is part of the backward function (JS keeps partial mutations). Externals/contracts declare `modifies` / `captures` | reviewer T5 |
| **D-7 Exceptions** | `throw` payload typed per function as the sum of thrown types (from effect analysis); `catch (e: unknown)` refused unless it only rethrows | reviewer T7 |
| **D-8 DRT encoding** | Canonical tagged value encoding (−0, NaN, ±∞, undefined vs missing, object identity ids, post-state of mutated args); heap-graph generators with shared references to exercise the ownership refusals; tabulated finite functions for function-typed inputs; Lean `fail`/`div` classified as "out of model", not divergence. Report generator coverage, and budget for bugs DRT misses (Cedar Table 4) | reviewer T10; Cedar paper |
| **D-9 Strings** | `JsString := Array UInt16` with a `String` view for proofs. Phase-1 scope: `===`, concat, length, slice, `startsWith`, UTF-16 comparison. Regex/Intl/locale refused. Fix P-5 in the current tool now | EV-11 |
| **D-10 Types** | Monomorphize generics by default (as Charon optionally does); conditional/mapped/template types evaluated by the checker at instantiation; non-discriminated unions refused; overloads use `getResolvedSignature`; class inheritance / `instanceof` / `#private` refused in v1 | reviewer T9 |

---

## 6. Risks and resourcing (previously missing)

### 6.1 Effort estimate (person-months, experienced Lean + TS engineers)

These are order-of-magnitude figures, anchored on the reference efforts: Cedar's 1.7k-LOC Lean model took a dedicated team; SymCrypt runs ≈14:1 Lean:Rust; Aeneas + Charon are multi-year research programmes.

| Phase | Scope | Estimate |
|---|---|---|
| P0 | front-end on TS 7 API, TSIR v0, strict gate, census retarget | 1.5–2.5 PM |
| P1 | TsLean core: JsResult, JsNum (D-3), JsString (D-9), WP instances, spec-lemma layer (D-2) | 2–4 PM |
| P2 | translator (D-1, D-10), External templates, regeneration guard, port of 46 proof files / 4,468 LOC | 3–5 PM |
| P3 | ownership analysis Tier 1 (D-4…D-6) | 2–4 PM |
| P4 | DRT harness (D-8) + curated test262 subset | 1.5–3 PM |
| P5 | adapters (Effect, Promise), Map/Set/JSON | 2–3 PM |
| P6 | generality corpus + coverage report | 1–2 PM |
| **P0–P6** | | **≈ 13–24 PM** (e.g. 2–3 people over 6–9 months) |
| P7 | Tier 2 heap model | research-grade; 6+ PM |

Skills needed: Lean metaprogramming and domain theory (CCPO/admissibility for `partial_fixpoint` + WP), ECMA-262 semantics, TS checker internals, property-based testing. The proof burden on *users* is the adoption bottleneck; consider AI-assisted proving from P2 on (the Aeneas ecosystem is investing there: arXiv 2605.30106).

### 6.2 Risk register

| Risk | L | I | Mitigation | KPI |
|---|---|---|---|---|
| Lean VC API churn (`Std.Do` → `Std.WP`) | High | High | D-2 isolation layer; per-release canary | TSL-E4 |
| TS 7 `unstable` API changes (shape *and* checker behavior) | Med | Med | exact pin; thin adapter; nightly job on TS 7.x latest; goldens | TSL-S6, P1 |
| IPC cost at project scale | Med | Med | batched checker calls; benchmark qadi end-to-end at P0 | TSL-P2 |
| Toolchain fragmentation (repo 4.34 / Aeneas 4.31 + Mathlib / Strata 4.29.1 / LemmaScript 4.24 / Velvet 4.34) | High | Med | borrow *designs*, not code; no Mathlib in TsLean core (keeps `lake exe` DRT oracle builds fast) | TSL-M4 |
| Competition (LemmaScript incumbent in "verify TS"; AWS Strata could add TS) | Med | High | differentiate (§7); consider collaboration | — |
| JS semantics long tail (D-6 assumptions too broad for real apps) | High | Med | measure refusal reasons on the generality corpus; prioritise by frequency | TSL-C3, C5 |
| Scope creep back into idioms | High | High | freeze idiom rounds; gate TSL-M2 = 0 % after P2 | TSL-M1, M2 |
| Licensing | Low | Med | add LICENSE before the package split; check ECMA-262/test262 notices | — |

---

## 7. Positioning (why ts-lean, given LemmaScript and Strata)

| | LemmaScript | Strata (+ Laurel) | **ts-lean (proposed)** |
|---|---|---|---|
| TS front-end | ts-morph (TS 5 API) | none for TS yet | **TS 7 checker, strict gate (TSL-S1)** |
| Number model | unbounded `Int` (fractions → real) | n/a | **JsNum with explicit non-integral/NaN domain (D-3)** |
| Target | Dafny (primary) / Lean via forked Velvet (4.24) | Laurel IVL → SMT | **core Lean, foundational, no SMT in the TCB** |
| Translation validation | — | — | **built-in DRT (D-8, TSL-S3)** |
| Effect / FP-TS ecosystems | no | no | **adapters (Lib/Effect)** |
| Evidence / assumptions report | minimal | — | **assumption register + traceability (existing product layer)** |

If these differentiators can't be delivered, the fallback is to contribute a TS front-end to Strata, or collaborate with LemmaScript, instead of building a third tool.

---

## 8. Corrected phase exits (fixing 07 §8)

- **P0:** add `function*`/generator lowering to TSIR (8 fixtures use `Effect.gen`); retarget the census.
- **P2:** exit is "all **non-Effect** pilot theorems re-proved over JsResult/JsNum". Effect-based theorems move to the **P5** exit.
- **P1:** built on `Std.WP` + `vcgen` (D-2), not `Std.Do`.
- All phases: KPI gates as in [09](09-kpis.md).

## Sources added by this review

- lean4 PR #15290 (2026-09-24) and #14146 (2026-06-22), via `gh api repos/leanprover/lean4/pulls/{15290,14146}`
- Ho, Fromherz, Protzenko, *Sound Borrow-Checking for Rust via Symbolic Semantics*, ICFP 2024, https://dl.acm.org/doi/10.1145/3674640 (arXiv 2404.02680)
- Cedar paper Table 1 / performance section, arXiv 2407.01688
- TypeScript Design Goals, https://github.com/microsoft/TypeScript/wiki/TypeScript-Design-Goals
- Strata org repos (Strata-Python, jverify), https://github.com/strata-org
- LemmaScript README / SPEC.md, https://github.com/midspiral/LemmaScript
- Lean recursive definitions (`partial_fixpoint`, `Init.Internal.Order`), https://lean-lang.org/doc/reference/latest/Definitions/Recursive-Definitions/
