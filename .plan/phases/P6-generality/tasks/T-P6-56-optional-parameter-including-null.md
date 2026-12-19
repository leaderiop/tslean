---
id: T-P6-56
title: "Optional parameter whose type includes null (`x?: T | null`): lower the null-and-undefined option that `TSL-E123` refuses today (29 tempo declarations, including every core `inputDate`)"
phase: P6
lane: front
status: done
owner: wf115-impl-T-P6-56
claimed_at: 2026-12-18T21:17Z
size: M
priority: normal
depends_on: [T-P6-01b]
human_gate: null
touches:
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/front/src/lower/default-params.ts"
  - "packages/tsir/src/schema.ts"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/src/version.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/convert.ts"
  - "packages/translate/src/codec.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/compare.ts"
  - "packages/cli/src/commands/analyze.ts"
  - "lean/TsLean/Nullish.lean"
  - "lean/TsLean.lean"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Oracle.lean"
  - "packages/front/test/null-and-undefined-option.test.ts"
  - "packages/front/test/fixtures/null-and-undefined-option/**"
  - "packages/translate/test/null-and-undefined-option.test.ts"
  - "packages/translate/test/fixtures/null-and-undefined-option/**"
  - "packages/tsir/test/null-and-undefined-option.test.ts"
  - "packages/tsir/test/version.test.ts"
  - "packages/cli/test/analyze.test.ts"
  - "packages/tsir/test/value.codec.test.ts"
  - "packages/tsir/test/sample.tsir.json"
  - "packages/tsir/test/schema.test.ts"
  - "packages/front/test/default-parameter-values.test.ts"
  - "packages/front/test/internal-error-sweep.test.ts"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/null-undef.test.ts"
  - "packages/front/test/primitive-unions.test.ts"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/call-callee-guard.test.ts"
  - "packages/translate/test/callee-option-unwrap.test.ts"
  - "packages/translate/test/emission-throw-sweep.test.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/mutation-emit-shapes.test.ts"
  - "packages/translate/test/mutation-emit-translation.test.ts"
  - "packages/translate/test/mutation-emit-types.test.ts"
  - "packages/translate/test/mutation-expr-s02.test.ts"
  - "packages/translate/test/mutation-expr-s06.test.ts"
  - "packages/translate/test/mutation-expr-s09.test.ts"
  - "packages/translate/test/null-undef.test.ts"
  - "packages/translate/test/primitive-unions.test.ts"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/drt/test/null-and-undefined-option.test.ts"
  - "fixtures/golden/tsir/**"
  - "spec/components/005-tsir-v0.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/009-drt-encoding.md"
  - "spec/components/016-construct-coverage.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
hub_exclusive: []
kpis: [TSL-C3, TSL-S3]
adrs: [ADR-EL-001, ADR-EL-004]
evidence: []
ccr: CCR-EL-346
---

# T-P6-56 — Optional parameter whose type includes null

