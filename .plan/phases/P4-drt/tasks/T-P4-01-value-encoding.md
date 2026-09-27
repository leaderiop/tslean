---
id: T-P4-01
title: "tsl-value/0 canonical value encoding (TS and Lean)"
phase: P4
lane: drt
status: review
owner: omp-lean-p1-04
claimed_at: 2026-09-27T04:52:09Z
size: L
priority: normal
depends_on: [T-P0-01, T-P1-06, T-P1-08]
human_gate: null
touches:
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.test.ts"
  - "packages/tsir/test/value.golden.json"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/update-value-golden.mjs"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/index.yaml"
  - "spec/README.md"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: CCR-EL-109
---

# T-P4-01 — tsl-value/0 canonical value encoding (TS and Lean)

> **Status:** `todo` · **Size:** L · **Lane:** drt · **Priority:** normal
> **Depends on:** [T-P0-01](../../P0-front-end/tasks/T-P0-01-tsir-schema.md), [T-P1-06](../../P1-lean-core/tasks/T-P1-06-jsstring.md), [T-P1-08](../../P1-lean-core/tasks/T-P1-08-map-set-math-object.md)
> **Unblocks:** [T-P4-02](T-P4-02-lean-oracle.md), [T-P4-03](T-P4-03-arbitraries.md), [T-P4-04](T-P4-04-ts-runner.md)

## Goal

One JSON encoding (`tsl-value/0`) represents every TS value the model supports, **losslessly** for the comparison's purposes: numbers as tagged `{int:"…"}|{frac:"…"}|"NaN"|"+Inf"|"-Inf"|{negZero:true}`, strings as UTF-16 unit arrays when they contain lone surrogates, `undefined` distinct from a missing key, records with declared key order, union variants by tag, maps/sets as ordered entry lists, and shared references as ids. Encoders/decoders exist in TS and in Lean (`Lean.Json`) with round-trip tests.

## Why

Plain `JSON.stringify` erases −0, turns NaN/∞ into `null`, can't express `undefined` or identity, and mangles lone surrogates, so a naive comparison would miss exactly the bugs DRT exists to catch (review T10d, R-10).

## Read first

- [08 D-8](../../../../.research/08-review.md)
- [JsNum semantics](../../../reference/JSNUM-semantics.md)
- Lean core `Lean.Json` API

## Deliverables

- `value.ts` (encode/decode, guided by a TsirType)
- `Value.lean` (the same, for JsNum/JsString/List/records via generated instances; the translator emits `ToTslValue`/`FromTslValue` instances per record/union in P4-02)
- spec 009 + a CCR row
- round-trip tests on both sides over a shared golden file of values

## Instructions

1. −0: the TS encoder emits `{negZero:true}`; the Lean model has no −0, so the **comparator** treats `negZero` = `int 0` except where the spec says sign-observing (refused anyway). Document this in 009.

## Acceptance criteria

- [ ] `pnpm vitest run packages/tsir/test/value.test.ts` passes
- [ ] `lake build TsLean` passes the Lean round-trip `#guard`s
- [ ] the shared golden value file decodes identically on both sides
- [ ] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- JSON can't hold a lone surrogate reliably across tools, which is why strings with lone surrogates use the unit-array form.

## Out of scope

