# Glossary

> Plain-words first, then the precise meaning. Terms are alphabetical.

| Term | Plain words | Precise meaning |
|---|---|---|
| **Adapter (library adapter)** | A "dictionary" that teaches ts-lean what a library's functions mean | Front-end registry entries (by declaration origin) + a Lean model module (`TsLean.Lib.*`) + DRT arbitraries for that library (P5) |
| **Aeneas / Charon** | The Rust → Lean tools we copy the design of | Charon: rustc driver → LLBC JSON IR. Aeneas: LLBC → pure Lean. Our analogues are `@ts-lean/front` + TSIR, and `@ts-lean/translate` |
| **ASSUMED** | "We trust this without proving it, and we say so" | A trust point recorded in the report's assumption register (type assertion, external contract, realm assumption, number-model premise) |
| **Backward function** | "Give the toy back after painting it" | Translating mutation of a *uniquely owned* parameter as a function that returns the updated value, which the caller rebinds (Aeneas' `&mut` technique) |
| **BOUNDED(N)** | "The detective found no bug up to size N" | SMT result: no counterexample with all loop/recursion/collection bounds ≤ N |
| **Carrier** | The "box" every translated function's result lives in | `JsResult ε α := ExceptT (JsFault ε) Option α` |
| **CCR-EL-NNN** | A dated line in the change diary | Change control record in `spec/README.md`'s Document History (harness CC-P1) |
| **Census** | Counting how much real code we can handle | Per-declaration extraction statistics over a real codebase (qadi core; the generality corpus) |
| **DRT** | "Run both and compare" | Differential random testing: the same generated inputs run through the real TS and the Lean oracle; any mismatch is a translator bug |
| **Divergence** | The two answers differ | TS and Lean results differ on the same input (not counting Lean `fail`/`div`, which are out of model) |
| **ELIR** | The old intermediate language | Legacy IR in `src/elir.ts` (deleted at P7) |
| **Exactness** | "No hidden extra fields" | A value whose runtime keys equal its static type's keys. Required before reflective operations (ADR-EL-012) |
| **External** | Code we don't translate | An opaque callee: a generated `FunsExternal_Template.lean` entry plus a hand-written `FunsExternal.lean` (never overwritten) |
| **Facade (`TsLean.Spec`)** | One stable door to Lean's proof machinery | Wrapper tactics and spec lemmas so user proofs survive Lean API churn (R-1) |
| **fail vs throw** | "The program threw" vs "we left the safe zone" | `throw` = a JS exception, modelled faithfully and catchable. `fail` = the model can't represent the result (e.g. unsafe integer); proving `≠ fail` is an obligation |
| **Front-end** | The part that reads TypeScript | `@ts-lean/front`: TS 7 checker → TSIR |
| **Grid test** | A big table of "JS says X" checks | Node computes results for a grid of inputs; a script turns them into Lean `#guard`s, so `lake build` fails on any disagreement |
| **JsNum** | How we store JS numbers in Lean | `int (i : Int) \| frac \| nan \| posInf \| negInf`, with checked safe-integer arithmetic (ADR-EL-008) |
| **JsString** | How we store JS strings in Lean | UTF-16 code units (`Array UInt16`), so lengths, indexes and sort order match JS (ADR-EL-009) |
| **Lean oracle** | The Lean translation, runnable | A native executable built from generated Lean that answers DRT queries over JSON lines |
| **Legacy** | The current effect-lean pipeline | `src/` + `tools/tsgoparse` + `lean/EffectLean` + `proof/Proof` + legacy goldens |
| **Origin** | Where a name really comes from | The declaration's package/module/export, resolved by the checker (EV-18), never guessed from text |
| **Parity** | "The new one can do at least what the old one did" | Every legacy-accepted fixture is accepted by the new pipeline or has a justified refusal |
| **PROVEN** | The teacher checked every case | A Lean kernel-checked theorem using only standard axioms |
| **Realm assumption** | "Nobody has secretly changed the rules" | e.g. built-ins aren't monkey-patched; no Proxies; no getters on data types; stated in every report |
| **REFUTED** | "We found a real bug" | A counterexample confirmed by replay on the real TS |
| **Strangler fig** | Build the new house next to the old one, then move in | Migration where legacy and new pipelines coexist until cutover (P7) |
| **TESTED(K, seed)** | "A million run-and-compare tests matched" | DRT evidence level |
| **Tier 1 / Tier 2** | Easy toys / shared toys | Tier 1: functional translation when ownership is proven, refuse otherwise. Tier 2: heap model for shared mutation (P8) |
| **TSIR** | The clean simple list | TypeScript IR: typed, versioned JSON (`tsir/0`) between front-end and translator |
| **TSL-E###** | Refusal codes | New-pipeline diagnostic codes (CONVENTIONS §5) |
| **TSL-xN (KPI ids)** | Scoreboard numbers | KPIs defined in `.research/09-kpis.md` (S = soundness, C = coverage, M = maintainability, P = performance, E = economics) |
