# ADR catalogue (to author in `spec/decisions/`)

> **Doc ID:** TSL-PLAN-ADR · **Version:** 1.1 · **Date:** 2026-09-26
>
> `spec/decisions/index.yaml` is empty at the baseline (`entries: []`). These ADRs take **ADR-EL-001…017, authored in this order** (018 to 024 were added by D-31 on 2026-12-26). Numbers are contiguous per EL-PROC-01 §3, and `check-registries` doesn't check gaps, so authors must. They're authored as **Proposed** by T-M0-10a (001–006), T-M0-10b (007–011) and T-M0-10c (012–017), using harness template T-5 (title = the decision sentence), registered in `index.yaml`, with one CCR row per batch cited in each ADR header. Each flips to **Accepted** in the listed phase exit, only after its **normative layer** (BEH-EL + INV-EL + scenario + traceability, harness CC-P3) has landed in the listed task. Nothing may cite a Proposed ADR as evidence of behaviour.

| ADR | Decision (the title sentence) | Source | Authored | Normative layer | Accepted by |
|---|---|---|---|---|---|
| ADR-EL-001 | The extractor grows by language constructs, never by project-specific idioms; idiom rounds are frozen | 08 P-3, EV-03 | T-M0-10a | T-M0-15 (ratchet) | T-M0-EXIT (qualified: process decision) |
| ADR-EL-002 | The code base is a pnpm workspace of `tsir`/`front`/`translate`/`drt`/`smt`/`cli` packages plus the `TsLean`/`TsLeanCorpus`/`TsLeanProofs` Lean libraries | ARCHITECTURE §2–3 | T-M0-10a | T-P0-22 | T-P0-EXIT |
| ADR-EL-003 | The front-end uses the TypeScript 7 checker API behind a single adapter module; tsgoparse is retired | 01–04, EV-06/19 | T-M0-10a | T-P0-22 | T-P0-EXIT |
| ADR-EL-004 | TSIR is a versioned JSON contract, defined with Effect Schema in its own package, between separately evolving front-end and translator | Charon paper | T-M0-10a | T-P0-22 | T-P0-EXIT |
| ADR-EL-005 | Library constructs are recognized by declaration origin, never by name text | EV-18 | T-M0-10a | T-P0-22 | T-P0-EXIT |
| ADR-EL-006 | Only type-valid input is verified: error-category diagnostics refuse; plugin suggestions are advisory; `strict` is required | EV-05, EV-20 | T-M0-10a | T-P0-22 | T-P0-EXIT |
| ADR-EL-007 | Translated code lives in `JsResult ε α := ExceptT (JsFault ε) Option α`; recursion and general loops use `partial_fixpoint` | EV-07/21/22 | T-M0-10b | T-P1-12 | T-P1-EXIT |
| ADR-EL-008 | JS numbers are `JsNum = int \| frac \| nan \| posInf \| negInf` with checked safe-integer arithmetic; −0 folds into 0 and sign-observing operations are refused | EV-04, EV-17 | T-M0-10b | T-P1-12 | T-P1-EXIT |
| ADR-EL-009 | JS strings are sequences of UTF-16 code units | EV-11 | T-M0-10b | T-P1-12 | T-P1-EXIT |
| ADR-EL-010 | `for…of` over finite collections becomes Lean `for`; other loops become the `partial_fixpoint` loop combinator; early exits are loop outcomes (amended by T-P2-32, CCR-EL-159) | 08 D-1 | T-M0-10b | T-P2-17 | T-P2-EXIT |
| ADR-EL-011 | Proofs reach verification-condition generation only through the `TsLean.Spec` facade | EV-12/21 | T-M0-10b | T-P1-12 | T-P1-EXIT |
| ADR-EL-012 | Tier-1 ownership: functional translation only under proven uniqueness; identity operations on primitives only; reflective operations require exactness; realm assumptions are declared | 08 D-4/5/6 | T-M0-10c | T-P3-09 | T-P3-EXIT |
| ADR-EL-013 | Generated, External and Proof files are separate; regeneration never overwrites hand-written files; no `axiom` in generated or library code | 07 §2, ARCHITECTURE §4 | T-M0-10c | T-P2-17 | T-P2-EXIT |
| ADR-EL-014 | Differential random testing with the `tsl-value/0` encoding is the translation-validation gate | 08 D-8 | T-M0-10c | T-P4-09 | T-P4-EXIT |
| ADR-EL-015 | Z3 is an untrusted analyzer; reports distinguish PROVEN, BOUNDED, TESTED, REFUTED and ASSUMED; kernel-checked SMT comes only through reconstructed proofs | 11-smt-z3 | T-M0-10c | T-PS-09 | T-PS-EXIT |
| ADR-EL-016 | Effect is a library adapter, not part of the core | 08 AD-10 | T-M0-10c | T-P5-08 | T-P5-EXIT |
| ADR-EL-017 | The product is renamed ts-lean and its scope is any TypeScript project | user direction 2026-09-25; **H-3** | T-M0-10c | T-P7-06 | T-P7-EXIT (after H-3) |
| ADR-EL-018 | `any` and `unknown` are one universal value that is tested at each typed use; a failed test is a fault (replaces clause (d) of ADR-EL-006 when P13 lands) | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P13-02 | T-P13-EXIT |
| ADR-EL-019 | A JavaScript number is a binary64 value, with proved shortcuts for safe integers (replaces ADR-EL-008 when P11 lands) | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P11-05 | T-P11-EXIT |
| ADR-EL-020 | State is threaded so that it survives a throw; a type is a value or an address for the whole program; identity of unknown objects is an unknown bit | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P12-03 | T-P12-EXIT |
| ADR-EL-021 | A class hierarchy is one closed sum with a dispatcher per method, and a method receives the whole object | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P12-05 | T-P12-EXIT |
| ADR-EL-022 | `await` is a yield point: facts about shared state are checked again after it | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P14-04 | T-P14-EXIT |
| ADR-EL-023 | External code has a contract with a witness that Lean checks and a test against the real package, or the default "any value or a throw" | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P11-25 | T-P11-EXIT |
| ADR-EL-024 | A TypeScript type has one Lean type in the whole program | [D-31](../../.tasks/decisions/D-31-coverage-programme.md) | T-P6-331 | T-P6-333 | T-P6-EXIT |

*Sources: [.research/08-review.md](../../.research/08-review.md), [.research/10-c4-model.md §6](../../.research/10-c4-model.md), [evidence log](../../.research/evidence/EVIDENCE-LOG.md).*
