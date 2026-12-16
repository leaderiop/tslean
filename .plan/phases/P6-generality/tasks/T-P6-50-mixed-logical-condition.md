---
id: T-P6-50
title: "A mixed `&&`/`||` read only for its truthiness (an `if` test, `!`, another condition) translates: std-semver `checkIdentifier`"
phase: P6
lane: translate
status: done
owner: wf86-impl-T-P6-50
claimed_at: 2026-12-16T00:06:19Z
size: M
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/mixed-logical-condition.test.ts"
  - "packages/translate/test/fixtures/mixed-logical-condition*/**"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001]
evidence: []
ccr: CCR-EL-318
---

# T-P6-50 — A mixed `&&`/`||` read only for its truthiness translates: std-semver `checkIdentifier`

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Filed by:** T-P6-03a (wf79-impl-T-P6-03a, 2026-12-15), from its first measurement of @std/semver.

## Goal

`if (v1.length && !v2.length) return -1;` (`fixtures/generality/std-semver@f834d02/semver/_shared.ts#checkIdentifier`) translates: an `&&`/`||` whose operands have different kinds (here a `number` and a `boolean`) is emitted when its value is read only for its truthiness (an `if`/`while`/`for` test, the operand of `!`, an operand of another such condition), where today the translator refuses the whole function `TSL-E500` "`&&` over a `num` and a `bool` value with a `ref` result has no single Lean carrier" (`packages/translate/src/expr.ts`, the two `TSL-E500` sites of the `and`/`or` lowering).

## Why

`checkIdentifier` is in the D-13 §6 core of @std/semver and carries property 4 ("a pre-release sorts below its release", `compare_test.ts` "compare() handles prerelease"). T-P6-03a proved properties 1 and 2 on `compareNumber` and `compareIdentifier` only, because `checkIdentifier` does not translate. In a test position the value of `a && b` is never observed, only ToBoolean of it (ECMA-262 §13.13.1, §14.6.2), which is `truthy(a) && truthy(b)` with `b` evaluated only when `a` is truthy: no carrier for the union value is needed.

## Read first

- `packages/translate/src/expr.ts` (the `and`/`or` lowering, the `TSL-E500` sites quoted above)
- `spec/components/008-tsl-diagnostics.md` (`TSL-E500` trigger list)

## Instructions

1. Lower a mixed-kind `&&`/`||` that is read only for its truthiness to the Boolean form (each operand's own ToBoolean, short-circuit kept); keep the refusal wherever the value itself is read (a binding, a return, an argument).
2. Re-run `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver/report.json --gate` and record that `checkIdentifier` translates.

## Acceptance criteria

- [x] Node-vs-Lean rows for `if (n && !b)`, `if (n || b)`, `!(s && n)` (each operand kind, each short-circuit path) in `packages/translate/test/mixed-logical-condition.test.ts`; a read of the value (`const x = n && b`) stays `TSL-E500`
- [x] the std-semver verify above reports `v:semver/_shared.ts#checkIdentifier` translated
- [x] the generality census is regenerated with `node scripts/tsl-census.mjs --corpus generality` and `node scripts/tsl-census.mjs --corpus generality --check` exits 0 (check-step 88, §8 R2)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): train wf86-train-1

## Pitfalls

- ToBoolean of a number: `0`, `-0` and `NaN` are falsy; of a string: only `""`.

## Out of scope

