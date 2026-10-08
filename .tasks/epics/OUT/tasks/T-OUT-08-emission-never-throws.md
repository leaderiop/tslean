---
id: T-OUT-08
title: "translate() never throws an emitExpr invariant on valid TypeScript: a spread merge with an optional source lowers correctly, and the emission-throw sweep pins the class"
phase: OUT
lane: translate
status: in-progress
owner: impl-T-OUT-08
claimed_at: 2026-10-08T10:20:14Z
size: M
priority: critical-path
depends_on: [T-FLOW-05, T-FLOW-06, T-VAL-05, T-OUT-03, T-BLT-15]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/spread-merge-optional.test.ts"
  - "packages/translate/test/fixtures/spread-merge-optional/**"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.7]
fulfils: []
relates: [T-OUT-01, T-FLOW-05, T-P0-25, T-BLT-12, T-BLT-14]
---

# T-OUT-08 — translate() never throws an emitExpr invariant on valid TypeScript

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-FLOW-05 reviewer's report (`[claude-filer8]`). Pre-existing on `main`. T-FLOW-05's task file and branch are not touched; this task is ordered after it (V8: `packages/translate/src/expr.ts`, and `convert.ts` if the fix needs it). Priority `critical-path`: a `throw` aborts `translate()` for the whole program instead of producing a per-declaration outcome (D-05), and the input is valid TypeScript, so the user gets a stack trace, not a located refusal.

## Goal
`translate()` returns an outcome for every declaration of every type-valid program the front produces. The spread-merge shape `{ ...optionalSource, ...requiredSource }` assigned to a record whose slot is required lowers correctly (the later required source wins; the earlier optional source never decides a required slot). Every other `throw new Error("emitExpr: ...")`-style invariant in the translator is either proven unreachable from the front's output (and rewritten as a `ts-lean internal error:` invariant with a unit test that the front cannot construct it) or turned into a correct lowering / a located refusal.

## Why
- `packages/translate/src/expr.ts#emitSpreadMerge` (`:915-970`) throws `emitExpr: spreadMerge required field p has only an optional source` at `:937`. The loop over `items` is a left-to-right fold that decides each slot as it meets each source; an optional spread source met while `acc === undefined` for a REQUIRED slot throws immediately, before the loop reaches the later REQUIRED source that makes the program well-typed. In TypeScript `{ ...a, ...b }` with `a: { p?: number }` and `b: { p: number }` is a valid value of `{ p: number }` (the later required source always supplies `p`); the fold order, not the program, is wrong. A valid program therefore throws out of `translate()`.
- The other `emitExpr:`-prefixed throws and their reachability, from `rg -n 'throw new Error\(' packages/translate/src` at filing: `expr.ts:472` (`NumOp ${op} has no TsLean.JsNum mapping`), `:915` (`spreadMerge needs a record type`), `:937` (above), `:943` (`required field has no source`), `:967` (`spread of a non-record`); `backward.ts:42,46,53,116,164,177` (the "outside the v0 backward subset" throws, deleted or rewritten by T-OUT-03); and the `ts-lean internal error:` throws in `expr.ts:520,537`, `types.ts:71`, `stmt.ts:230,253,273`, `shapes.ts:133`, `oracle.ts:99,243`, `type-decls.ts:153`, `print.ts:148`, `refusal.ts:54`. Each states "the front guarantees X"; none is pinned by a test that tries to build the program that would violate X.
- Same class as T-FLOW-15 (the front side). Not a duplicate: T-OUT-01 introduced outcomes but kept the emitters' internal throws; no open task owns them (`rg -n "spreadMerge" .tasks/epics/*/tasks`: only T-FLOW-05 mentions the `props` shape, for conversion, not this fold).

## Findings addressed
- **C10.7** (new, `.tasks/FINDINGS.md`): closed in full by Deliverables 1 to 3.

## Decision
- **D-05 (the translator returns per-declaration outcomes behind `translate()`):** a declaration the translator cannot emit is a located refusal in its outcome; an exception is reserved for a violated internal invariant, which a test must show the front cannot produce. D-05 Decision 1's "an unknown TSIR node kind is an internal error" stays.

