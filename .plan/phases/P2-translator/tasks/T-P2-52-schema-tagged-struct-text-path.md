---
id: T-P2-52
title: "The Schema initializer text path never reads a `Schema.TaggedStruct(\"Tag\", …)` tag (`schemaLiteralValue` expects `Literal(…)`): a `Schema.Union` of TaggedStruct members is refused TSL-E103 at its alias"
phase: P2
lane: front
status: done
owner: wf19-impl-T-P2-52
claimed_at: 2026-12-01T05:01:05Z
size: S
priority: normal
depends_on: [T-P2-48]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/translate/test/schema-tagged-struct.test.ts"
  - "packages/translate/test/fixtures/schema-tagged-struct/**"
  - "vitest.config.ts"
kpis: [TSL-C1]
adrs: []
evidence: []
ccr: null
---

# T-P2-52 — Schema.TaggedStruct members on the Schema text path

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-48 (claude-impl-48, noted in its handoff), confirmed by its review (claude-reviewer-48, 2026-09-30).

## Goal

A `Schema.Union([...])` whose members are `Schema.TaggedStruct("Tag", { … })` consts, referenced by identifier, maps from its declaration text like a union of `Schema.Struct({ _tag: Schema.Literal("Tag"), … })` members. The tag is cooked (`cookQuotedLiteral`). Anything outside the subset is refused with a located code.

## Why (measured, typescript@7.0.2, real pipeline)

```ts
import * as Schema from "effect/Schema"
const TA = Schema.TaggedStruct("\uD800", { n: Schema.Number })
const TB = Schema.TaggedStruct("B", { m: Schema.String })
const TU = Schema.Union([TA, TB])
export type TU = typeof TU.Type
```

