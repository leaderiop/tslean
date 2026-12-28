---
id: T-OUT-08
title: "translate() never throws an emitExpr invariant on valid TypeScript: a spread merge with an optional source lowers correctly, and the emission-throw sweep pins the class"
phase: OUT
lane: translate
status: done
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
- [x] `{...opt, ...req}` and the other fixture rows agree with Node under `lake env lean`: `pnpm exec vitest run packages/translate/test/spread-merge-optional.test.ts` passes; on `main` the first row throws (message recorded).
- [x] Mutation proof, recorded KILLED/SURVIVED: (M1) restore the left-to-right early throw -> KILLED by the `{...opt, ...req}` row; (M2) let an earlier optional source win over a later required source -> KILLED by the Node-vs-Lean value rows; (M3) ignore a later optional source over an earlier required one (`{...req, ...opt}` with `some`) -> KILLED; (M4) drop the `when` handling -> KILLED by the conditional-spread rows.
- [x] Throw inventory (Deliverable 2) in the handoff: every `throw new Error(` of `packages/translate/src` classified, with the follow-up ids for sites outside `touches`.
- [x] `rg -n 'throw new Error\("emitExpr:' packages/translate/src` -> every remaining match is a `ts-lean internal error:` invariant with its unreachability test named in the handoff.
- [x] Corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` -> byte-identical, or each change justified
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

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

### 2026-10-08T10:50Z · impl-T-OUT-08 · in-progress → review
- Did: `packages/translate/src/expr.ts` `emitSpreadMerge`: each record slot is decided by the LAST source that always supplies it (an explicit `props` entry or a required key of a spread record); sources before it are not consulted, optional spread keys after it refine in order (`match read with | some v => v | none => <earlier>`). The `lets`/`when` structure and binding order are untouched. The three remaining spreadMerge invariants (non-record type, spread of a non-record, required slot with no source / only optional sources) and the NumOp row throw now carry the `ts-lean internal error:` prefix; no `emitExpr:` throw is left (`rg -n 'throw new Error\("emitExpr:' packages/translate/src` -> no match). New: `test/spread-merge-optional.test.ts` + `fixtures/spread-merge-optional/{input.ts,tsconfig.json}` (30 Node-vs-Lean `#guard` rows, values from importing the fixture; fixtures use `//@ exact` because R-Exact refuses a non-first spread of a non-exact value); `test/emission-throw-sweep.test.ts` (6 tests). `vitest.config.ts`: the new Lean-spawning test added to SPAWNING_TESTS (rule (d)); the path was added to this task's `touches` (check-plan valid). No existing test pinned the old message (`rg "has only an optional source" packages` only finds a doc comment of the new test).
- Acceptance: `pnpm exec vitest run packages/translate/test/spread-merge-optional.test.ts packages/translate/test/emission-throw-sweep.test.ts packages/translate/test/spread-merge.test.ts packages/front/test/spread-merge.test.ts` exit 0 (23 tests); control: with main's expr.ts the two new spread-merge-optional tests FAIL, `translate()` throws `emitExpr: spreadMerge required field p has only an optional source`; `gen-corpus-lean|gen-tsir-goldens|gen-loop-examples|gen-lean-grids|gen-lean-tokens --check` exit 0 x5 (byte-identical: no golden, corpus, digest or DRT report moves, so no DRT run); `node scripts/check-builtin-ids.mjs` exit 0; `pnpm typecheck:packages` exit 0 (after a first full check failed step 60 on a flatMap union type, fixed in b12505d1); ONE full `pnpm check` on HEAD b12505d1 exit 0, ratchet "8907 tests, 0 unexpected failure(s), 3 known failure(s)" (the 3 evaluate-decision differential KNOWN-FAILURE lines), steps 50-53 (lake library, tests+axiom audit, examples, loop examples) ok, load 9-23 during the run. `node scripts/check-plan.mjs` exit 0 (trackers stale on the branch by design).
- Tree: ddec15011e70c08c20406f62cea932ce54743a30 (code tree at b12505d1; this commit adds only the task file); base 7dcb3a41 (main at worktree creation).
- Baseline-only: no
- Probes: spread-merge-optional (Node vs Lean): M1 restore the left-to-right early throw (main's expr.ts) KILLED; M2 an optional source before the required one wins (refine over every non-base supplier) KILLED; M3 ignore optional sources after the base KILLED (also by the old spread-merge.test.ts); M4 `when` else-branch emitted from the then-branch KILLED; an equivalent mutant (base = max(base,i)) SURVIVED by construction. Sweep: NumOp guard removed KILLED; non-record spread turned into a refusal KILLED; missing source defaulted to `none` KILLED. An extra mutant "first required supplier is the base" is caught only by the old `required overlap` row of spread-merge.test.ts (the new fixture has no required-required row; kept as is).
- Regenerated artifacts: unchanged (all five generators byte-identical; corpus digest untouched). Census `cmp` NOT run: the default census is front-only and this diff touches neither packages/front nor packages/tsir (`git diff main --stat` lists only translate/src/expr.ts, tests, fixtures, vitest.config.ts, this file), so it is identical by construction; nothing was written under ../qadi. Lake: no Lean file changed; the lake library/tests/examples steps ran inside the full check (ok).
- Flakes: none
- Evidence: commits 703ffae4, b12505d1 on tsl/T-OUT-08-emission-never-throws.
- Deviations: (1) `vitest.config.ts` added to `touches` (SPAWNING_TESTS rule (d)). (2) Census cmp skipped with the justification above. (3) Deliverable 2 sites in files outside `touches` were all classified unreachable/invariant or non-TS-input, so no file there changed and no follow-up task is needed. (4) The fix is a forward fold restricted to start at the last always-supplying source, equivalent to the backward fold of the task text.
- Open: Deliverable 4 decision: NO containment. An internal-invariant throw still aborts `translate()` (a swallowed invariant would hide a front bug); every invariant below is pinned so it cannot be reached from the front. Gaps: stmt.ts:262 (`break`/`continue` crossing an inline frame with no Lean jump) and stmt.ts:282 (jump to unknown loop id) cannot be built by hand (targets are always frames of the flow stack), covered only by loops.test.ts positives; type-decls.ts:153 (non record/union member in a recursive group): an enum has no outgoing reference so it cannot be in a cycle, an alias is expanded away before, no hand-built TSIR can express it. C10.7 is closed by this task (fixture + sweep).
  Throw inventory (rg "throw new Error\(" packages/translate/src; "pin" = test in emission-throw-sweep.test.ts):
  | site | class | reached from valid TS? / test |
  |---|---|---|
  | expr.ts NumOp row (:267) | invariant | schema NumOps all in NUM_OP_TABLE; pin (and `satisfies Record<NumOp,1>` list) |
  | expr.ts :315, :332, types.ts :72 (option none both) | invariant | front refuses it (TSL-E2xx); pin on a param type and an expression |
  | expr.ts spreadMerge "only an optional source" | WAS REACHABLE (`{...opt, ...req}`, first position non-exact or exact params) | fixed; now internal error for a required slot with only optional sources (type error in TS); pin + 30 fixture rows |
  | expr.ts spreadMerge "no source" / "needs a record type" / "spread of a non-record" | invariant | front refuses unions (E103), index signatures (E106), arrays (E104), generics (E122), `T|undefined`/string/function (E216), null/undefined (E100); a tuple is a translator refusal (E500). Probed through the front; pins for all three |
  | refusal.ts assertNever (:55) | invariant (D-05: unknown node kind) | pin with an unknown expression kind |
  | stmt.ts :239 return in for init/update | invariant | the front refuses a block lambda in a for head (TSL-E213, probed); pin |
  | stmt.ts :262, :282 | invariant | see gaps |
  | shapes.ts :133 shape name collision | invariant (2^-32 hash) | pin with a seeded sink |
  | print.ts :148 lone surrogate in a Lean String literal | invariant | callers route through jsStringTerm (lone-surrogate-literals.test.ts); probed keys, case labels, tags, consts: emitted or refused, never thrown |
  | type-decls.ts :153 | invariant | see gaps |
  | oracle.ts :85, codec.ts :44 (not a declaration id) | invariant | ids come from the TSIR id constructors (branded types) |
  | lean-names.ts :116 checkModuleCollision | test-only helper, not called by the product | n/a |
  | lean-names.ts :340 `bug`, :347 root problem, sourcemap.ts :81 `bug` | invariant / caller configuration (invalid Lean root option, not TS input) | n/a |
  backward.ts sites listed at filing no longer exist (T-OUT-03).
- Next: reviewer: re-run the two new test files, the five generators, check-plan on main after merge; merge, regenerate both trackers, remove the worktree ../tsl-T-OUT-08.

### 2026-10-08T13:55Z · claude-reviewer-T-OUT-08 · review → done
- Verdict: APPROVED, merged. Rebased onto main b93e444d (the 8 new main commits touch only T-RUN-11/T-CHK-22 files; none touches `packages/translate/src`); rebased code SHAs 6fe434cd (fix), 6dbc445b (typing), c5da817b (handoff), reviewer commit on top (tests only).
- Soundness probes (own, Node vs real Lean, through `extractProgram` + `translate()`; throwaway files, removed): (1) 581 generated functions x 8 random inputs = 4648 `#guard` rows, every ordering/mix of 1 to 3 sources drawn from `...opt`, `...opt2`, `...req`, `...req2`, `p: n`, `p: 1`, `...(c ? a : b)`, `...(c ? r : s)`, `...mkOpt(n)` (call result), `...mkReq(n)`, `...{ ...a, ...r }` (nested spread), `...{ p: n }`, to a required and an optional slot (TS-invalid combinations dropped by tsc): all agree; the same set under `exactOptionalPropertyTypes: false` (1743 rows): all agree. (2) 2-slot records (`x?`/`y` against `x`/`y?`), spread of a spread, three-way spreads with call results, `{ ...a, x: n, ...b }`, `{ ...b, x: n, ...a }`, records in arrays (`reduce`), spreads in callbacks, `when`/else rows, switch arms, a closure, `{ ...z, x: undefined }` into `x?: number | undefined` (explicit undefined overrides: matches Node): 300 rows all agree. Refused, never thrown: spread of a source whose optional key may hold `undefined` (TSL-E216), null/undefined/array/string spreads (E216), getters (E214), `Object.keys`/`JSON.stringify` of a merged object (E305), side-effecting call sources (E302), destructuring rest (E230). (3) Throw fuzz: 14 seeds x 300 generated type-valid programs (spreads, optional fields, destructuring, switch, loops, ternaries, closures, generics, unions, try/catch) = ~4000 programs through `extractProgram` + `translate()`: 0 exceptions, 0 project refusals; name-collision probe (`x`, `x_1`, `x1`, `$x`, `ß`, `def`, `end`, `match`, `Nat`, interface+const `foo`, `A_B`/`AB`) translates and `buildSourceMap`s clean.
- Throw walk: `rg "throw |assertNever|bug\("` over `packages/translate/src` classified independently; `rg 'throw new Error\("emitExpr:' packages/translate/src` empty. Reachable from valid TS: none left (the spread-merge site was the only one). The implementer's inventory is accepted with one correction: `stmt.ts` `crosses no frame yet has no Lean jump` CAN be pinned by hand (a `break`/`continue` in the update of an inner `for` that targets the outer loop): test added. `stmt.ts` `jump to unknown loop` (dispatch keys come from `flow.targets` itself) and `type-decls.ts` `inside a recursive type group` (an enum has no outgoing edge so is never in a cycle; aliases are split out) cannot be reached through any TSIR the public entry accepts; accepted as unpinned. Containment decision (no per-declaration internal-error outcome; a violated invariant aborts `translate()`) accepted: the judge finds no reachable invariant.
- Reviewer additions (tests only, in `spread-merge-optional` and `emission-throw-sweep`): three fixture functions `reqReq`, `optReqReq`, `reqThenProps` and 5 rows (the implementer's fixture had no required-required row, so the mutant "first always-supplying source is the base" survived it and was caught only by the older spread-merge.test.ts); one sweep test for the `break`/`continue` invariant.
- Mutations (19 on `expr.ts`, 1 on `stmt.ts`; all KILLED): pre-fix file restored; optional sources before/at the base also refine; optional after base ignored; first (not last) always-supplier is base (now killed by the new fixture); required keys never base; props never base; optional slot earlier wins; optional slot first optional dropped; explicit properties ignored; base read without conversion (killed only by spread-merge.test.ts); no-source invariant removed; NumOp prefix reverted; non-record spread to a refusal; `when` else = then; `when` then drops later sources; supplier order reversed; only-optional invariant removed; base read dropped; required refine self-reference; stmt.ts jump invariant to a refusal.
- Acceptance (rebased tree): the four vitest files exit 0; gen-corpus-lean, gen-tsir-goldens, gen-loop-examples, gen-lean-grids, gen-lean-tokens `--check` exit 0 x5 (nothing moves); `node scripts/check-builtin-ids.mjs` 0; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` 0; `node scripts/check-translate-imports.mjs` 0; `node scripts/check-plan.mjs` 0 (trackers stale on the branch by design; V8 for the `vitest.config.ts` touch raised nothing, no plan commit needed). Census cmp not needed: no change under `packages/front` or `packages/tsir`.
- Observation (not a finding against this task): under `exactOptionalPropertyTypes: false` a spread source's optional key can hold an explicit `undefined` at run time while the front's E216 check reads only the declared type node; the translation models absent-or-value, as the existing compiler-option assumption states (project.ts). Unchanged by this task (the `match read with | some v` forms predate it).

### 2026-12-28T03:10Z · obj-O5 · correction of the table of throws (T-P6-462)
- The row `expr.ts spreadMerge "needs a record type"` was wrong: a well-typed program reached it. The front end refuses a union that has no tag (`TSL-E103`), and not a tagged one: `const t: U = { ...u, ...(c ? { x: 8 } : { k: "d" as const, y: 4 }) }` has the type of the union and came through as a `spreadMerge` at it. T-P6-462 lowers it to a conditional with one literal in each arm, or refuses it `TSL-E214`. After that the class "invariant" is right again for this row.
- The decision of no containment (Deliverable 4) is replaced for the emission of functions and constants by T-P6-464.