> **Status:** `todo` · **Size:** M · **Lane:** front (+ tsir, translate) · **Priority:** normal
> **Depends on:** [T-P6-01b](T-P6-01b-generality-readmission.md) (tempo vendored)
> **Filed by:** D-17 (H-17 resolved, option (a) amended, owner-delegated agent panel wf_33cfb128-c40, 2026-12-15).
> **Unblocks:** [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

A value whose type holds both `null` and `undefined` (an optional parameter `x?: T | null`, and `T | null | undefined`) lowers to a TSIR form that keeps the two nils apart (`x === null` and `x === undefined` are distinguishable, truthiness and `??` are exact), so tempo's core `inputDate?: MaybeDateInput` parameters stop being refused `TSL-E123`.

## Why

D-17 (panel measurement, confirmed by grepping the plan): `TSL-E123` (null with undefined) refuses 29 tempo declarations, including every core function's `inputDate`, and no task covers it — T-P6-08 explicitly keeps `TSL-E123` refused (its instruction 1: "TSL-E123 stays for both"). Without it, no D-13 §6 tempo property extracts.

## Read first

- T-P6-08's handoff (the `typeofUnion` form and its `none === "both"` internal-error path, which this task replaces by a real form)
- spec 005 (TSIR option forms), spec 008 `TSL-E123`
- `fixtures/generality/tempo@e80e7f2/src/types.ts` (`MaybeDateInput`) and the core functions

## Acceptance criteria

- [x] Node-vs-Lean rows over {undefined, null, a present value} for `===`/`!==` against both nils, truthiness, `??`, `?.`, and default-parameter interaction (T-P6-31) — `pnpm vitest run packages/translate/test/null-and-undefined-option.test.ts` → exit 0
- [x] the DRT generator produces both nils for such a type
- [x] the handoff lists tempo's 29 declarations and the code each is refused with after the change
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 after regeneration
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `null == undefined` is true but `null === undefined` is false: never collapse the two nils into one `none`.
- A TSIR form change is versioned (spec 005 §8): bump the minor and keep older documents readable.

## Out of scope

- `Date` itself (T-P6-52); the `string | Date` union (T-P6-57).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1; now touches `packages/tsir/src/schema.ts`: a TSIR form change, §7 exception (a), solo review. Reason (judge): The two-nil option is a TSIR form change: `schema.ts`, `value.ts` and `version.ts`, with §7 exception (a) solo review. It also covers the translate option consumers (`types.ts`; `expr.ts` and `stmt.ts` for `??` and truthiness; `convert.ts`; `codec.ts` and `oracle.ts`) and `drt/arbitrary.ts`. `tsir/src/**` and `translate/src/**` are replaced by these files. It still waits for T-P0-76 on `translate/stmt.ts`, which is not a hub, and it goes before T-P6-22.

### 2026-12-18T22:55Z · wf115-impl-T-P6-56 · in-progress → review
- Premise: the workflow prompt framed this as "a reviewer requested changes", but the task was `todo` with no branch, worktree or earlier entry. It was claimed fresh per §5 (plan commit ad2c73614), and touches were amended under the lock (4dbb3f306, a67bb8d8d, 7aeeaf8e9, 096f10f97).
- Did:
  - TSIR: `T | null | undefined` is the option whose `none` is `both`, so TSL-E123 is no longer raised for it (front `types/map-type.ts`). TSL-E123 stays for a nil beneath an option's nil (an instantiated type parameter or `void`), now also beneath `both`, and for an optional field `x?: T | null`.
  - Version: `tsir/0.15` (`version.ts`; 0.14 and older are still accepted; "both" is read in every version). `schema.ts` is net unchanged.
  - Default parameter (`default-params.ts`): `x: T | null = d` lowers to `x' === undefined ? d : x'`. `null` passes through, as in Node.
  - Front hub `lower/expr.ts`: the message only (TSL-E214 for `g?.()` over both nils).
  - New Lean carrier `TsLean.Nilable` (`lean/TsLean/Nullish.lean`: `undef | null | val`, with `isUndef`/`isNull`/`val?`/`notUndef?`/`notNull?`/`ofUndefOption`/`ofNullOption`/`map`/`elim` and `Logic.Nullish`).
  - Wire: tsl-value gains `{"null":true}` (`TslValue.null` in `Value.lean` and `tsir/src/value.ts`; the form `nilable`; `encNilable`/`decNilable` in `Oracle.lean`).
  - Translator (`types.ts`, `convert.ts`, `expr.ts` hub, `stmt.ts`, `codec.ts`):
    - `===`/`!==` against either nil uses `isNull`/`isUndef`. Narrowing goes through `notUndef?`/`notNull?`/`val?`.
    - Truthiness is `Option.any` over `val?`.
    - `??` and `||` work through `val?`. An omitted argument and falling off the end both give `Nilable.undef`. A callee is unwrapped through `val?`.
    - Conversions into and out of `Nilable` (from each nil, from a one-nil option, from a value, and to `unknown`).
    - Refused TSL-E500 where no emission exists: `===` with a non-nil, `&&`, a both-valued `??`/`||`/`?.` result, `typeof`, string concatenation, an element read of `(T | null)[]`.
  - DRT (`arbitrary.ts`): draws `undefined`, `null` and present values. `compare.ts` reports `null` vs `undefined` as a mismatch. The `analyze` printer prints `null`.
  - Specs (CCR-EL-346): 005 rev 1.34, 008 rev 1.95, 009 rev 1.25, 016 rev 1.21, README rev 1.351.
- Tests:
  - New tests: front, translate, tsir and drt `null-and-undefined-option.test.ts`, plus the fixture `packages/front/test/fixtures/null-and-undefined-option/`. The translate test is classified in `SPAWNING_TESTS` (membership-only).
  - 23 shared tests updated from TSL-E123, or the retired "no Lean carrier" internal errors, to the new behaviour. Where the both-option served as a probe of an undecided type (truthiness), it was replaced by a reference to an undeclared type.
- Acceptance:
  - `pnpm vitest run packages/translate/test/null-and-undefined-option.test.ts`: exit 0, 5 tests (via `npx vitest run tests/vitest-projects.test.ts packages/translate/test/null-and-undefined-option.test.ts`: exit 0, 12 tests). The Node-vs-Lean rows cover {undefined, null, present} for `===`/`!==` on both nils, truthiness, `??`, `||`, `?.`, narrowing, relay, omitted arguments, a callee of both nils, the fall-off, and the default parameter (`withDefault`/`Omit`/`Null`/`Given`).
  - DRT generator: `packages/drt/test/null-and-undefined-option.test.ts` exit 0 (400 draws: `undefined`, `null` and numbers, each encodable at the type).
  - `node scripts/tsl-census.mjs --corpus generality --check`: exit 0.
    - TSL-E123: 35 → 4 (tempo 1, zod 3); E103: 32 → 62; E117: 8 → 9.
    - TSL-C3: 13.33 % (70/525), unchanged from main. The tempo declarations move from E123 to their next refusal, E103 (`string | Date`, T-P6-57). H-15 is untouched.
  - `pnpm check` exits 0: deferred to §9 step 5.
  - Pre-review gate, whole suites: `npx vitest run packages/tsir` exit 0 (2097 tests); `packages/drt` exit 0 (499); `packages/front` exit 0 (9016); `packages/translate` exit 0 (3328); `packages/cli` exit 0 (927).
  - Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs.
  - Cheap gates:
    - `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0.
    - `node scripts/check-plan.mjs` exit 0 (759 tasks valid); `node scripts/check-plan.mjs --touches-diff T-P6-56` exit 0 (59 paths, all inside touches).
    - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` exit 0 (341 registered/cited).
    - `node scripts/check-lean-axioms.mjs TsLean` exit 0 (clean).
    - `lake build TsLean` and `lake build TsLean.Tests.Value TsLean.Tests.Oracle TsLean.Tests.Facade TsLean.Tests.Unknown` both OK.
- tempo's 29 TSL-E123 declarations, with the code each gets after the change:
  - 28 are refused TSL-E103, the `string | Date` union `MaybeDateInput`, which is T-P6-57's: addDay, addHour, addMillisecond, addMinute, addMonth, addSecond, addYear, applyOffset, date, dayEnd, dayOfYear, dayStart, handleOverflow (`handleDateOverflow.ts`), hourEnd, hourStart, minuteEnd, minuteStart, monthDays, monthEnd, monthStart, offset, removeOffset, weekEnd, weekNumber, weekStart, yearDays, yearEnd, yearStart.
  - `t:src/relative.ts#RelativeOptions` stays TSL-E123: its optional field `base?: MaybeDateInput` (an optional key that also admits `null`).
- Tree: `fd3e79956e08b05ac14fbd295288615763478c57` (before this entry); base `096f10f97`.
- Baseline-only: no. No full check was run (§7: `schema.ts` net unchanged; `vitest.config.ts` is membership-only).
- Probes: 15 hand-applied mutants, 15 killed:
  - default-params cond→nullish (front test)
  - eq isNull↔isUndef (`mutation-expr-s02`)
  - truthiness payload test dropped (`mutation-expr-s06`)
  - narrow notUndef?↔notNull?; omitted argument undef→null; fall-off undef→null; convert ofNullOption↔ofUndefOption; convert nil constants swapped; `&&` refusal dropped; Lean `decNilable` null→undef (all by the translate test)
  - value.ts encode null→undef and decode null→undefined (tsir test)
  - arbitrary both→undefined only; compare `case "null"` dropped (drt test)
  - analyze null printer (`analyze.test.ts`)
  - Two equivalent mutants were removed as redundant code: the `none === "both" ||` disjunct of the nil-beneath guard (no nil kind equals `both`) and the null disjunct of the DRT option comparison (two nulls are equal in the `switch`).
- Regenerated artifacts:
  - `fixtures/golden/tsir/**` (`schemaVersion` tsir/0.15).
  - `.reports/tsl/census/generality/**`.
  - `packages/cli/test/golden/corpus.report.digest.json`: report sha only, claims part unchanged. It was written by `pnpm ts-lean verify --gate --report .tmp/verify-report.json --digest ...`. The committed `.reports/tsl/verify/report.json` is held by T-P2-28 and was not rewritten; no gate reads it.
- Flakes: none.
- Hubs: `hub packages/front/src/lower/expr.ts shared 1/2`, `hub packages/translate/src/expr.ts shared 1/2`. No other active holder, so `git merge-tree` has no co-holder to run against: clean.
- Deviations:
  1. Estimate miss: the touches grew by the Lean carrier files, `drt/compare.ts`, `cli/analyze.ts`, and 24 shared test files plus the digest (four §6.3 amends). Accepted.
  2. `RelativeOptions` (an optional field of both nils) stays TSL-E123: an optional key that also admits `null` is out of this task's carrier. Follow-up candidate.
- Open:
  - The `leanKey` no-carrier fallback in `packages/translate/src/convert.ts` (catch → `undefined` / the chain's last alias) has no type that reaches it any more, only a record-shape-name collision. It is a cleanup candidate for a later task.
  - `?.` whose result is both nils, `&&` over both nils, `typeof` and string concatenation of both nils stay TSL-E500.
- Next: the reviewer runs `pnpm check` (§9 step 5). The DRT exception of §9 applies (`packages/drt/**` and `lean/TsLean/**` changed), but mutation runs are deferred (D-21).

### 2026-12-19T00:20Z · wf115-rev-T-P6-56 · review → in-progress (changes requested)
- Reviewed the branch at fd46a683d (base 096f10f97 = main, so no rebase was needed). The tracker diff vs main is empty. `node scripts/check-plan.mjs --touches-diff T-P6-56` → exit 0 (59 paths). `pnpm typecheck:packages` → exit 0. `lake build TsLean` → OK.
- Acceptance, re-run: `npx vitest run tests/vitest-projects.test.ts packages/{translate,drt,tsir,front}/test/null-and-undefined-option.test.ts` → exit 0, 27 tests.
- Reviewer probes, at the public interface: a throwaway fixture extracted, translated and elaborated with `lake env lean`; it is not committed.
  - Correct, by reading the emission and elaborating it: `x ?? null`, `x ?? undefined`, `x || null`, a mutable `let y: number | null | undefined`, `x !== undefined && x === null` on a local, `x === null ? 1 : x === undefined ? 2 : x`, `!!x`, conversion to `unknown`, `[x, null, undefined]`, a `{ v: x }` record, a callee parameter `(x?: number | null) => number` called with `null` and with no argument, and a local relay.
  - FAILED: a record field declared `f: number | null | undefined` (not optional). Before T-P6-56 it was TSL-E123; it now maps to `Nilable`. Read where the checker narrowed it, it is reported `emitted` by `translate()`, but the Lean does not elaborate:
    - `r.f !== undefined && r.f === null` emits `(r.f).isNone`.
    - `r.f !== undefined && r.f !== null ? r.f + 1 : 0` emits `r.f.getDM`.
    - `if (r.f) return r.f` emits `r.f.getDM`.
    - `r.f !== undefined ? r.f : 0` emits `if … then r.f else …` at `Option JsNum`.
    - Lean: "Invalid field `isNone`/`getDM` … of type `Nilable JsNum`" and "Application type mismatch: r.f has type Nilable JsNum but is expected to have type Option JsNum".
    - Cause: `nilableCarrier` (eq) and `narrow` (expr.ts) recognise only a `var` whose local is declared both. A member read carries only its narrowed TSIR type, so `optionNone` and the option paths treat it as a one-nil `Option`.
    - Effect: a declaration that was a clean per-declaration refusal on main is now "emitted" Lean that breaks the elaboration of its whole module.
- Mutations (independent of the implementer's list):
  - `tsir/src/value.ts` check: `v.k === "null" && ty.none === "both"` → `v.k === "null"`. Killed by `packages/tsir/test/null-and-undefined-option.test.ts`.
  - `translate/src/convert.ts`: the out-of-both refusal `if (src.k === "option" && src.none === "both") return undefined` removed. SURVIVED the whole `npx vitest run packages/translate` (207 files, 3328 tests).
- Not run, because of the bounce (§9 order): the generality census `--check`, the check-steps, the whole suites of the other packages, and the pre-merge gate. Baseline-only: n/a.
- Findings (changes requested):
  - [ ] F1: a narrowed read of a `T | null | undefined` value that is not a local (at least a record field `f: T | null | undefined`; check element and other member reads too) must either be emitted through the `Nilable` carrier (`isNull`/`isUndef` for `===`, `notUndef?`/`notNull?`/`val?` for the narrowed read, as `narrow` does for a local) or be refused (TSL-E500, or TSL-E123 at the front for such a field). It must never be reported `emitted` with Lean that fails to elaborate. Add Node-vs-Lean rows (or refusal assertions) to `packages/translate/test/null-and-undefined-option.test.ts` for the four forms above: `r.f === null` after `r.f !== undefined`, the payload after both tests, truthiness then read, and `r.f !== undefined ? r.f : 0`.
  - [ ] F2: the convert.ts out-of-both refusal (`plan`, `src.none === "both"` → `undefined`) has no killing test. Add a test that pins the refusal, or record why the mutant is equivalent on every reachable input.

### 2026-12-19T00:58Z · wf115-impl-T-P6-56 · in-progress → review
- Fixed the review findings on 9468f2b4b (base still 096f10f97 = main). No touches amendment: every changed path was already in touches.
- F1, fixed by emitting through the carrier (`packages/translate/src/expr.ts`, `types.ts`):
  - A record field declared `T | null | undefined` (plain `.f` read, nested `o.s.f` included) is read like a local declared both (`narrow`). Narrowed to `T | null`, it is `(TsLean.Nilable.notUndef? r.f).getDM`. Narrowed to `T | undefined`, it is `notNull?`. Narrowed to the payload, it is `(TsLean.Nilable.val? r.f).getDM`. The `val?` read covers all three existing unwrap paths: plain, union variant and `typeof` member.
  - A tuple member declared both and read at a literal index works the same way (`emitTupleRead`). `tupleReadNarrows` (types.ts) now counts the one-nil narrowing as an unwrap.
  - `=== null` / `=== undefined` on such a narrowed read keeps the existing option test: the read is already the one-nil `Option`, so `isNone` is exact. `nilableCarrier` is unchanged.
  - Other non-local reads were already refused TSL-E500, so they need no change: array element of `(T | null | undefined)[]`, plain-object property of `Record<string, T | null | undefined>`, and `?.f` whose value is both.
  - Rows: the fixture `packages/front/test/fixtures/null-and-undefined-option/input.ts` gains `Slot`/`Outer` and 13 functions. Each runs as Node-vs-Lean rows over {undefined, null, 0, 3} in `packages/translate/test/null-and-undefined-option.test.ts`.
  - The reviewer's four forms are covered: `fieldIsNull` (a), `fieldPlusOne` (b), `fieldTruthy` (c) and `fieldNotUndef` (d).
  - Also covered: `fieldIsUndef`, `fieldNotNull`, `fieldNested`, `fieldWhole`, `fieldNullArm`, `fieldUndefArm`, `memberPlusOne`, `memberNotUndef`, `memberIsNull`.
- F2, test added: `packages/translate/test/mutation-convert.test.ts`, "out of an option of both nils … there is no conversion, never the identity". It pins TSL-E512 for both → `num | undefined`, both → `num | null`, `Src | null | undefined` → `Dst | undefined`, and record `Both` → record `OneNil`. The mutant that removes `if (src.k === "option" && src.none === "both") return undefined` now fails it: received `v`, the identity.
- Implementer mutations (hand-applied, each restored), as `mutation → killing test`:
  - field one-nil narrowing dropped → translate `null-and-undefined-option` "every row agrees with Node"
  - field `notUndef?`↔`notNull?` → same test
  - field `val?` dropped → same test
  - field `storedBoth` forced true → `expr.test.ts` / `mutation-expr-s0*` (optional and union field reads)
  - tuple one-nil narrowing dropped → "every row agrees"
  - tuple `notUndef?`↔`notNull?` → same test
  - tuple `val?` dropped → same test
  - tuple `both` forced true → `expr.test.ts` / tuple tests
  - `tupleReadNarrows` both line dropped → "every row agrees"
  - convert out-of-both refusal removed → `mutation-convert` (F2 test)
  - 10/10 killed.
  - Design note: a first version also read the field raw, as the carrier, for `=== nil`. Its mutants survived because the narrowed `Option` test is equivalent, so that code was removed.
- Acceptance:
  - `npx vitest run tests/vitest-projects.test.ts packages/translate/test/null-and-undefined-option.test.ts packages/front/test/null-and-undefined-option.test.ts`: exit 0, 18 tests.
  - DRT generator: unchanged by this fix. `packages/drt` suite exit 0.
  - `node scripts/tsl-census.mjs --corpus generality --check`: exit 0.
  - tempo's 29 declarations: unchanged from the entry above.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Pre-review gate, whole suites (`npx vitest run packages/<pkg>`):
  - translate exit 0 (207 files, 3329 tests)
  - front exit 0 (9016)
  - cli exit 0 (927)
  - drt exit 0 (499)
  - tsir exit 0 (2097)
- Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` alone, all exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs.
- Cheap gates:
  - `pnpm typecheck:packages` exit 0
  - `node scripts/check-front-hygiene.mjs` exit 0
  - `node scripts/check-plan.mjs` exit 0 (759 tasks valid; warnings only)
  - `node scripts/check-plan.mjs --touches-diff T-P6-56` exit 0 (59 paths inside touches)
- Hubs: `hub packages/translate/src/expr.ts shared 1/2`: no other active holder, clean. `packages/translate/src/types.ts` is held by no other active task.
- Tree: `4b30b420fc51c5b631863586d0ce11ba992dfdda` (at 9468f2b4b, before this entry).
- Baseline-only: n/a (no full check run, §7). Flakes: none. Load during the gates was 10 to 20.
- Findings:
  - [x] F1
  - [x] F2

### 2026-12-19T01:20Z · wf115-rev-T-P6-56 · review → in-progress (changes requested)
- Re-review of 970b4a40e (fix 9468f2b4b; base 096f10f97 = main, no rebase needed). Steps 1 to 4 for the new diff, plus the finding-specific tests and mutations.
- Step 1: tracker diff vs main is empty. `node scripts/check-plan.mjs --touches-diff T-P6-56` → exit 0 (59 paths). The vitest.config.ts hunk is a SPAWNING_TESTS membership only, and `schema.ts` has no net diff, so §7 exceptions (a)/(b) do not apply (train review).
- Step 2, acceptance re-run: `npx vitest run tests/vitest-projects.test.ts packages/{translate,front,drt,tsir}/test/null-and-undefined-option.test.ts packages/translate/test/mutation-convert.test.ts` → exit 0, 6 files, 119 tests.
- F1 confirmed fixed. A throwaway probe (not committed) was extracted, translated and `#guard`-evaluated against Node in real Lean: 13 emitted functions over {undefined, null, 0, 3} or {0..3}, 58 guards, all agree. It covered `r.f ?? 5`, destructuring `const { f } = r`, `r.f === null || r.f === undefined ? 0 : r.f`, a field typed through an alias `M = number | null | undefined`, a generic `Box<number>.v`, a narrowed field passed to a `number | null` parameter, `r.f !== undefined && r.f ? …`, `rs.map(r => r.f ?? 0)`, `r.f !== undefined ? r.f === null : false`, a direct `r.f === undefined` and `r.f !== null`, an element-then-field read, a union-of-records field narrowed to a variant (`tagField`), and a primitive-union field read at a typeof member (`typeofAfterNils`). Three forms are refused cleanly and never emitted: typeof directly on the both field or member (TSL-E500), `!= null`, and `switch (r.f)` (front refusal).
- F2 confirmed: the new `mutation-convert` test pins TSL-E512.
- Step 3, reviewer mutations (each hand-applied and restored):
  - m1: drop `storedBoth &&` in the field one-nil branch (expr.ts:911). KILLED by the whole `packages/translate` suite (24 failing tests, e.g. callee-option-unwrap, flow-conversions). It survives the targeted null-and-undefined-option test alone.
  - m3: drop `&& read.none !== "both"` in `tupleReadNarrows` (types.ts:190). KILLED by translate `null-and-undefined-option` "every row agrees with Node".
  - m2: union-variant path (expr.ts:928) `${fieldSome}.getDM` → the raw `r.f.getDM`. SURVIVED the whole `npx vitest run packages/translate` (3329 passed). Only the reviewer probe `tagField` killed it, where the Lean does not elaborate.
  - m4: typeof-member path (expr.ts:951), the same mutation. SURVIVED the whole translate suite (3329 passed). Only the reviewer probe `typeofAfterNils` killed it, where the Lean does not elaborate.
- Step 4, cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0 (759 valid, warnings only).
- Not run, because of the bounce: the pre-merge gate (whole suites, check-steps) and the full gate. Baseline-only: n/a.
- Findings (changes requested):
  - [ ] F3: the `val?` reads that the F1 fix added to two of the three unwrap paths have no killing test. These are the union-variant path (expr.ts ~928) and the typeof-member path (expr.ts ~951). Both paths are reachable and load-bearing. Without `val?` the emitted Lean does not elaborate. The handoff's "field `val?` dropped → killed" covers only the plain optional-field path (expr.ts ~962). Add Node-vs-Lean rows to `packages/translate/test/null-and-undefined-option.test.ts`, with the functions in the fixture `input.ts`, for at least these two forms (the reviewer's probe, all rows agree with Node on the current code):
    - `interface A { readonly _tag: "A"; readonly a: number }`, `interface B { readonly _tag: "B"; readonly b: number }`, `interface V { readonly f: A | B | null | undefined }`; `tagField(k)` builds `{ f: k === 0 ? undefined : k === 1 ? null : k === 2 ? { _tag: "A", a: 5 } : { _tag: "B", b: 6 } }`, then `if (r.f === undefined) return -2; if (r.f === null) return -1; return r.f._tag === "A" ? r.f.a : r.f.b`, over k ∈ {0,1,2,3}.
    - `interface U { readonly f: string | number | null | undefined }`; `typeofAfterNils(x?: string | number | null)`: `const r: U = { f: x }; if (r.f === undefined || r.f === null) return -1; return typeof r.f === "number" ? r.f + 1 : r.f.length`, over {undefined, null, "", "ab", 0, 3}.
    - Then show that the mutants m2 and m4 above are killed, recorded as `mutation → killing test`.

### 2026-12-19T01:45Z · wf115-impl-T-P6-56 · in-progress → review
- Fixed review finding F3 on ff375a5d8 (base still 096f10f97 = main). No touches amendment: both changed paths were already in touches.
- F3: added Node-vs-Lean rows for the two `val?` reads that had no killing test.
  - The functions are in the fixture `packages/front/test/fixtures/null-and-undefined-option/input.ts`. They follow the reviewer's probe:
    - `tagField(k)` over k ∈ {0,1,2,3}: a field `VariantA | VariantB | null | undefined`, read at a variant after both nils are narrowed away.
    - `typeofAfterNils(x)` over {undefined, null, "", "ab", 0, 3}: a field `string | number | null | undefined`, read at a `typeof` member after both nils are narrowed away.
  - The rows are in `packages/translate/test/null-and-undefined-option.test.ts`. The test gains the argument kind `bothSum`, which builds a `Nilable` of the primitive union `Sum_StringOrNumber` (`.string` / `.number`).
  - Both functions agree with Node on the current code.
- Implementer mutations, hand-applied and then restored (`git diff` on expr.ts is empty afterwards), as `mutation → killing test`:
  - m2: in the union-variant path (`packages/translate/src/expr.ts:928`), `${fieldSome}.getDM` replaced by the raw `${arg(proj(obj.doc, expr.name))}.getDM`. Killed by translate `null-and-undefined-option`, "every row agrees with Node in the real Lean compiler". The Lean reports that `tagField` contains errors.
  - m4: the same replacement in the typeof-member path (`expr.ts:951`). Killed by the same test. The Lean reports that `typeofAfterNils` contains errors.
  - The 10 mutations of the previous entry still stand. Total: 12/12 killed.
- Acceptance:
  - `npx vitest run packages/translate/test/null-and-undefined-option.test.ts packages/front/test/null-and-undefined-option.test.ts`: exit 0, 11 tests.
  - `pnpm check` exits 0: deferred to §9 step 5.
- Pre-review gate, whole suites (`npx vitest run packages/<pkg>`, one at a time):
  - translate exit 0 (207 files, 3329 tests)
  - front exit 0 (183 files, 9016 tests)
  - cli exit 0 (41 files, 927 tests)
  - drt exit 0 (26 files, 499 tests)
  - tsir exit 0 (35 files, 2097 tests)
- Check-steps: none re-run. This fix changes only a test fixture under `packages/front/test/fixtures/null-and-undefined-option/` and a translate test. No check-step reads that fixture: the fixture-reading gates are `check-determinism` and `check-extract-callers`, which read the `types` fixture only. The census, goldens, Lean corpus and proofs are unchanged. The previous entry's step runs (71 to 76, all exit 0) cover the unchanged source.
- Cheap gates:
  - `pnpm typecheck:packages`: exit 0
  - `node scripts/check-front-hygiene.mjs`: exit 0
  - `node scripts/check-plan.mjs`: exit 0 (759 tasks valid; warnings only, including the stale tracker expected on a branch)
  - `node scripts/check-plan.mjs --touches-diff T-P6-56`: exit 0 (59 paths inside touches)
- Hubs: `hub packages/translate/src/expr.ts shared 1/2`. This fix does not change it.
- Tree: `236e7aa228d0cedfd3d6de1cf8e675c938d1625d` (at ff375a5d8, before this entry).
- Baseline-only: n/a (no full check run, §7). Flakes: none. Load during the gates was 7.5 to 16.5.
- Findings:
  - [x] F3

### 2026-12-19T00:46Z (system clock) · wf115-rev-T-P6-56 · review → review (approved (train))
- Re-review of c15506a34 (fix ff375a5d8; base 096f10f97 = main, which has not moved, so the rebase is a no-op). §9 steps 1 to 4 for the new diff, the F3-specific mutations, then the pre-merge gate (§9 step 5, train).
- Step 1:
  - The new diff is the fixture `input.ts` (`VariantA`/`VariantB`/`VariantSlot`/`tagField`, `PrimSlot`/`typeofAfterNils`), the translate test (the `bothSum` kind and the rows) and this task file. It matches F3.
  - Tracker diff vs main: empty. `node scripts/check-plan.mjs --touches-diff T-P6-56` → exit 0 (59 paths inside touches).
  - Not a solo exception: `schema.ts` has no net diff, the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only, the task is not an exit, and its priority is normal.
  - Deviations judged:
    - The `bothSum` kind is needed: the payload of `string | number | null | undefined` is `Sum_StringOrNumber`, which `both` cannot build. Accepted.
    - No check-step re-run by the implementer: accepted. The reviewer re-ran them all below.
- Step 2, acceptance: `npx vitest run tests/vitest-projects.test.ts packages/{translate,front,drt,tsir}/test/null-and-undefined-option.test.ts packages/translate/test/mutation-convert.test.ts` → exit 0 (6 files, 119 tests). The translate rows ran in the real Lean compiler (the verbose run shows "every row agrees with Node" at 1983 ms).
- Step 3, reviewer mutations, each hand-applied and restored (`git diff` on the file is empty afterwards):
  - m2: union-variant path (`expr.ts:928`), `${fieldSome}` replaced by the raw field → KILLED by translate `null-and-undefined-option` "every row agrees with Node" (`tagField` contains errors).
  - m2b: the same site, `val?` replaced by `notNull?` → KILLED by the same test (`tagField`).
  - m4: typeof-member path (`expr.ts:951`), the raw field → KILLED by the same test (`typeofAfterNils`).
  - m4b: the same site, `val?` replaced by `notNull?` → KILLED by the same test (`typeofAfterNils`).
  - Test mutant: the `bothSum` present value built as `Nilable.undef` → KILLED, the rows of `typeofAfterNils` disagree with Node.
  - Total 5/5 killed. With the earlier reviews: F1 mutants m1/m3 killed, F2 pinned.
- Step 4, cheap gates:
  - `pnpm typecheck:packages` → exit 0.
  - `node scripts/check-front-hygiene.mjs` → exit 0.
  - `node scripts/check-plan.mjs` → exit 0 (759 valid; warnings only, including the stale tracker expected on a branch).
  - `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` → exit 0 (341 registered, 341 cited).
  - `node scripts/check-lean-axioms.mjs TsLean` → exit 0 (clean).
- Step 5, R4 (main = base, no rebase commit). The generators were re-run in order, and the working tree is clean after each, so the artifacts are byte-identical to the branch:
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` → exit 0.
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs` → exit 0.
  - `pnpm ts-lean verify --gate --report .tmp/rev-verify-report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass. The report itself went to a scratch path, because `.reports/tsl/verify/report.json` is held by T-P2-28.
  - Digest claims part (`jq -S '{verdict, steps, summary, register, theorems}'`) vs main: identical. Only `report.sha256` moves, which the tsir/0.15 report version explains (justified in the first handoff).
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0.
- Pre-merge gate, whole suites one at a time (`npx vitest run packages/<pkg>`):
  - translate exit 0 (207 files, 3329 tests)
  - front exit 0 (183 files, 9016)
  - cli exit 0 (41 files, 927)
  - drt exit 0 (26 files, 499)
  - tsir exit 0 (35 files, 2097)
  - Load 9.9 to 16.
- Check-steps, each `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` alone, all exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus, 76-lake-proofs.
- Hubs: `hub packages/front/src/lower/expr.ts: clean`, `hub packages/translate/src/expr.ts: clean`. No other claimed, in-progress or review task lists either hub, so there is no co-holder branch for `git merge-tree`.
- The full gate is not run here: the merge train (§9.1) runs it and ticks "`pnpm check` exits 0". Baseline-only: n/a until the train's run. Flakes: none.
- DRT: `packages/drt/**` and `lean/TsLean/**` changed, so the §9 DRT exception applies, but mutation runs are deferred (D-21). The DRT harness mutation (`scripts/drt-mutation.mjs`) is not a Stryker run. It was not run in this review, and the train or the owner may require it.
- Findings: none open (F1, F2 and F3 are fixed and verified).
- Verdict: approved (train).
train: ready

### 2026-12-19T02:40Z · wf115-train-1 · review → done
- Merge train wf115-train-1 (§9.1), carrying T-P2-28 then T-P6-56 on `main` `096f10f97`. This branch is rebased on T-P2-28's.
- Rebase stop at `7efebb2d9` ("regenerate the corpus report digest"): the only conflicted path was `packages/cli/test/golden/corpus.report.digest.json`, a §8 regenerated artifact. The train took this task's side and re-ran the generators on the stack top (R4/R5): TSIR goldens → no change, Lean corpus → no change, `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass. Committed as `T-P6-56: train wf115-train-1 regenerates packages/cli/test/golden/corpus.report.digest.json after rebase`. Claims part (`jq -S '{verdict,steps,summary,register,theorems}'`) equals T-P2-28's (its 21 `FieldPathProject.*` theorems added, all PROVEN; summary 958 theorems/proven); this task's claims change is still none; `report.sha256` moves with tsir/0.15.
- full gate: train wf115-train-1, `pnpm check` exit 0 on the stack top ("run-check: all steps passed"; Test Files 1 failed | 598 passed, Tests 3 failed | 17501 passed: the 3 failures are the KNOWN-FAILURE baseline `tests/differential/evaluate-decision.differential.test.ts`, baseline-only). Load at start 12.21. The gated tree differs from this branch's head only by T-P2-28's task-file done entry.
- DRT harness mutation (`scripts/drt-mutation.mjs`) was not run by the train (the reviewer left it to the train or the owner; D-21 defers mutation runs).
