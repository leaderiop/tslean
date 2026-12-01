---
id: T-P2-62
title: "A Schema.Union alias mapped by declaration text gives a nested Struct/TaggedStruct field a record that the checker path does not reuse: functions that narrow the alias get a second same-shape union and fail in Lean"
phase: P2
lane: front
status: done
owner: wf30-impl-T-P2-62
claimed_at: 2026-12-01T20:27:40Z
size: S
priority: normal
depends_on: [T-P2-52]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/schema-nested-record.test.ts"
  - "packages/translate/test/fixtures/schema-nested-record/**"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/fixtures/schema-tagged-struct/**"
  - "vitest.config.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-62 — nested schema records share one identity across the text and checker paths

> **Status:** `review` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-52 (wf19-impl-T-P2-52, 2026-12-01).

## Goal

When a `Schema.Union` alias maps from its declaration text (T-P1-15/17, T-P2-52), a member field whose schema is itself a `Schema.Struct` or `Schema.TaggedStruct` const maps to the same record the checker path gives that field's type. Then `namedUnionOf` recognizes the alias's union when a function narrows a value of it, and no second same-shape union is emitted.

## Why (measured, typescript@7.0.2, real pipeline, Lean 4.34.0)

```ts
import * as Schema from "effect/Schema"
const SB = Schema.Struct({ _tag: Schema.Literal("B"), m: Schema.String })
const TW = Schema.Struct({ _tag: Schema.Literal("W"), inner: SB, v: Schema.Number })
const SY = Schema.Struct({ _tag: Schema.Literal("Y"), m: Schema.Number })
const WU = Schema.Union([TW, SY])
export type WU = typeof WU.Type
export const wuOf = (n: number): WU => { if (n === 0) return { _tag: "W", inner: { _tag: "B", m: "hey" }, v: n + 2 }; return { _tag: "Y", m: n } }
export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length + w.v : w.m }
```

`WU` maps by text: `WUW.inner` refs the anonymous `Record_tagM-…` that `mapSchemaTypeText` registers. In `wuVal`, the checker path maps `w`'s type to a synthesized `UnionYW-…` instead of `WU`, because `namedUnionOf` compares field types with `sameType` and the checker's record for `inner` has a different id. Lean then fails: `Application type mismatch: w has type Union_WU but is expected to have type Union_UnionYWᵤ002D…` (11 errors, `wuVal` and a reader of `w.inner._tag`). It is LOUD (Lean compile error, no wrong value).

The TaggedStruct form does **not** fail this way on main: `mapSchemaTypeText`'s `Schema.TaggedStruct` site (a TaggedStruct used as a field) returns `undefined`, so `WU = Schema.Union([TW, NB])` with `TW = Schema.TaggedStruct("W", { inner: TB, … })` is refused TSL-E103 at the alias (located) and `wuOf`/`wuVal` extract through the checker path, which compiles and agrees with Node. T-P2-52 first enabled that site, and its review measured the same failure (8 Lean `Application type mismatch` errors, every declaration of the module lost), so T-P2-52 keeps it refused. **Enabling the TaggedStruct field site belongs to this task**, once the identities agree.

## Read first

- `packages/front/src/types.ts`: `mapSchemaTypeText` (Struct / TaggedStruct branches, `registerAnonymousRecord`), `namedUnionOf`, `sameType`, `mapSchemaUnionMembers`.
- T-P2-52's test `packages/translate/test/schema-tagged-struct.test.ts` and its fixture: `WU` is asserted refused TSL-E103 (line 64, "Schema.Union member W has a property outside the schema subset") and the narrowing reader `wuVal` is a Node-vs-Lean row through the checker path.
- `schemaTaggedStruct` in `types.ts` (T-P2-52): reads a TaggedStruct's cooked tag and fields; use it for the field site.

## Instructions

1. Make the text path and the checker path agree on a nested schema record's identity (or make `namedUnionOf` compare structurally through anonymous records), whichever the code supports without changing corpus output.
2. Test the probe above (Struct and TaggedStruct fields) in real Lean against Node: narrowing, nested field reads, nested `_tag`. It must be red on main.
3. Enable the `Schema.TaggedStruct` site in `mapSchemaTypeText` (it returns `undefined` since T-P2-52's review) with `schemaTaggedStruct`, registering the field's record under the identity step 1 settles. Then update T-P2-52's test: `WU` maps (`typeOnly`), drops out of the refused/located lists, and the `wuVal` rows stay green in real Lean.
4. Corpus byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler — `pnpm vitest run packages/translate/test/schema-nested-record.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] the TaggedStruct field site maps and T-P2-52's narrowing rows pass — `pnpm vitest run packages/translate/test/schema-tagged-struct.test.ts` (`WU` is `typeOnly`)
- [x] `pnpm check` exits 0

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf19-impl-T-P2-52 · created
- Probe above on the T-P2-52 branch (`tsl/T-P2-52-tagged-struct-text`): 11 Lean errors with Struct fields (pre-existing) and the same with TaggedStruct fields.

### 2026-12-01 · wf19-impl-T-P2-52 · amended
- T-P2-52's review (wf19-rev-T-P2-52) rejected enabling `mapSchemaTypeText`'s TaggedStruct field site in T-P2-52: it turned a module that compiles on main (TaggedStruct `TB` reused as the field `inner` of `WU`'s member, narrowing reader `wuVal`) into 8 Lean errors. T-P2-52 keeps that site refused. Why corrected (the TaggedStruct form does not fail on main; it is refused at the alias), Instructions step 3 and an acceptance line added: enabling the site and flipping T-P2-52's `WU` assertions belong here. Touches += T-P2-52's test and fixture (they change when the site is enabled; T-P2-62 already depends on T-P2-52).

### 2026-12-01T21:58Z · wf30-impl-T-P2-62 · in-progress → review
- Did: root cause measured with a TSIR dump: the probe fails when the nested schema const (`SB`/`TB`) is ALSO a member of another text-mapped union (`BU`/`TU`, as in T-P2-52's fixture where the probe was first run): the checker path maps the field's type to that union's VARIANT record (`variantRecordOf`, T-P0-29), the text path registered an anonymous `Record_tagM-…`; `namedUnionOf`'s `sameType` then misses the alias and synthesizes `UnionWY-…`. Fix (Instructions step 1, first option): one function `objectRecordOf(ctx, fields, at)` in `packages/front/src/types.ts` holds the identity rule (variant of a collected union → the one named interface of that shape → anonymous record); `mapObjectType` (checker path, behaviour unchanged, the data-class registration kept at the caller) and `mapSchemaTypeText` (text path) both call it. Step 3: the `Schema.TaggedStruct` field site maps with `schemaTaggedStruct`, its fields being the cooked `_tag` literal plus its props (the shape of `TB.Type`), through the same `objectRecordOf`. T-P2-52's test: `WU` is `typeOnly`, `WUW.inner` refs `TUB`, no second union with tag `W`, `WU` dropped from the refused and located lists; its `wuVal` rows stay green in Lean.
- New test `packages/translate/test/schema-nested-record.test.ts` (+ fixture, classified spawning in `vitest.config.ts` `SPAWNING_TESTS`, membership-only): Struct (`BU`/`WU`) and TaggedStruct (`CU`/`VU`) forms, a TaggedStruct field that is no union's member (`extra: TE`, the anonymous record with `_tag` "E"), and a non-literal-tag TaggedStruct field (`QU`, refused TSL-E103 located at line 83). 35 `#guard` rows (narrowing, nested field reads, nested `_tag`) vs fresh Node in real Lean. Red on main: `VU` refused (TSL-E103); with the TaggedStruct site alone enabled, the Struct form gives `UnionWY-…` (mutation M1 below = main's Struct path).
- Acceptance:
  - `npx vitest run packages/translate/test/schema-nested-record.test.ts` → exit 0, 1 passed (real Lean, 35 rows agree with Node)
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, "138 corpus files byte-identical"; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, "51 goldens byte-identical"
  - `npx vitest run packages/translate/test/schema-tagged-struct.test.ts` → exit 0, 1 passed (`WU` typeOnly, `wuVal` rows green in Lean)
  - `pnpm check` exits 0 → deferred to §9 step 5 (§7 amended 2026-12-01; the diff matches neither exception (a) nor (b): `vitest.config.ts` changes by one `SPAWNING_TESTS` entry only)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok", exit 0; `node scripts/check-plan.mjs` → exit 0, 598 tasks valid (1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts` → 7 passed (SPAWNING_TESTS classification).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 106 files / 7318 tests passed; `npx vitest run packages/translate` → exit 0, 104 files / 1399 tests passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 each for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (load 22–70 during the runs, no reruns needed).
- Implementer mutations (each applied alone to `types.ts`, then restored):
  - M1 text-path Struct/TaggedStruct registers the anonymous record directly instead of `objectRecordOf` → killed by schema-nested-record.test.ts and schema-tagged-struct.test.ts
  - M2 the TaggedStruct field site returns `undefined` (main's refusal) → killed by both
  - M3 the TaggedStruct field drops its `_tag` literal field → killed by schema-nested-record.test.ts (the `extra` record's fields)
  - M4 the `schemaTaggedStruct(...) === undefined` guard removed → killed by schema-nested-record.test.ts (TypeError on `QU`)
  - M5 `objectRecordOf` skips the variant step → killed by both
  - M6 `objectRecordOf` skips the named-interface step → killed by packages/front/test/type-map-checkpoint.test.ts (2 tests)
  - Equivalent: the refusal text label (`Schema.TaggedStruct property …` vs `Schema.Struct property …`): every top-level caller of `mapSchemaTypeText` (the `typeof X.Type` alias branch, `schemaMemberShape`, `mapSchemaUnionMembers`) discards the inner diagnostic and reports its own, so the label is unobservable on every reachable input.
- `git diff --stat main...HEAD`: 8 files, all inside touches (`vitest.config.ts` is listed; its hunk is one SPAWNING_TESTS entry); no tracker edit on the branch.
- Not done (filed): the alias pass maps aliases in declaration order, so a union declared AFTER the alias whose field names its member is not found by `variantRecordOf` yet; the field stays anonymous and the narrowed reader gets a second record/union. Measured for the TypeScript form on main and for the Schema form on this branch (T-P2-62 makes the Schema form agree with the TypeScript one, order included). Filed as T-P2-77 (plan commit 25208cbe on main, depends_on T-P2-62). This task's fixtures declare the member union first.
- Open: none. Reviewer: the diff touches `packages/front` and `packages/translate`; corpus and goldens byte-identical, so R3/R4 regenerate nothing.

### 2026-12-01T22:40Z · wf30-rev-T-P2-62 · review → approved (train)
- §9 step 1: diff read against Goal, Instructions 1–4, Out of scope (T-P2-51 untouched). `objectRecordOf` is a faithful extraction of `mapObject`'s three-step rule (variant → one named interface → anonymous); the data-class registration stays at the caller on the same id in every branch. Text path: Struct and TaggedStruct share one loop; the TaggedStruct field gets the cooked `_tag` literal first, then its props. `git diff --stat main...HEAD`: 8 files, all in touches (`vitest.config.ts` hunk = one `SPAWNING_TESTS` entry, membership-only); tracker diff empty. Deviations: the T-P2-77 filing reproduced in the description (ordering gap, out of scope here); the refusal label change is unobservable (reviewer mutation R4 below survives because callers discard the inner diagnostic); fixtures declaring the member union first: accepted.
- §9 step 2 (reviewer re-runs, branch at 1d35bcba): `npx vitest run packages/translate/test/schema-nested-record.test.ts packages/translate/test/schema-tagged-struct.test.ts` → 2 passed (real Lean); `gen-corpus-lean --check` → 138 byte-identical; `gen-tsir-goldens --check` → 51 byte-identical. Red on main: the new test with main's `types.ts` fails (alias status: `VU` refused).
- §9 step 3, reviewer mutations (independent, each alone, restored):
  - R1 `objectRecordOf` tries the named interface before the variant → survives the two task tests (no fixture has an interface of a variant's shape; the order is pre-existing checker-path behaviour, unchanged by this diff)
  - R2 the TaggedStruct field's `_tag` appended after the props → killed (schema-nested-record `extra` field-list assertion)
  - R3 a non-literal-tag TaggedStruct field falls through as an empty-tag record instead of `undefined` → killed (schema-nested-record refused list)
  - R4 the property refusal returns `undefined` instead of the diagnostic → survives, equivalent (the alias is still refused TSL-E103 by the caller, located at the same line)
  - R5 drop `registerDataClassRecord` after `objectRecordOf` in `mapObject` → killed (packages/front/test/adapter-effect.test.ts, 2 tests)
  - R6 text path skips the named-interface step (variant → anonymous) → survives; see the probe below: at the alias pass no named interface is matched even unmutated, so it is equivalent on what is reachable today
  - Test mutation: the new test without its structural assertions (union ids, `WUW.inner`/`VUV.inner` refs) still kills "text path registers the anonymous record directly" through the Lean rows (`Application type mismatch`).
- Throwaway probe (deleted): an interface `P { m: string; k: number }` declared first, and a union member field of the same shape (Schema form `inner: SP`, and plain TypeScript form `inner: { m: string; k: number }`), `wuOf` building it from `mkP(): P`. Both forms: `WUW.inner` → anonymous `RecordKM-…`, a synthesized `UnionWY-…`, `wuOf` refused TSL-E512 (`UnionWY-… → WU has no conversion`) and `wuVal` TSL-E507. LOUD (refusal, no wrong value), identical for the TypeScript form, so pre-existing and not caused by this diff; the named-interface identity across the alias pass is a gap of the same family as T-P2-77 (not filed by the reviewer; reported to the orchestrator).
- §9 step 4/5 (rebased onto main 270d77ed; main moved by T-P6-36, which touches `packages/front`, so the gate was re-run on the second rebase): R4: no regenerated artifact in touches, generators byte-identical, nothing to regenerate. `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (599 tasks valid, 1 warning: stale tracker on a branch, by design); `gen-corpus-lean --check` → 138 byte-identical; `gen-tsir-goldens --check` → 51 byte-identical; `npx vitest run packages/front <the two task tests> tests/vitest-projects.test.ts` → 110 files / 7332 tests passed; `npx vitest run packages/translate` (first rebase, 25208cbe; T-P6-36 does not touch translate) → 104 files / 1399 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time → exit 0 for 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 88-census-generality-fresh (72/74/75 on 25208cbe; 71/71/73/88 re-run on 270d77ed). Load 22–98 during the runs; no failures, no reruns.
- `pnpm check exits 0`: left to the merge train (§9.1). baseline-only: n/a (no full run by the reviewer).
- Verdict: approved (train). Status stays review.
train: ready

### 2026-12-01T22:50Z · wf30-train-4 · review → done
- Train wf30-train-4 (§9.1), carrying T-P2-62 alone; stacked on main fdd8220b (cherry-picks clean). R4: no regenerated artifact listed, nothing to regenerate (the gate's generator `--check` steps passed).
- full gate: train wf30-train-4, `pnpm check` on stack top d698c365 (main fdd8220b + T-P2-62): exit 1, baseline-only. Failures: the 3 KNOWN-FAILURE evaluate-decision.differential tests (baseline), and 2 timing tests in packages/front/test/scale-sweep.test.ts ("20,000 interfaces ... within 20 s": 20566 ms; "10,000 interfaces, each with an object literal ... within 20 s": 40789 ms) under load (1-min loadavg 22–65 during the run). §11 rule 10: re-run alone once on the stack top → both pass (7516 ms, 11253 ms; loadavg 24.30 32.07 33.44); with main's `packages/front/src/types.ts` in the same tree → 7429 ms, 10985 ms, so no slowdown from this diff: load flake. Every other check-step ok.
- Main moved during the gate by two plan claims only (c91d2f96 T-FLOW-31, 0ee4cb6d T-VAL-EXIT: task files and trackers). §9 step 3: stack rebased onto 0ee4cb6d (clean); `node scripts/check-plan.mjs` → exit 0, 599 tasks valid (stale-tracker warning, by design on a branch).
- `pnpm check` exits 0: ticked from this train's gate (baseline-only, flakes recorded above). Status done; merged ff-only by the train.