- Generators (T-P4-03)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T05:20Z · omp-lean-p1-07 · in-progress (budget handoff, NOT review)
- Did: claim (ccr: CCR-EL-109, commit b9549e4) + worktree tsl-T-P4-01 + `packages/tsir/src/value.ts` COMPLETE (TslValue tagged type, toJson/fromJson canonical JSON layer, encodeValue/decodeValue type-guided by TsirType incl. record field order and absent-vs-undefined optionals, union tag dispatch, maps/sets, utf16 lone-surrogate strings, {shared} acyclic ref envelopes, negZero/frac per instruction 1 — compiles clean under `tsc -p packages/tsconfig.json`); `lean/TsLean/Value.lean` FIRST DRAFT (TslValue inductive + toJson + fromJson with {shared} slot resolution) — DOES NOT COMPILE YET (4 error clusters, see Open).
- Remaining: (1) fix Value.lean build — remove the `.num .negZero` case in keyToValue (JsNum folds zeros to `.int 0`; EL-COMP-006 §2), give TslValue a string decoder (`unitsToString` helper is drafted in the file but the `let rec go` termination + UInt16→Char path needs verification), resolve the toJson/utf16 `Lean.JsonNumber.fromInt (u.toNat)` coercion, and re-check mutual `partial def` block (fromJsonIn/fromJsonTagged/fromJsonSlots/jsonToKey); (2) `lean/TsLean/Tests/Value.lean` golden mirror — golden case strings live in `packages/tsir/test/value.test.ts` (to be written: vitest round-trip + canonical re-encode + the Lean-mirror equality test reading `lean/TsLean/Tests/Value.lean`); (3) spec/components/009-drt-encoding.md + index.yaml EL-COMP-009? no — registry id follows doc number EL-COMP-009 (RESERVED in CONVENTIONS §4 for drt-encoding) + README 1.113 row citing CCR-EL-109; (4) all gates + review flip. Design decisions already fixed in value.ts and ready to transcribe into 009: JSON numbers never carry modeled values (only units/slot indices — float-precision immune), records as ordered pair arrays (not JSON objects — order is normative), `{frac}` carries the TS decimal but the Lean decoder erases it to `.frac` (comparator treats frac-vs-frac as equal per EL-COMP-006 §1), `{negZero}` decodes to `int 0` on the Lean side (instruction 1), null refused.
- Acceptance: not met yet — `lake build TsLean.Value` currently fails (4 error clusters above); vitest file not yet written. TS side typechecks (`tsc -p packages/tsconfig.json` exit 0).
- Evidence: branch tsl/T-P4-01-value-encoding @ 23e8cdc (+ uncommitted value.ts/Value.lean edits in the worktree ../tsl-T-P4-01).
- Deviations: none of substance; the dispatcher knobs (imports/component) will be used by GridCollections-style generation only if grids land — this task's Lean tests are handwritten (Tests/Value.lean), no grid needed.
- Open: the four items under Remaining; unblocking condition is purely mechanical compile/test work, no design decisions left.
- Next: finishing agent starts at `lake build TsLean.Value`, fixes the listed clusters, then writes the vitest golden file + Lean mirror.

### 2026-09-27T08:05Z · omp-lean-p1-04 · in-progress (claim taken over from omp-lean-p1-07 per coordinator dispatch)
- Did: took over branch tsl/T-P4-01-value-encoding (rebased on main — up to date, no conflicts); fixed all four Value.lean error clusters from the 05:20Z handoff: (1) dropped the `.num .negZero` keyToValue row (JsNum folds zeros, EL-COMP-006 §2), (2) `{int}` digits emit via `toString` (`Int.toString` does not exist on 4.34) and utf16 units coerce via `(u.toNat : Int)`, (3) replaced the non-terminating `partial`/`mutual` decoder with fuel-bounded structural recursions (`toJsonWith`/`fromJsonWith` + parameter-passing `decodeTagged`/`decodeSlotsLoop`/`decodeJson`; `resolveIn` stays `partial` and compiles standalone), (4) 4.34 API drift: `String.take/drop` return `String.Slice` (use `startsWith` + `.toString`), `String.all` is pattern-based (`ForwardPattern` typeclass — the source of a "stuck at solving universe constraint" elaborator error), so the digit check uses a plain `foldl`; also fixed `String.data` removal and the docstring-before-`mutual` parse error. `lake build TsLean.Value` → exit 0; smoke evals of int/negZero/utf16/variant/shared-ref/nan decode+encode all behave per EL-COMP-009.
- Remaining: golden corpus `packages/tsir/test/value.golden.json` + `packages/tsir/test/value.test.ts` (round-trip, canonical re-encode, Lean-mirror sync) + generated `lean/TsLean/Tests/Value.lean` guards; spec/components/009-drt-encoding.md + index.yaml row + README Change History 1.113 (CCR-EL-109); full §7 gates.