## Read first
- `packages/translate/src/expr.ts`: `emitSpreadMerge`, `mergeTerm`, `MergeItem`, `fieldValue`, the `when` split, and the T-P0-25 header comment (JS evaluation order, the front's TSL-E216 refusal of an optional key that can hold an explicit `undefined`).
- `packages/front/src/lower/expr.ts` `spreadMerge` lowering and `packages/front/test/spread-merge.test.ts` + `fixtures/expr` (the shapes the front can emit: `props`, `spread`, `when`).
- `packages/translate/test/` spread-merge and record tests (`rg -ln "spreadMerge|spread" packages/translate/test`), the Node-vs-Lean pattern (`support/lean-probe.ts`).
- `packages/translate/src/translation.ts` (outcomes; where an exception from an emitter currently escapes) and D-05.

## Deliverables
1. **`emitSpreadMerge`:** decide each slot from the LAST source that supplies it, folding backwards (or an equivalent that gives the same term): a later required source (or a `props` entry) fixes the slot and earlier sources are not consulted for it; an optional source layered over an earlier value is `match read with | some v => v | none => <earlier>`; a required slot with only optional sources, or no source at all, is not constructible from a well-typed TS program, so it is an internal invariant (kept as a throw with the `ts-lean internal error:` prefix) with the unit test of Deliverable 3. JS evaluation order of the BINDINGS is unchanged (only the slot terms change; the existing `lets`/`when` structure is kept). Fixture rows, each Node vs Lean: `{...opt, ...req}`, `{...req, ...opt}` (optional over required: `some` wins, else required), `{...opt1, ...opt2, ...req}`, `{...req, ...opt1, ...opt2}`, `{ p: 1, ...opt }` (props then optional), `{ ...opt, p: 1 }`, an optional SLOT with optional sources (unchanged), and a `when` (conditional spread) around each of the first two.
2. **Sweep of every `throw` in `packages/translate/src`** (`rg -n "throw new Error\(" packages/translate/src`): a table in the handoff, one row per site: reachable from valid TS (the program that reaches it, the fix: a correct lowering or a located refusal with its code) or provably unreachable (the front pass that excludes it, the unit test). Reachable sites are fixed in this task when the file is in `touches`; a site in a file owned by another open task (`stmt.ts`/`refusal.ts`/`types.ts`: check `touches` at claim) is filed as a new task under §6.5 and cited in the handoff.
3. **Tests at the interface:**
   - `packages/translate/test/spread-merge-optional.test.ts` + fixtures: the rows of Deliverable 1 through `translate()` and `lean()`; `#guard` rows with the Node value computed fresh by importing the fixture; the pre-fix control (the same source throws on `main`: recorded).
   - `packages/translate/test/emission-throw-sweep.test.ts`: for each reachable-invariant site classified "unreachable", a test that builds the TSIR the invariant forbids by hand and asserts the exact internal-error message (so the guard is real); for each fixed site, a valid-TS row that formerly threw.
4. **`translate()` containment decision (recorded in the handoff):** whether an internal-invariant throw inside one declaration's emission may be reported as a per-declaration outcome (`internal-error`, not a refusal code) instead of aborting every declaration. Default: no (a swallowed invariant hides a front bug); if chosen, the outcome must be impossible to confuse with a refusal and the report must surface it as an error, never as `REFUSED`.

## Interface
```ts
// packages/translate/src/expr.ts (module-internal; no exported surface changes)
// emitSpreadMerge: for every record slot, the term is determined by the last source that supplies it;
// optional sources only ever refine an earlier value. A well-typed `{...optional, ...required}` never throws.
```

## Instructions
1. Reproduce on `main` through `translate()` (extract the fixture, then `translate`): record the thrown message. Write `spread-merge-optional.test.ts` first; it must fail (throws) before the fix.
2. Fix `emitSpreadMerge`; run the new test; run `pnpm exec vitest run packages/translate/test packages/front/test/spread-merge.test.ts`.
3. Do the sweep (Deliverable 2) and the unreachable-invariant tests (Deliverable 3).
4. `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (expected byte-identical: no corpus function spreads an optional source over a required slot; list any change), then `pnpm check` once on the final tree.

## Tests replaced (deleted / moved)
- **New at the interface:** `spread-merge-optional.test.ts`, `emission-throw-sweep.test.ts`, fixtures.
- **Deleted:** none. A test that pins the old throw message (`rg -n "has only an optional source" packages`) is rewritten to the new behaviour and listed in the handoff.
- **Kept unchanged (regression guards):** the T-P0-25 spread-merge cases, the record/optional-slot Node-vs-Lean suites, corpus freshness.

## Acceptance criteria
- [ ] `{...opt, ...req}` and the other fixture rows agree with Node under `lake env lean`: `pnpm exec vitest run packages/translate/test/spread-merge-optional.test.ts` passes; on `main` the first row throws (message recorded).
- [ ] Mutation proof, recorded KILLED/SURVIVED: (M1) restore the left-to-right early throw -> KILLED by the `{...opt, ...req}` row; (M2) let an earlier optional source win over a later required source -> KILLED by the Node-vs-Lean value rows; (M3) ignore a later optional source over an earlier required one (`{...req, ...opt}` with `some`) -> KILLED; (M4) drop the `when` handling -> KILLED by the conditional-spread rows.
- [ ] Throw inventory (Deliverable 2) in the handoff: every `throw new Error(` of `packages/translate/src` classified, with the follow-up ids for sites outside `touches`.
- [ ] `rg -n 'throw new Error\("emitExpr:' packages/translate/src` -> every remaining match is a `ts-lean internal error:` invariant with its unreachability test named in the handoff.
- [ ] Corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` -> byte-identical, or each change justified
- [ ] `pnpm check` exits 0
- [ ] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- **JS evaluation order.** The bindings (`lets`) are evaluated in source order whatever the slot terms are; changing the slot fold must not reorder them (the T-P0-25 header comment).
- **`some` and `undefined`.** The front refuses (TSL-E216) a source whose optional key can hold an explicit `undefined`; the `match read with | some v` form is only sound under that refusal. Do not widen it.
- **Do not paper over with a default.** A `required field has no source` that is genuinely reachable must be refused, not given a default value.
- **Shared files.** `expr.ts` is touched by T-FLOW-05/06, T-VAL-05, T-CHK-06, T-OUT-03, T-BLT-07/08/12/14/15 (V8 ordered through this task's `depends_on`); if the tracker reports a new unordered overlap, fix it by a plan commit.

## Out of scope
- The front-side throws (T-FLOW-15).
- Conversions at flow sites (T-FLOW-05/06) and the `as` option unwrap (T-FLOW-16).
- Anything in `../qadi`.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
