# fixtures — pinned test corpora

> **Document Control**
>
> | Property       | Value |
> | -------------- | ----- |
> | Revision       | 1.21 |
> | Change History | 1.21 (2026-09-28): T-P0-14 — the TSIR golden directory lands: `fixtures/golden/tsir/` holds one canonical TSIR JSON per `fixtures/apps` module plus `manifest.json` (per-declaration outcomes incl. documented refusals, error diagnostics only — advisory diagnostics excluded per review I4); the freshness gate `node scripts/gen-tsir-goldens.mjs --check` (merge-gate 27, check-step 72) byte-compares regeneration against the committed goldens; the strangler-fig parity ledger lives at `.plan/reports/P0-parity.md`.<br>1.20 (2026-09-27): T-P6-01 — the generality corpus is vendored under fixtures/generality/ at pinned commits (compare-versions 497a7e0, luxon 4262a38, zod ca42965) via scripts/fetch-generality.sh with tarball-sha256 verification; H-4 criteria applied (pure logic, MIT, no DOM/IO), per-library tsconfig.ts-lean.json type-gates each tree, and license notices live in THIRD_PARTY_NOTICES.md. |
> | Change History | 1.19 (2026-09-27): CCR-EL-112 — the negative refusal corpus gains the object-identity probe (`E027-object-identity-eq.ts`, interface-typed `===` refusing with the new E027); the collective negative row's file count is corrected to the actual 36 while touching it. |
> | Change History | 1.18 (2026-09-27): CCR-EL-102 — all ten legacy fixture type defects are corrected without widening error contracts or hiding diagnostics; the baseline is now empty, affected golden triples are regenerated, and forced proof updates remain PROVEN. |
> | Change History | 1.17 (2026-09-26): CCR-EL-098 — strict fixture type-validity configuration and its shrinking file/code baseline become a fail-fast merge gate.<br>1.16 (2026-09-24): CCR-EL-042 — decision-fold app born (the binary AllOf/AnyOf decision tree; the first two-recursive-field fixture); goldens triple generated.<br>1.15 (2026-09-24): CCR-EL-041 — policy-trees app born (the recursive OR-chain; the first self-recursive fixture the emitter lowers with machine-checked termination); goldens triple generated.<br>1.14 (2026-09-23): CCR-EL-040 — INV-QD-021 explanation fragments added to predicate-agreement (node-count correspondence + totality theorems).<br>1.13 (2026-09-23): CCR-EL-039 — predicate-agreement app born (INV-QD-018 leaf + composition agreement, fixed shapes).<br>1.12 (2026-09-23): CCR-EL-038 — evaluator-kernels app born (INV-QD-014/005/010); SUB-R-021 top-level values; bool IR node.<br>1.11 (2026-09-23): CCR-EL-037 — label-lattice gains joinLabel/meetLabel; differential extended to the lattice laws; goldens regenerated (SUB-R-020 .filter).<br>1.10 (2026-09-23): CCR-EL-034 — DP-P05 differential harness born (tests/differential/): the real qadi SecurityLabel vs the corpus model, 2072 deterministic pairs, mutation-verified.<br>1.9 (2026-09-23): CCR-EL-033 — combining-algorithms app born (INV-QD-016/017 kernels); goldens regenerated with deriving Inhabited (emitter fix: Option.get! needs it).<br>1.8 (2026-09-23): CCR-EL-032 — decisions-fail-closed app born (INV-QD-007/006 kernels: default resolvers + typed outage port).<br>1.7 (2026-09-23): CCR-EL-030/031 — label-lattice rows flip to delivered; symbolic INV-QD-015 proofs land over the goldens.<br>1.6 (2026-09-23): CCR-EL-029 — Phase-2 pilot kernel born (label-lattice: the qadi SecurityLabel lattice; INV-QD-015 proofs).<br>1.5 (2026-09-23): CCR-EL-020 — assumption side-files born (fixtures/assumptions/*.json, assumptions/0) for the P4 verification reports.<br>1.4 (2026-09-23): CCR-EL-016 — extraction-measurement corpus born (34 rule-tagged files: 15 positive covering R-1, 19 negative pinning exact E-codes); feeds the DoD 11 dashboard [KPI-res-01].<br>1.3 (2026-09-22): CCR-EL-008 — Use Case C corpus born (authorization-service app + ELIR/Lean goldens + AuthorizationSafety proofs); E-channel (Effect.fail → Except.error) lifted into the dialect; SharedWorld extended with the authorization domain; registry gap closed (ledger Lean golden registered).<br>1.2 (2026-09-22): Corpus apps rewritten in the extraction dialect (Effect.gen, MOD-EL-001); payment ELIR + Lean goldens registered; ledger ELIR golden registered (Lean emission deferred, DP-1) (CCR-EL-003).<br>1.1 (2026-09-22): First fixtures registered — reference apps and the shared world for the executed BDD subset (CCR-EL-002).<br>1.0 (2026-09-22): Layout created; zero fixtures (DP-0). |
> | Status         | Effective |
> | Author         | Effect Lean Engineering |

Rules (artifact 07 SPD-F2, binding): every fixture is (a) traced to ≥1 scenario/DoD id in the provenance table below — checked both directions by `check-traceability` from DP-1; (b) deterministic — fixed clock, fixed IDs, no network; (c) deep-frozen where shared; (d) named for its *content*, not its test.

A fixture is born only two ways: **planned** (written with its scenario, registered here in the same change) or **promoted** (a shrunk PBT failure becomes a named negative fixture plus a scenario — never a loosened property).

## Layout

| Directory | Holds | Consumers |
| --- | --- | --- |
| `apps/` | Pilot application sources under verification (versioned, pinned) | extraction, verification |
| `golden/` | Recorded IR/Lean outputs; diff targets for F07/F08 (BDD-S23…S29); `golden/tsir/` = canonical TSIR per apps module + manifest (T-P0-14) | step-map runner, `fixtures:update`, `gen-tsir-goldens --check` |
| `negative/` | Refusal corpus (promise-race, dyn-lookup, mutation, ext-service, …; BDD-S25/S30–S32) | extraction refusals, PBT promotion |
| `worlds/` | SharedWorld builders + frozen state archetypes for use-case features | cucumber layer |

## Type-validity ratchet

`node scripts/check-fixture-types.mjs` runs the pristine pinned TypeScript compiler with `fixtures/tsconfig.json`. `fixtures/type-baseline.json` is `[]`: every error-category diagnostic now fails the gate. Diagnostics outside `fixtures/apps/` remain configuration defects and may never be baselined. The initial 12 diagnostics in 10 files measured by EV-05 and registered by CCR-EL-098 were removed by CCR-EL-102.

## Provenance

| Fixture | Kind | Owning IDs | Determinism notes | Born via |
| --- | --- | --- | --- | --- |
| `apps/payment-service.ts` | app | BDD-S01, BDD-S02 (REQ-EL-001) | no clock; receipts sequential `R-NNN`; pure state transition | planned |
| `apps/ledger-service.ts` | app | BDD-S06, BDD-S08 (REQ-EL-002) | pure transitions; typed errors as values, never thrown | planned |
| `../features/step-definitions/SharedWorld.ts` (+ `SharedWorldLive.ts`) | world | REQ-EL-001, REQ-EL-002, REQ-EL-003 | fresh `Ref` per scenario via `WorldLive`; no `Date.now` | planned |
| `golden/payment-service.elir.json` | golden | BDD-S23-class (REQ-EL-001) | ELIR elir/0; byte-identical re-extraction verified | planned |
| `golden/payment-service.lean` | golden | REQ-EL-001 | emitted Lean; input to `effect-lean check` | planned |
| `golden/ledger-service.elir.json` | golden | BDD-S06/S08-class (REQ-EL-002) | ELIR elir/0; deterministic | planned |
| `golden/ledger-service.lean` | golden | REQ-EL-002 | emitted Lean; input to `effect-lean check` (DoD 7); registered late — gap closed at CCR-EL-008 | planned |
| `apps/authorization-service.ts` | app | BDD-S10, BDD-S11, BDD-S12, BDD-S13 (REQ-EL-003) | pure transitions; E channel exercised via `Effect.fail` — typed, never thrown | planned |
| `golden/authorization-service.elir.json` | golden | BDD-S10..S13-class (REQ-EL-003) | ELIR elir/0; byte-identical re-extraction verified | planned |
| `golden/authorization-service.lean` | golden | REQ-EL-003 | emitted Lean; input to `effect-lean check` (DoD 8) | planned |
| `golden/tsir/**` (+ `manifest.json`) | golden | REQ-EL-011-adjacent (T-P0-14, TSL-C1/TSL-S6) | canonical TSIR (`tsir/0`) per `fixtures/apps` module; regeneration is byte-identical (merge-gate 27); advisory diagnostics excluded (review I4) | planned |
| `corpus/positive/` (15 files) | corpus | MOD-EL-002 R-1 rules; KPI-res-01 | one minimal program per accepted rule; must extract 100% | planned |
| `corpus/negative/` (36 files) | corpus | MOD-EL-002 R-2 rules; §92 negative suite | one violation per file with `// expect-reject: E0xx`; exact-code match enforced | planned |
| `assumptions/*.json` (3 files) | assumptions | §17 P4 verification reports (DP-M08) | per-corpus declared assumptions (assumptions/0); embedded in el-report/0 | planned |
| `generality/compare-versions@497a7e0/` | generality | TSL-C3 (H-4: semver kind) | pure semver compare/validate, vendored at a pinned commit; upstream tests kept as DRT oracles | delivered (T-P6-01) |
| `generality/luxon@4262a38/` | generality | TSL-C3 (H-4: date-arithmetic kind) | date arithmetic core, vendored at a pinned commit; upstream tests kept as DRT oracles | delivered (T-P6-01) |
| `generality/zod@ca42965/` | generality | TSL-C3 (H-4: validation/parsing kind) | schema validation/parsing, vendored at a pinned commit; upstream tests kept as DRT oracles | delivered (T-P6-01) |
| `apps/label-lattice.ts` | app | INV-QD-015 (qadi/spec/invariants.md, DP-P02) | pure partial-order kernel; the security property is the partiality itself | delivered (CCR-EL-029) |
| `golden/label-lattice.elir.json` + `.lean` + `.map.json` | golden | INV-QD-015 | ELIR + emitted Lean + source map; byte-checked per merge | delivered (CCR-EL-029) |
| `apps/decisions-fail-closed.ts` | app | INV-QD-007, INV-QD-006 (qadi/spec/invariants.md, DP-P02) | default resolvers (RelationshipResolverNever, CurrentSubjectAnonymous) + the typed outage port | delivered (CCR-EL-032) |
| `golden/decisions-fail-closed.elir.json` + `.lean` + `.map.json` | golden | INV-QD-007, INV-QD-006 | ELIR + emitted Lean + source map; byte-checked per merge | delivered (CCR-EL-032) |
| `apps/combining-algorithms.ts` | app | INV-QD-016, INV-QD-017 (qadi/spec/invariants.md, DP-P02) | FirstApplicable + DenyOverrides rule walks; the pointwise subject-set batch | delivered (CCR-EL-033) |
| `golden/combining-algorithms.elir.json` + `.lean` + `.map.json` | golden | INV-QD-016, INV-QD-017 | ELIR + emitted Lean + source map; byte-checked per merge | delivered (CCR-EL-033) |
| `apps/evaluator-kernels.ts` | app | INV-QD-014, INV-QD-005, INV-QD-010 (qadi/spec/invariants.md, DP-P02) | three-valued history port + both polarity policies + the naive-inversion counterexample; allOf/anyOf; ERROR_CODES | delivered (CCR-EL-038) |
| `golden/evaluator-kernels.elir.json` + `.lean` + `.map.json` | golden | INV-QD-014, INV-QD-005, INV-QD-010 | ELIR + emitted Lean + source map; byte-checked per merge | delivered (CCR-EL-038) |
| `apps/predicate-agreement.ts` | app | INV-QD-018 (qadi/spec/invariants.md, DP-P02) | matcher/row-filter two-interpreter agreement: compileLeaf + runAll2/evalAll2/runAny2/evalAny2/runNegate/evalNegate | delivered (CCR-EL-039) |
| `golden/predicate-agreement.elir.json` + `.lean` + `.map.json` | golden | INV-QD-018 | ELIR + emitted Lean + source map; byte-checked per merge | delivered (CCR-EL-039) |
| `apps/policy-trees.ts` | app | INV-QD-018 trees tranche (qadi/spec/invariants.md) | recursive OR-chain: evalChain walks the left spine, first satisfied leaf grants, exhaustion denies — qadi's nested-Or in corpus form | delivered (CCR-EL-041) |
| `golden/policy-trees.elir.json` + `.lean` + `.map.json` | golden | INV-QD-018 trees tranche | ELIR + emitted Lean (signature-match + decreasing template) + source map; byte-checked per merge | delivered (CCR-EL-041) |
| `apps/decision-fold.ts` | app | INV-QD-005/018 decision tranche (qadi/spec/invariants.md) | binary AllOf/AnyOf decision fold over resolved leaves, deny by default — qadi's evaluateNode decision semantics in corpus form | delivered (CCR-EL-042) |
| `golden/decision-fold.elir.json` + `.lean` + `.map.json` | golden | INV-QD-005/018 decision tranche | ELIR + emitted Lean (multi-recursive-field decreasing template) + source map; byte-checked per merge | delivered (CCR-EL-042) |
| `tests/differential/label-lattice.differential.test.ts` | differential | INV-QD-015 (DP-P05, R1 mitigation) | real qadi SecurityLabel vs corpus model — 6 fixed witnesses (both orders) + 2000 seeded pairs; all four orderings asserted present; kills the swapped-effect mutation | delivered (CCR-EL-034) |
The `apps/` entries are the seed of the Phase-0 extraction corpus: their Effect-program form is what `effect-lean extract` will consume; today they carry the reference semantics the BDD scenarios assert.