### 2026-09-27T08:40Z · omp-lean-p1-04 · in-progress → review
- Did: completed the Remaining list. `lean/TsLean/Value.lean` compiles and passes all golden mirror guards (fuel-bounded `toJsonWith`/`fromJsonWith` + `decodeTagged`/`decodeSlotsLoop`/`decodeJson`, `resolveIn` partial; clusters fixed as recorded at 08:05Z). `packages/tsir/src/value.ts`: added the missing canonical serializer `toJson(TslValue)` (str→lone-surrogate fallback to `{utf16}` per §3; resolved `shared` re-encodes flattened). Golden corpus `packages/tsir/test/value.golden.json` (19 cases, every §1–§5 row) + shared module `packages/tsir/test/value-cases.ts` + explicit regeneration script `packages/tsir/test/update-value-golden.mjs` (CONVENTIONS §2: regeneration by explicit script, never a test side effect); `packages/tsir/test/value.test.ts` (11 tests): per-case decode + canonical re-encode, golden freshness, Lean-mirror freshness, number/−0/fraction/NaN/∞ round trips, lone-surrogate utf16, record declaration order and absent-optional-vs-undefined via a `TsirTypeDecl` context, primitive keys, malformed-input refusals, forward-ref rejection. Generated `lean/TsLean/Tests/Value.lean` (2 guards × 19 cases) imported into `lean/TsLean/Tests.lean`. Spec: `spec/components/009-drt-encoding.md` (EL-COMP-009, CCR-EL-109 cited in Change History), `index.yaml` row, README Change History 1.113.
- Acceptance: `pnpm vitest run packages/tsir/test/value.test.ts` → 11 passed; `lake build TsLean` → exit 0 with Lean round-trip guards (all 38 mirror guards pass, incl. TsLean.Tests build 4.7 s); shared golden decodes identically on both sides (same corpus → TS round-trip identity for 18 involutive cases + second-order identity for the resolved `{shared}` root; Lean mirror guards assert decode→re-encode compression equality per case); `pnpm check` → exit 0 (90 s; vitest 304 passed incl. 57 files; steps 49/50/51/52 green; axiom audits TsLean 642 declarations + TsLean.Examples 51 clean); `node spec/scripts/check-registries.mjs` + `check-links.mjs` + `check-ccr.mjs` → all exit 0 (108 registered/cited); generator double-run byte-identical (sha1 golden f6f20fe3…, mirror a6ff6b57…); `git diff --stat main...HEAD` confined to touches + task file.
- Evidence: branch `tsl/T-P4-01-value-encoding` (83c617e decoder fix → 3c4ed77 corpus/spec → follow-ups), `packages/tsir/test/value.golden.json`, `lean/TsLean/Tests/Value.lean`.
- Deviations: (1) touches extended with `packages/tsir/test/value.golden.json`, `value-cases.ts`, `update-value-golden.mjs` — the shared corpus needs a committed fixture, a shared module so TS test and update script stay in lockstep, and an explicit regeneration script per CONVENTIONS §2 (§6.3: checked against in-flight tasks — none touch these paths). (2) TS side gained the missing `toJson` serializer inside `value.ts` (touches already listed it) — the handoff's design left TS serialization implicit, but the round-trip acceptance criterion requires it. (3) The predecessor's `mutual partial` decoder shape was replaced by fuel-bounded structural recursion + parameter-passing defs: `partial mutual` blocks hit "stuck at solving universe constraint" on this toolchain, and fuel keeps everything kernel-nameable while DRT consumes the codecs at runtime; `resolveIn` remains a standalone `partial def`. (4) 4.34 API notes for reviewers: `String.take/drop` return `String.Slice`, `String.all` is pattern-based (`ForwardPattern`) — the digit check uses `foldl`; `Int.toString` does not exist (use `toString`).
- Open: none.
- Next: reviewer re-runs §7 gates from this branch; T-P4-02/03/04 can consume `encodeValue`/`fromJson`/`toJson` and the Lean instances.