- `compare` itself (`TSL-E303`, `version1 === version2` on two records: R-Identity, kept by H-11).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-16T00:35Z · wf86-impl-T-P6-50 · claimed → in-progress → review
- Claim: `plan(claim)` 4195c73b1 (CCR-EL-318 reserved; `hub packages/translate/src/expr.ts shared 2/2`, co-holder T-P2-143, status blocked). Touches amended on `main` before the edits (§6.3): 81664ca6e +`packages/translate/src/stmt.ts` (the `if` / ladder / loop test sites call `emitExpr` + `testDoc`; a condition-only read has to be signalled from there) and the task-prefixed fixture dir; 893fdb72c +`spec/README.md` (the CCR's Change History entry, append-only) and +`.reports/tsl/census/generality/**` (regenerated, R1, with its R2 acceptance line). 2 `src` files, 1 package: no estimate miss.
- Did:
  - `packages/translate/src/expr.ts`: new exported `emitTest(expr, ctx, override)`, a condition read only for its truthiness as a Lean `Bool` emission. It is `testDoc` of the value form, except a `&&` / `||` whose value form refuses `TSL-E500` (no single Lean carrier, `n && !b`): then ToBoolean of each operand, each a condition itself taken at its OWN type (`{ to: operand.type }`, never converted to the expression's union), joined by `boolLogic` (short circuit kept, a fallible right operand runs only on the path that reaches it). `??` never takes this form (ToBoolean(`a ?? b`) is not ToBoolean(a) || ToBoolean(b)). A value form that emits is kept byte for byte, so no previously emitted function changes (check-steps 74/75 green, the Lean corpus unchanged). `!` and `? :` read their operand / test through it.
  - `packages/translate/src/stmt.ts`: the `if`, `else if` ladder and loop (`while`, `for`, `do … while`, one `cond()`) test sites call `emitTest`.
  - A read of the value itself (binding, return, argument) never reaches `emitTest` and stays `TSL-E500` with its detail unchanged.
  - Spec: `TSL-E500` trigger list in `spec/components/008-tsl-diagnostics.md` names the value-read refusal and the condition form (revision 1.80, CCR-EL-318); `spec/README.md` revision 1.318 Change History entry.
  - Test: `packages/translate/test/mixed-logical-condition.test.ts` (classified in `SPAWNING_TESTS`, membership-only hunk) over the fixture `packages/translate/test/fixtures/mixed-logical-condition/input.ts`: 115 Node-vs-Lean `#guard` rows through the real Lean compiler over every test site (`if (n && !b)`, `if (n || b)`, `!(s && n)`, `!(n || s)`, `n && s ? :`, `while (n && s && k < 3)`, `do … while (s && n && k < 4)`, the 8-rung flat ladder, the nested `(n && b) || s`, `b && (n && s)`, std-semver's `checkIdentifier` verbatim), numbers `3, 0, -0, NaN`, strings `"", "a"`, both booleans; the short circuit through a `boom(x)` that throws past 100 (`shortAnd`, `shortOr`: rows where Node throws and Lean must not be `.ok`, rows where the throwing operand is skipped); a control guard that contradicts Node is rejected; `valueRead` (`const x = n && b`) stays `TSL-E500` "`&&` over a `num` and a `bool` value with a `ref` result has no single Lean carrier"; hand-built TSIR: `o ?? n` in an `if` with an undecided result truthiness stays `TSL-E500`, and a non-logical undecided condition keeps its refusal.
- Acceptance:
  - [x] rows: `npx vitest run packages/translate/test/mixed-logical-condition.test.ts` → exit 0, 6 passed (the Lean probe ran, not skipped). On `main` (probed with `src` stashed) the 9 functions of `NEWLY_EMITTED` other than `boolAndMixed` (added afterwards for M4a) were refused `TSL-E500`; `orNumBool`, `notNumOrStr`, `shortOr` already emitted by the value form and are kept as rows (their output is unchanged).
  - [x] `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver/report.json --gate` → exit 0, verdict pass; `v:semver/_shared.ts#checkIdentifier` translation `translated`, build `built`; std-semver TSL-C3 29/89 = 32.58 % (was 28/89), 0 refused by the translator.
  - [x] `node scripts/tsl-census.mjs --corpus generality` regenerated (diff: std-semver 25 → 26 values end to end, the one `TSL-E500` construct gap row removed, TSL-C3 12.57 % → 12.76 %, 66 → 67/525); check-step 88 → ok.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception applies: no `scripts/**`, `package.json`, lockfile, lakefile, toolchain or `schema.ts`; the `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only).
- Cheap gates (on the branch):
  - `pnpm -s typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0
  - `node scripts/check-plan.mjs` → exit 0 (728 tasks valid, warnings only)
  - `node scripts/check-plan.mjs --touches-diff T-P6-50` → "10 changed path(s), all inside its touches on main"
  - `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (308 registered, 308 cited)
- Pre-review gate:
  - `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 185 files, 3229 tests passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 74-corpus-lean` → ok; `--step 75-lake-corpus` → ok; `--step 71-census-freshness` → ok; `--step 88-census-generality-fresh` → ok (one command each). No TSIR change (72/73 not affected).
- Implementer mutations (`mutation → killing test`, each run against `mixed-logical-condition.test.ts`):
  - M1 `emitTest` without the fallback (value form only) → "every function but the value read is emitted", "the condition form …", "every row agrees with Node"
  - M2 `??` guard dropped → "`o ?? n` in an `if` … stays TSL-E500"
  - M4a left operand converted to the parent's type (no `{ to: l.type }`) → "the condition form …" (`boolAndMixed`) and the Lean rows (ill-typed `Sum_….boolean b && …`)
  - M4b same for the right operand → "the condition form …", the Lean rows
  - M5 `&&` / `||` swapped in the condition form → the Lean rows, "the condition form …"
  - M6 operands not tested recursively (value doc of each operand) → all three fixture tests
  - M7 `!` site reverted to `emitExpr` + `testDoc` → "every function … emitted" (`notStrAndNum`)
  - M8 `? :` site reverted → same (`condNumAndStr`)
  - M9 `if` site reverted → same (`andNumNotBool`, `checkIdentifier`, …)
  - M10 ladder site reverted → same (`ladder`)
  - M11 loop test site reverted → same (`whileNumAndStr`, `doWhileStrAndNum`)
  - M12 non-logical guard dropped → "a condition that is not a logical expression keeps its refusal" (crash on `expr.l`)
  - M3 survivor, justified equivalent: dropping the `TSL-E500` code check (fall back on any refusal). Every refusal the value form raises with another code comes from an operand's own emission, which the fallback repeats in the same order (the operands are re-emitted, `l` then `r`); the only emission that differs is the operand's conversion, whose refusal is `TSL-E512` only (`conversion`, `convert.ts`), and the logic case already maps an operand's `TSL-E512` to `TSL-E500`; the condition node itself sits at no flow site (an operand is re-read at its own type, identity). So the fallback raises the same refusal on every reachable input.
- Hub: `hub packages/translate/src/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD`: `expr.ts` auto-merges; the only conflicts are the append-only `spec/README.md` / `008` Change History cells and the regenerated census, resolved by the second lander / regeneration).
- Load at hand-off: 21.78 20.99 23.90.
- baseline-only: n/a (implementer runs no full check, §7).
- Open: none. / Next: T-P6-03a's property 4 can now be proved on `checkIdentifier`.

### 2026-12-16T00:44Z · wf86-rev-T-P6-50 · review → in-progress (changes requested)
- Reviewed head c2e674fa4 (already on main 9cbaae9de). §9 step 1: diff inside `touches` on main (`--touches-diff T-P6-50` → 11 paths, all inside); tracker diff empty; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only; hub `expr.ts` edit is local (new `emitTest`, call sites switched), no structural change.
- Acceptance re-run (clean branch checkout):
  - `npx vitest run packages/translate/test/mixed-logical-condition.test.ts` → exit 0, 6 passed (Lean probe ran)
  - `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver-rev/report.json --gate` → exit 0, verdict pass; `v:semver/_shared.ts#checkIdentifier` translated, built; TSL-C3 29/89
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (67/525, 12.76 %)
- Cheap gates: `pnpm -s typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (warnings only); spec `check-registries && check-links && check-ccr` 0 (308/308).
- Reviewer mutations (each against `mixed-logical-condition.test.ts`): R1 operands swapped in `boolLogic(expr.op, r, l)` → killed (form + rows); R3 guard `op === "nullish"` → `op === "and"` → killed (4 tests); R7 value form skipped for every `&&`/`||` → killed (rows); R8 `||` emitted as `&&` → killed (rows); R9 left operand negated → killed (form, rows, control); R10 right operand at the parent's override → killed (form, rows); test mutation: throw-row guard inverted → killed (rows). 0 survivors.
- Findings:
  - [ ] **F1 (bounce): the condition form emits ill-typed Lean when its left operand tests a union value and its right operand is fallible.** `boolLogic` then goes through `conditionalBinding`, whose `if <l.doc> then` is a term-mode `if`; when `l.doc` is the bare `match` of a union's truthiness (`testDoc` of a `Sum_…` value), Lean elaborates the `match` against `Prop`, pushes `= true` into each arm and fails `failed to synthesize instance of type class Decidable (match x with | Sum_StringOrNumber.string v => (!v.units.isEmpty) = true | …)` (the same Bool-vs-Prop trap `optionTest`'s comment documents). Reproduced by appending to the fixture `export function probeU(x: string | number, n: number): number { if (x && boom(n)) return 1; return 0 }`: on main it is refused located `TSL-E500` ("`&&` over a `ref` and a `bool` value with a `ref` result has no single Lean carrier"); on the branch it is `emitted`, and the module fails to elaborate (`every row agrees with Node` fails at `Probe.lean:341:17`). Same failure for `if ((o || n) && !(s || n))` with `o?: string` (the right operand has a `let` binding, `or_l_…`). So a function that was a located refusal becomes a module-wide elaboration error: in a real project the module stops building. Fix: make the left operand's test a `Bool` term in the condition form (e.g. ascribe it, `((…) : Bool)`, at least where `boolLogic` takes the fallible path; a quick probe with the ascription on the left operand made both shapes compile and every row pass, only the text assertions of the form test change), or emit the union's truthiness through a Bool-returning helper; and add both shapes (`x && boom(n)` over a `string | number` parameter, and a nested `(o || n) && !(s || n)`) as Node-vs-Lean rows, plus the `||` counterpart (`x || boom(n)`).
  - [ ] **F2: add a mutation-style check** that the fallback's operand test is a `Bool` in term-mode `if` position (the rows above suffice if they include a fallible right operand after a union-typed left operand).
- Pre-merge gate / full gate: not run (changes requested, §9 step 5 only on approve).
- Load: 14.91 18.02 21.28.

### 2026-12-16T01:58Z · wf86-impl-T-P6-50 · in-progress → review (F1, F2 answered)
- F1 fixed (`packages/translate/src/expr.ts`, `emitTest`): when the right operand of the condition form is fallible (`r.bindings` non-empty, the `boolLogic` path through `conditionalBinding`'s term-mode `if`), the left test is ascribed `((…) : Bool)`; a pure right operand keeps `(l && r)` unchanged (`&&`/`||` already take `Bool` arguments). The trap was wider than unions: a number's truthiness is a bare `match` too (`if (n && boom(m))` failed the same way, `Decidable (match n with …)`). Ascribing in `emitTest` covers the nested fallbacks as well (`(o || n) && !(s || n)`, whose left is the `match` of a bound `Sum_StringOrNumber` value).
- F2 rows (fixture `packages/translate/test/fixtures/mixed-logical-condition/input.ts`, test `packages/translate/test/mixed-logical-condition.test.ts`): `unionAndFallible` (`x && boom(n)`) and `unionOrFallible` (`x || boom(n)`) over `x: string | number` in `"", "a", 3, 0, NaN` × `n` in `2, 0, 1000` (throwing and skipped `boom` rows both sides); `numAndFallible` (`n && boom(m)`); `nestedOptional` (`(o || n) && !(s || n)`, `o?: string` in `undefined, "", "a"`). 166 rows total (was 115: +15, +15, +9, +12). All four were refused `TSL-E500` on main (probed by restoring main's `expr.ts`/`stmt.ts`: the emitted-list test then names them among the refused) and are in `NEWLY_EMITTED`. Text assertions: `shortAnd` now `if ((!s.units.isEmpty) : Bool) then`; new ones on `unionAndFallible` and `numAndFallible` (`if ((match … ) : Bool) then do`).
- Before the fix, with the new rows: "every row agrees with Node" failed with the reviewer's `failed to synthesize … Decidable (match x with | Sum_StringOrNumber.string v => …)` (and `match n with`, `match or_22 with`); after it, 6/6 pass.
- Acceptance:
  - [x] rows: `npx vitest run packages/translate/test/mixed-logical-condition.test.ts` → exit 0, 6 passed (Lean probe ran)
  - [x] std-semver verify: `checkIdentifier` has no fallible operand, its emission is unchanged; check-step 88 (census) fresh, below
  - [x] census: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → ok (no regeneration needed)
  - [ ] `pnpm check` exits 0: deferred to §9 step 5
- Cheap gates: `pnpm -s typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0 (728 tasks valid, 29 warnings, tracker stale on the branch by design); `node scripts/check-plan.mjs --touches-diff T-P6-50` → 11 paths, all inside its touches on main.
- Pre-review gate: `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 185 files, 3229 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 74-corpus-lean ok, 75-lake-corpus ok, 71-census-freshness ok, 88-census-generality-fresh ok.
- Implementer mutations (against `mixed-logical-condition.test.ts`):
  - M13 ascription removed (`left = l`) → "every row agrees with Node" (Decidable failures) and "the condition form …"
  - M14 condition inverted (ascribe only on the pure path) → both tests
  - M15 ascribe always (also the pure path) → "the condition form …" (`andNumNotBool` / `boolAndMixed` text); the Lean rows stay green, so it is a text-only difference (ascription of a `Bool` term is the identity), kept minimal on purpose
- Load at hand-off: 21.10 22.06 21.55.
- baseline-only: n/a (implementer runs no full check, §7).

### 2026-12-16T02:20Z · wf86-rev-T-P6-50 · review (approved (train))
- Re-review of head a9175d7b1 (fix ffa3829cf), based on main 9cbaae9de (no rebase needed: `git merge-base HEAD main` = main). §9 step 1: `--touches-diff T-P6-50` → 11 paths, all inside its touches on main; tracker diff empty; `vitest.config.ts` hunk is `SPAWNING_TESTS` membership only; the `expr.ts` hub edit is local (one new `const left` in `emitTest`). Deviations judged: the ascription only on the fallible path is right (`boolLogic`'s pure path is `(l && r)`, whose arguments are already `Bool`; M15/R13 show it is text-only); the number-typed left operand is covered (`numAndFallible` rows); skipping the std-semver re-verify was harmless, re-run below.
- F1 [x] fixed: reproduced with the review's shapes, now rows (`unionAndFallible`, `unionOrFallible`, `nestedOptional`). F2 [x] answered by those rows and `numAndFallible`.
- Acceptance re-run:
  - `npx vitest run packages/translate/test/mixed-logical-condition.test.ts` → exit 0, 6 passed (Lean probe ran)
  - `pnpm -s ts-lean verify --project fixtures/generality/std-semver@f834d02/tsconfig.ts-lean.json --report .tmp/semver-rev2/report.json --gate` → exit 0, verdict pass; `v:semver/_shared.ts#checkIdentifier` translated; TSL-C3 29/89 (32.58 %), 0 refused by the translator
  - R4: `node scripts/tsl-census.mjs --corpus generality` → byte-identical (no diff); `--check` → exit 0
  - [ ] `pnpm check` exits 0: the merge train's full gate (§9.1)
- Reviewer probes (throwaway fixture functions through the real Lean compiler, Node-vs-Lean, not committed): `b && boomN(m)` (right operand a fallible number whose test is a `match` under `pure`), `s || boomN(m)`, `boomN(m) && boom(n)` (fallible left AND right), `boom(n) || x` (union right), `!(x && boom(n))`, `x || boom(n) ? 1 : 0`, `while (x && boom(n) && k < 3)`, an 8-rung ladder with `x && boom(n)` and `b || boomN(n)` rungs: all emitted, every row agrees with Node.
  - Observation, pre-existing on main (not this diff): `if (x && (s || boomN(n)))` with `x: string | number` is emitted by the VALUE form (both operands are the same union) on main and on the branch alike (same text, fresh-name numbers aside), and the statement `if (match and_N with …)` over the `←`-bound union fails `Decidable (match and_N …)`. `emitTest` returns the value form unchanged there, by design. Reported to the orchestrator for filing.
- Reviewer mutations (against `mixed-logical-condition.test.ts`): R12 ascribed left drops `l.bindings` → killed (rows); R13 `(… = true)` instead of `(… : Bool)` → killed (form text; semantically equivalent in an `if`); R14 gate on `l.bindings` instead of `r.bindings` → killed (form, rows); R15 ascription moved to the right operand → killed (form, rows). 0 survivors.
- Cheap gates: `pnpm -s typecheck:packages` 0; `check-front-hygiene` 0; `check-plan` 0 (728 valid, 29 warnings); spec `check-registries`, `check-links`, `check-ccr` 0 (308/308).
- Pre-merge gate (on main 9cbaae9de): `npx vitest run packages/translate tests/vitest-projects.test.ts` → exit 0, 185 files, 3229 passed; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 71-census-freshness ok, 74-corpus-lean ok, 75-lake-corpus ok, 88-census-generality-fresh ok.
- Hub: `hub packages/translate/src/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P2-143-record-map-reads HEAD`: `expr.ts` auto-merges; conflicts only in the regenerated census and the append-only spec cells).
- baseline-only: n/a (full gate is the train's).
- Load: 18.96 21.09 21.37.
- train: ready

### 2026-12-16T02:35Z · wf86-train-1 · review → done
- full gate: train wf86-train-1, exit 0 on the stack top 636a583bb (T-P6-50 617864a21 + T-P0-46 rebased; base main 9cbaae9de), load 15-20: `run-check: all steps passed`; vitest 16747 passed, 3 failed = the 3 KNOWN-FAILURE `tests/differential/evaluate-decision.differential.test.ts` baseline tests (baseline-only).
- Stack order: T-P6-50 (first, no rebase needed), T-P0-46. R4 on the top: TSIR goldens and Lean corpus byte-identical, verify digest unchanged; the generality census is regenerated on T-P0-46's branch (TSL-C3 68/525 = 12.95 %, std-semver 29/89 from this task).
- Acceptance "`pnpm check` exits 0" ticked from that run. Status done; merged `--ff-only` into main by the train.