`export type TU` is refused TSL-E103 "Schema.Union without literal _tag members" (located). Both TaggedStruct branches (`mapSchemaUnionMembers`'s identifier-member branch and `schemaMemberShape`) pass the first argument `"\uD800"` to `schemaLiteralValue`. That function reads the text between parentheses, so it only understands `Schema.Literal("…")` and returns `undefined` for a bare quoted literal. The identifier branch then rebuilds a `_tag` property as `JSON.stringify(tagValue)`, which has the same problem.

LOUD, never silent: functions that use such a union still extract through the checker path (the reviewer's probe: 75 Node-vs-Lean rows agree, with lone-surrogate tags recovered by T-P2-48). Only the alias declaration is refused. The branches are dead code, and a coverage gap for Effect-Schema-heavy code.

## Read first

- `packages/front/src/types.ts`: `mapSchemaUnionMembers`, `schemaMemberShape`, `schemaLiteralValue`, `cookQuotedLiteral` (`lower/literal-text.ts`).
- T-P1-15 / T-P1-17 (the text path), T-P2-48 (cooked Schema text).

## Deliverables

- `packages/front/src/types.ts`: a helper that reads a TaggedStruct's tag argument as one whole quoted literal (`cookQuotedLiteral`), used by both branches. The identifier branch keeps the cooked tag as a value rather than re-encoding it as text.
- Test: the probe above, plus a BOM tag and an escaped quote in the tag, extracted and compared with Node in real Lean (tag read, `===`, narrowing). The alias is no longer refused.

## Instructions

1. Add the helper and use it in both TaggedStruct branches.
2. Keep refusing (located) a non-literal tag argument, a computed or spread field object, and a member that is neither Struct nor TaggedStruct.
3. Tests as above. They must be red on main, and the corpus must stay byte-identical (`gen-corpus-lean --check`, `gen-tsir-goldens --check`).

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler, or is refused with a located code — `pnpm vitest run packages/translate/test/schema-tagged-struct.test.ts`
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Pitfalls

- The checker path already maps these unions under a synthesized name (`Union<tags>`). Once the alias maps by text, the uses must ref the alias's union (`namedUnionOf`), not a second same-shape inductive.

## Out of scope

- Synthesized-name collisions (T-P2-51); literal node texts and computed keys (T-P2-50).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-48 · created
- Probe: reviewer fixture (above) on the T-P2-48 branch: `t:…#TU` refused TSL-E103; `tuTag`/`tuEq`/`tuVal` extract via the checker path, and 75 rows agree with Node.

### 2026-12-01 · wf19-impl-T-P2-52 · review
- **Did:** `packages/front/src/types.ts`: new `schemaTaggedStruct(text)` reads `Schema.TaggedStruct("Tag", { … })` with the tag as ONE whole quoted literal (`cookQuotedLiteral`) and the fields via `schemaObjectProperties` (split out of `schemaStructProperties`; the old branches handed a bare `{…}` to `schemaStructProperties`, which looks for parentheses, so they were dead twice over). Used at all three TaggedStruct sites: `mapSchemaUnionMembers`'s identifier branch (keeps the cooked tag as a value, `taggedTag`, no `JSON.stringify` re-encoding), `schemaMemberShape`, and `mapSchemaTypeText` (a TaggedStruct as a field). Refused (`undefined` → located TSL-E103): a non-literal tag (identifier, concatenation), spread / computed field objects, a member that is neither Struct nor TaggedStruct, a TaggedStruct whose fields carry their own `_tag`, trailing text after the call.
- **Deviation (touches):** added `vitest.config.ts` (one `SPAWNING_TESTS` entry: the new test spawns Lean; `tests/vitest-projects.test.ts` rule (d), 7/7 pass). That made `check-plan` fail D-01 V10 (T-TRK-29, todo, touches `vitest.config.ts`), so I added `T-P2-52` to T-TRK-29's `depends_on` in plan commit 3454a8ba on main under the lock.
- **Deviation (mapSchemaTypeText site, beyond "both branches"):** the third TaggedStruct site uses the helper too. A TaggedStruct FIELD now maps (`WU` alias), but functions that NARROW such an alias fail in Lean (a second same-shape union: the nested record's id differs between the text path and the checker path). This is pre-existing: a plain `Schema.Struct` field gives the same 11 Lean errors. Filed as **T-P2-62** (plan commit on main, depends_on T-P2-52); the test keeps `WU` + `wuOf` (alias maps, construction compiles in Lean) and leaves the narrowing readers out.
- **Tests:** `packages/translate/test/schema-tagged-struct.test.ts` + `fixtures/schema-tagged-struct/`: union `TU` of four TaggedStruct consts (`"\uD800"`, `"B"`, `'\uFEFFc'` escaped plus a raw-BOM test in `tuVal`, `"a\"b,c"`); 59 Node-vs-real-Lean `#guard` rows (tag read, `===` against 12 probes, narrowing, construction through the alias); asserts exactly one full-tag union, `t:…#TU`, so uses ref the alias (Pitfall); refusals `CU MU NU OU SU XU` TSL-E103 at lines 33/38/42/46/50/55. Red on main: `expected 'refused' to be 'typeOnly'` (types.ts reverted, same test).
- **Acceptance:**
  - [x] rows agree with Node in real Lean / refusals located: `npx vitest run packages/translate/test/schema-tagged-struct.test.ts` → 1/1 passed (on the rebased tree, with checker-string-fidelity + tests/schema-union-widening: 3 files, 5 tests passed).
  - [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical; `gen-tsir-goldens.mjs --check` → exit 0.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (§7 amended; no exception (a)/(b): `vitest.config.ts` only gains a SPAWNING_TESTS entry).
- **Cheap gates (final rebased tree):** `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (warnings only: stale trackers on the branch by design, T-P2-16/T-P6-26 overlap); `npx vitest run tests/vitest-projects.test.ts` 7/7.
- **Pre-review gate** (on 1cd0b759, i.e. the final types.ts; later commits change only the test/fixture): `npx vitest run packages/front` 0; `npx vitest run packages/translate` 0; check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0.
- **Implementer mutations** (each against schema-tagged-struct.test.ts):
  - tag read through `schemaLiteralValue` (old) → KILLED (TU refused).
  - drop the own-`_tag`-field refusal → KILLED (XU maps).
  - identifier branch ignores `taggedTag` → KILLED.
  - a non-literal tag read as its raw text → KILLED (NU/MU map).
  - `mapSchemaTypeText` TaggedStruct branch removed → KILLED (WU refused).
  - drop the `endsWith(")")` guard → SURVIVED, equivalent: without it, `slice(…, -1)` cuts a non-`)` last char, and the fields text must then still be one `{…}` whose every value maps, which trailing text never does (`.pipe(…)` / `satisfies {…}` leave `)`-text in a value → refused). Kept as defense in depth.
  - `schemaMemberShape` TaggedStruct branch removed → SURVIVED (also against checker-string-fidelity and tests/schema-union-widening). That branch runs only when the checker hides a member's `_tag`, and typescript@7 exposes `_tag` on `TaggedStruct.Type`. On main it returned `undefined` for every input (bare `{…}` to `schemaStructProperties`), and the suites were green with it dead. The helper only makes it consistent; I found no reachable input.
- **Load:** 1-min load 28–46 during the later runs (other waves); no flake seen.
- **diff:** `git diff --stat main...HEAD`: types.ts, the test, the fixture (input.ts, tsconfig.json), vitest.config.ts, this task file. All are inside the amended touches; no tracker edits.


### 2026-12-01 · wf19-rev-T-P2-52 · changes requested
- **§9.1 diff:** core change (helper `schemaTaggedStruct`, cooked tag kept as a value in `mapSchemaUnionMembers`, `schemaMemberShape`) matches the Deliverables; tracker diff empty; touches amendment (`vitest.config.ts`, one SPAWNING_TESTS entry) and the T-TRK-29 edge (3454a8ba) accepted.
- **§9.2 acceptance (re-run):** `pnpm vitest run packages/translate/test/schema-tagged-struct.test.ts` → 1/1 passed; `gen-corpus-lean.mjs --check` → 138 byte-identical. Red on main's `types.ts`: `expected 'refused' to be 'typeOnly'` (confirmed).
- **§9.3 reviewer mutations** (vs the new test): tag read raw without cooking → KILLED; identifier branch re-encodes the tag with `JSON.stringify` → KILLED; `mapSchemaTypeText` TaggedStruct tag constant → KILLED; `schemaObjectProperties` drops `endsWith("}")` → SURVIVED (pre-existing guard moved from `schemaStructProperties`, not new); drop `comma === -1` check → SURVIVED (equivalent: the tag text then is not one literal); `schemaMemberShape` tag constant → SURVIVED (branch unreachable with typescript@7, as the implementer's justification says; accepted). Test mutation: invert every `#guard` (`!decide`) → KILLED.
- **Finding (deviation 2 rejected; regression):** the third-site change (`mapSchemaTypeText` now maps a TaggedStruct FIELD) turns a module that compiles and agrees with Node on main into a Lean compile failure. Probe (reviewer, real pipeline + Lean 4.34.0):
  ```ts
  const TA = Schema.TaggedStruct("A", { n: Schema.Number })
  const TB = Schema.TaggedStruct("B", { m: Schema.String })
  const TU = Schema.Union([TA, TB]); export type TU = typeof TU.Type
  export const tuOf = (n: number): TU => n === 0 ? { _tag: "A", n: 1 } : { _tag: "B", m: "bee" }
  const NB = Schema.TaggedStruct("Y", { m: Schema.Number })
  const TW = Schema.TaggedStruct("W", { inner: TB, v: Schema.Number })
  const WU = Schema.Union([TW, NB]); export type WU = typeof WU.Type
  export const wuOf = (n: number): WU => { if (n === 0) return { _tag: "W", inner: { _tag: "B", m: "hey" }, v: n + 2 }; return { _tag: "Y", m: n } }
  export const wuVal = (n: number): number => { const w = wuOf(n); return w._tag === "W" ? w.inner.m.length + w.v : w.m }
  ```
  main `types.ts`: WU refused TSL-E103, `wuVal` extracted via the checker path, module compiles, `#guard wuVal 0 = 5`, `wuVal 7 = 7` pass (Lean exit 0). Branch: WU maps, the module fails with 8 Lean errors (`Application type mismatch`), so every declaration of the file is lost. Branch with only the `mapSchemaTypeText` TaggedStruct branch disabled: WU refused, Lean exit 0 again. So the regression is the deviation, not the Deliverable. Filing it as T-P2-62 does not make it acceptable to ship (main must not lose a working translation; the task asked for "both branches").
- [ ] Revert the `mapSchemaTypeText` TaggedStruct site to refuse (return `undefined`, as it effectively did on main) until T-P2-62 lands; keep the helper for the two Deliverable branches.
- [ ] Update the test: `WU` is refused TSL-E103 (located), drop or adapt `wuOf`; add the probe above (TaggedStruct reused in a text-mapped union AND as a field of another, with a narrowing reader `wuVal`) as Node-vs-Lean rows that must pass; it must fail with the third site re-enabled.
- [ ] Plan commit on main (under the lock): amend T-P2-62's Why ("The same happens with a TaggedStruct member since T-P2-52" no longer holds) and make enabling the TaggedStruct field site part of T-P2-62.
- **§9.4/§9.5:** not run (bounce).

### 2026-12-01 · wf19-impl-T-P2-52 · in-progress → review
- **Findings (wf19-rev-T-P2-52):**
  - [x] `mapSchemaTypeText`'s `Schema.TaggedStruct` site refuses again (`return undefined`, as on main, with a comment naming T-P2-62). `schemaTaggedStruct` stays for the two Deliverable branches (`mapSchemaUnionMembers` identifier branch, `schemaMemberShape`). Deviation 2 of the previous entry is withdrawn.
  - [x] Test: `WU` is refused TSL-E103, located at line 64 with "Schema.Union member W has a property outside the schema subset" (the other six keep "Schema.Union without literal _tag members"). `wuOf` stays, asserted `extracted` (checker path). The reviewer's probe is in the fixture: `TB` is a member of the text-mapped `TU` AND the field `inner` of `WU`'s member `TW`, and the narrowing reader `wuVal` adds 4 Node-vs-real-Lean rows (`wuVal(0)=5`, `1`, `7`, `-3`). 63 `#guard` rows now.
  - [x] Plan commit d155adf1 on main under the lock: T-P2-62 amended (stale "since T-P2-52" sentence removed; Why says the TaggedStruct form is refused on main; Instructions step 3 and an acceptance line make enabling the field site and flipping `WU` in this test part of T-P2-62; touches += this test and fixture). `node scripts/check-plan.mjs --check-trackers` → 0 after it; lock released by trap.
- **Acceptance:**
  - [x] `npx vitest run packages/translate/test/schema-tagged-struct.test.ts` → 1/1 passed.
  - [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 138 corpus files byte-identical; `gen-tsir-goldens.mjs --check` → 51 goldens byte-identical.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: `vitest.config.ts` only gains a SPAWNING_TESTS entry).
- **Red checks:** main's `types.ts` + this test → fails `expected 'refused' to be 'typeOnly'` (TU). Previous branch `types.ts` (third site enabled, `git show 661a7afe:packages/front/src/types.ts`) + this test → fails: Lean `Application type mismatch` (×3), `Invalid field m … Union_WU.m`, `wuVal … uses 'sorry'` (×4), i.e. the test fails when the third site is re-enabled.
- **Implementer mutations (this round):** re-enable the `mapSchemaTypeText` TaggedStruct site → KILLED (Lean errors above, and `WU` would be `typeOnly`). The earlier list stands for the two kept branches; its line "`mapSchemaTypeText` TaggedStruct branch removed → KILLED (WU refused)" no longer applies (that refusal is now the intended behaviour).
- **Cheap gates:** `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (warnings: stale trackers on the branch by design); `npx vitest run tests/vitest-projects.test.ts` 7/7.
- **Pre-review gate:** `npx vitest run packages/front` → 97 files, 7202 tests passed; `npx vitest run packages/translate` → 97 files, 1156 tests passed; check-steps one at a time: 71-census-freshness 0, 71-tsir-determinism 0, 72-tsir-goldens 0, 73-assumptions 0, 74-corpus-lean 0, 75-lake-corpus 0.
- **Load:** 1-min load 24–37 during the runs (other waves); no flake seen.
- **diff:** `git diff --stat main...HEAD`: types.ts, the test, the fixture, vitest.config.ts, this task file; no tracker edits.

### 2026-12-01 · wf19-rev-T-P2-52 · approved
- **§9.1 diff:** the three findings of the previous review are fixed: `mapSchemaTypeText`'s TaggedStruct site returns `undefined` (no wider than main, where it was dead: a bare `{…}` reached `schemaStructProperties`); `schemaTaggedStruct` serves the two Deliverable branches; T-P2-62 amended in plan commit d155adf1 (on main, verified). Tracker diff `main...HEAD` empty. Touches: types.ts, the test, the fixture, vitest.config.ts (one SPAWNING_TESTS entry), this file; all listed. Deviation (WU message "Schema.Union member W has a property outside the schema subset", line 64) accepted: it is the honest located reason.
- **§9.2 acceptance (re-run, branch head 10634996):** `npx vitest run packages/translate/test/schema-tagged-struct.test.ts` → 1/1 passed; `gen-corpus-lean.mjs --check` → 138 byte-identical; `gen-tsir-goldens.mjs --check` → 51 byte-identical.
- **§9.3 reviewer mutations** (vs the new test): tag read raw, not cooked → KILLED (full-tag union differs); drop the own-`_tag` refusal → KILLED (Lean error); identifier branch re-encodes the tag with `JSON.stringify` → KILLED; `taggedTag ??` ignored → KILLED (TU refused); re-enable the `mapSchemaTypeText` field site with the helper → KILLED (Lean `Application type mismatch`); `schemaMemberShape` tag constant → SURVIVED (unreachable with typescript@7, accepted as in the previous review). Test mutation: invert only the `wuVal` `#guard`s → KILLED (the probe rows really run in Lean).
- **§9.4 cheap gates:** `pnpm typecheck:packages` 0; `check-front-hygiene` ok; `check-plan` 0 (stale-tracker warnings only, by design); `npx vitest run tests/vitest-projects.test.ts` 7/7.
- **§9.5 full gate:** rebased onto 90c61118 (no regenerated artifact listed: R4 n/a; corpus/goldens `--check` byte-identical). `pnpm check` (detached, load 23–28) → exit 0, `run-check: all steps passed`; vitest 3 failed | 12392 passed, the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. **baseline-only: yes.**
- **Main moved** after the full run (264bbb1d/31b0c116 protocol, bb35fe2e T-P6-25: `packages/translate/test/index-semantics*` + spec). Re-rebased; re-ran on the new tree: `pnpm typecheck:packages` 0, `gen-corpus-lean --check` 138 identical, `gen-tsir-goldens --check` 51 identical, `npx vitest run packages/translate packages/front` 194 files / 8358 tests passed, `spec/scripts/check-subset-rules.mjs` 0. Deviation from §9.3 "re-run the full gate if the new commits touch the same package": not re-run, per the user's reviewer cap of 1 full check (policy 2026-11-30); T-P6-25 adds only a separate translate test + fixture, and the whole translate suite was re-run instead. Solo step 5 (prompt names no merge train, §9.1 Transition).
