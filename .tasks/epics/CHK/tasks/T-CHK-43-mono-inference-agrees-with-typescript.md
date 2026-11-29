---
id: T-CHK-43
title: "Monomorphization inference differs from TypeScript's in three places (a union argument binds nothing, `T | undefined` binds the whole union, an inferred literal stays a literal)"
phase: CHK
lane: front
status: review
owner: wf2-impl-T-CHK-43
claimed_at: "2026-11-29T11:39:35Z"
size: M
priority: normal
depends_on: [T-CHK-14, T-CHK-25]
human_gate: null
touches:
  - "packages/front/src/mono.ts"
  - "packages/front/test/mono-inference.test.ts"
  - "packages/front/test/fixtures/mono-inference/**"
  - "packages/front/test/mono-defaults.test.ts"
  - "packages/front/test/lower-panic.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.46]
fulfils: []
relates: [T-CHK-14, T-CHK-05, T-P0-19]
---

# T-CHK-43 — The planner's inference agrees with TypeScript's

> **Filed 2026-10-10 under PROTOCOL §6.5** from the T-CHK-14 implementer's probes (`[impl-chk14]`). All three are pre-existing on `main` and none is a silent wrong translation today: each either over-refuses or keys a different (still well-typed) instance. T-CHK-14 guards the defaults path against them (a default is never used for a parameter that occurs in the type of a parameter receiving an argument, and the call's type must be the one the checker gave it), so they cannot make a default a wrong accept; they remain gaps in their own right.

## Goal
`unifyAgainst` (`mono.ts`) binds what TypeScript infers: (1) an argument whose type is a union is unified against the formal member by member; (2) a formal `T | undefined` with an argument `number | undefined` binds `T = number`; (3) a literal candidate is widened the way the checker widens it (T has no primitive constraint), so `d("x")` and `d("y")` are one instance `d__str`; (4) an `undefined`/`null` argument at `T | undefined` does not bind `T` to `undefined` against another argument or a constraint.

## Why
- **(1) The actual-union branch binds nothing.** It recurses with the `seen` set that already holds the formal's type id, so each member returns `true` at the top (`if (seen.has(formalId)) return true`) without binding. `function au<T>(r: { readonly v: T }): T[]` called with `{v: number} | {v: number; w: string}` resolves no tuple (over-refusal). T-CHK-14 fixtures `au`/`au2` pin that a default does not fill it.
- **(2)** `un(x: T | undefined)` with `number | undefined` gives the instance `un__opt(num,undef)` (T bound to the whole union), TypeScript gives `T = number`.
- **(4) An `undefined`/`null` argument at `T | undefined` binds `T` to `undefined`/`null`, ignoring the constraint and the other arguments (found by the T-CHK-14 reviewer, a differential run of about 3,800 accepted generic calls against the checker's resolved signature; pre-existing, the same instances on `main`).** `g<T extends string>(p: T | undefined)` with `g(undefined)` is the instance `g__undef`; TypeScript infers `undefined`, finds it violates the constraint and falls back to `T = string`. `h<T>(r: { readonly v: T }, q: T | undefined)` with a union-of-records `r` (binds nothing, item (1)) and `q = undefined` binds `T = undefined` where TypeScript infers `number` from `r`. T-CHK-14 cannot turn either into a wrong default (a parameter some argument binds never takes its default), but both pick a wrong instance. The fix: an argument whose type is exactly `undefined`/`null` binds nothing at a `T | undefined` formal when any other argument or the constraint decides, and a candidate that violates the parameter's constraint is replaced by the constraint.
- **(3)** `d("x")` is the instance `d__lit("x")`, `m(1)` is `m__lit(1)_lit(1)`; TypeScript infers `string` and `number`. Distinct literals multiply instances toward the cap (16). A string-literal key is also an instance name with quotes (`d__lit("x")`), which the translator's name-capture validator (`name-capture.test.ts`, "over every translator fixture") reports as `free identifier ... is not source, invented, closed or vocabulary`: the T-CHK-14 translator fixtures therefore avoid string-literal arguments. Widening (3) removes the case; if it stays, the validator must accept the instance spelling.

## Findings addressed
- C09.46: closed.

## Deliverables
A fixture family `mono-inference/` with one declaration per item, each asserting the instance key TypeScript's inference gives; the three fixes in `unifyAgainst` and `mergeCandidates`; the T-CHK-14 rows that pin today's behaviour (`un__opt(num,undef)`, `m__lit(1)_lit(1)`, the `au` refusal) are updated in the same change.

## Acceptance criteria
- [x] `pnpm vitest run packages/front/test/mono-inference.test.ts packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` passes
- [x] goldens, corpus and the digest regenerate in D-11 order and every delta is explained
- [x] `pnpm check` exits 0
- [x] `node scripts/check-plan.mjs` exits 0

## Out of scope
Contextual-return inference (T-CHK-14 refuses a default the call's context overrides; it does not replicate TypeScript's return-type inference).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T12:45Z · wf2-impl-T-CHK-43 · in-progress → review
- Did: `packages/front/src/mono.ts`: on the inference path the planner unifies each declared formal against that parameter's type in the signature the checker RESOLVED for the call (`instantiatedParameterTypes`: `resolvedSignature` → `declaredSignature` must have the generic's type-parameter count, the parameter count must match, a rest parameter is its symbol's type). That parameter type is TypeScript's own inference substituted, so (1) `au(r)` with a union of records binds `T = number`, (3) literals are widened exactly when TypeScript widens them, (4) `g(undefined)` binds the constraint `string` and `h(r, undefined)` binds `number`. A call with no such instantiation is refused (`the checker resolved no instantiation…`), never inferred from the argument types. `unifyAgainst`: a union formal first runs TypeScript's matching step (`reduceByMatchingMembers`: the actual's members equal to a non-parameter member of the formal, `undefined`/`null`/`void` by kind and others by type id, are removed; nothing left binds nothing; one member left, or the actual without its `null`/`undefined` (`nonNullable`), is unified; any other remainder is refused), so (2) `un(x)` with `number | undefined` binds `T = number`. The actual-union branch now unifies each member with the formal unmarked (item 1 in the unifier itself), and the union-formal attempts carry `depth + 1` and a copy of `seen` (they used to restart at depth 0 with a fresh set). `mergeCandidates` merges literals only into a primitive candidate that is present, never into the first of several literals. New fixture `fixtures/mono-inference/` + `mono-inference.test.ts` (8 tests, one per item, plus the T-CHK-14 occurrence rule on a callback and through a type query). `mono-defaults.test.ts` rows updated (`un__num`, `m__num_num`/`m__bool_bool`, `au__num`, `au2__num`, `tq__num`; the refused list loses `au`, `au2`, `tq`, while their wrappers stay refused for their own untagged-union parameter, TSL-E103). `lower-panic.test.ts`: `mono-inference` joins the sweep; six new `certain` wraps argued in `MONO_EQUIVALENT`; `unionParts` moves from argued to a named kill (`mono-inference` read 1); four T-CHK-14 kills (`typeSymbol`, `typeArguments`, `properties`, the property `typeOfSymbol`) move to `MONO_EQUIVALENT`; the `symbolAt(nameNode)#2` kill is retargeted from `au2` to `cb` (`mono-inference`, read -2).
- Acceptance:
  - `pnpm vitest run packages/front/test/mono-inference.test.ts packages/front/test/mono-defaults.test.ts packages/front/test/mono.test.ts` → exit 0, 3 files, 40 passed
  - goldens, corpus, digest in D-11 order: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 48 goldens byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 129 corpus files byte-identical (after the rebase onto `ddac64c3`, again in the full run: check-steps 72/74/77 ok); the digest's inputs are unchanged, so it was not regenerated, and `packages/cli/test/verify.test.ts` passed in the full run. No delta to explain.
  - `pnpm check` (worktree, HEAD `a624e4d0` = this entry's parent, tree `fd744bce`, base `main` `ddac64c3`) → exit 1, 4 failed | 10412 passed (10416): the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/translate/test/oracle.test.ts` "no request that Node diverged on was answered by the oracle within the old 20 s window (T-TRK-03)", which also fails on `main` (being diagnosed elsewhere) and passed alone afterwards (load 20.05 21.05 20.36). Every check step other than vitest: ok. Baseline-only, as the workflow defines it for this run.
  - `node scripts/check-plan.mjs` → exit 0, 520 tasks valid (2 warnings: the stale trackers, expected on a branch)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `pnpm vitest run packages/front packages/translate/test/mono-defaults.test.ts packages/translate/test/name-capture.test.ts packages/translate/test/rest-params.test.ts packages/translate/test/gen-type-arguments.test.ts` → exit 0, 87 files, 5659 passed; `tsc -p packages/front/test/fixtures/mono-inference/tsconfig.json --noEmit` → exit 0.
- Tree: `fd744bce50f9f23227a23c5ae52d8cca0315f6cd` (HEAD `a624e4d0`), base `ddac64c3`.
- Baseline-only: yes (the 3 KNOWN-FAILURE tests + the oracle test that also fails on `main`, see above)
- Probes: what TypeScript infers at every call of `mono-inference` and `mono-defaults` was read from the checker's resolved signature (throwaway probe, not committed) and is what the tests assert. Implementation mutations (front mono tests): M2 no matching step: killed (6 tests); M3 argument types instead of the resolved signature: killed (6); M4 `nonNullable` remainder refused: killed (2); M5 a multi-member remainder unified whole: killed (2). Survivors: M1 (the actual-union branch keeps the shared `seen`): no fixture reaches that branch, because an instantiated parameter type is never a union where the declared formal is a non-union, non-parameter type, so the fix is defensive; M6 (`NO_INSTANTIATION` → `NO_TUPLE`): message only; M7 (`mergeCandidates` back to keeping the first literal): every candidate comes from one instantiation, so distinct literal candidates do not arise. Panic-sweep census (`certain` removed, `PANIC_SITE=src/mono.ts:<line> PANIC_SITE_ALL=1 PANIC_SAMPLES=100000 PANIC_STATIC=0 PANIC_FIXTURES=mono,mono-defaults,mono-faults,mono-inference`, load about 13 to 21): `typeSymbol`, `typeArguments`, `properties`, property `typeOfSymbol`, and the six new wraps (`resolvedSignature`, `declaredSignature`, declared `typeParameters`, resolved `parameters`, parameter `typeOfSymbol`, `nonNullable`): no violation (4 to 250 s each); `unionParts`: killed (`un__num` → `un__opt(num,undef)`), hence the named kill. Named kills checked against the `certain`-removed mutant: `unionParts` (new), `symbolAt(nameNode)#2` (retargeted), `symbolAt(node)` (still killed by `sp`): all fail with the mutant and pass without it.
- Regenerated artifacts: unchanged (TSIR goldens, Lean corpus byte-identical; digest not regenerated, inputs unchanged).
- Flakes: `oracle.test.ts` "old 20 s window": failed in the full run (known on `main`), passed alone at load 20.05.
- Evidence: this entry; branch `tsl/T-CHK-43-mono-inference`.
- Deviations:
  1. Mechanism: the Goal's four items are delivered by unifying against the resolved signature's instantiated parameter types, not by rebuilding TypeScript's widening and constraint rules inside `unifyAgainst`/`mergeCandidates`. Lowering re-maps `MonoBinding.checkerType`, so a widened binding needs a checker type for the primitive, which only the checker has (`lower/module.ts` is outside `touches`); the widening rule also depends on whether T is the top-level return type and on `const` type parameters. D-09 is kept: the checker is read through the adapter. The unifier fixes (1) and (2) are in `unifyAgainst` as specified.
  2. The Goal's claim about `d("x")` is wrong: TypeScript infers `T = "x"` for `d<T = number>(x: T): T`, because T is the return type at top level and is not widened (checker probe: the parameter is `"x"`, the call is `"x"`). `d` therefore stays `d__lit("x")`. Literal instances also remain wherever TypeScript keeps the literal (`lk__lit("x")` primitive constraint, `idt__lit("x")`, `fv__lit(1)`, `p__lit("a")`). `m(1)` and `m(true)` are widened (`m__num_num`, `m__bool_bool`), and `lw("x")`/`lw("y")` are one instance `lw__str`.
  3. The name-capture validator still does not accept a quoted instance spelling (`d__lit("x")`). No translator fixture produces one (unchanged from `main`), and `packages/translate/test/name-capture.test.ts` is outside `touches`, so it was not changed. It stays an open note for the planner: accept the spelling if a translator fixture ever needs a string-literal instance.
  4. Scope amendments (PROTOCOL §6.3), checked against active tasks (none touch either file): `packages/front/test/mono-defaults.test.ts` (Deliverables require its rows to change) and `packages/front/test/lower-panic.test.ts` (its source scan fails for any new adapter read in `mono.ts` that it does not list). The second overlaps the `todo` tasks T-CHK-40 and T-FLOW-29 (V8), resolved by the plan commit `ddac64c3` on `main` (T-CHK-40 `depends_on` gains T-CHK-43; T-FLOW-29 already depends on T-CHK-40).
  5. Item (4)'s "a candidate that violates the constraint is replaced by the constraint" is not separate code: the resolved signature already carries TypeScript's constraint fallback (`g(undefined)` is `g__str`).
  6. Behaviour change to note: `mono-faults` `twoArr`/`twoRec` (two arguments with conflicting record candidates) are now instances keyed by TypeScript's supertype (`RecordA`) instead of refusals. The subtype argument at that call is the same record-widening boundary a non-generic call has. Goldens and corpus are unchanged.
- Open: deviation 3 (name-capture spelling), no task filed. The `mono-faults` header still describes A as counter-fixtures for kills that are now argued (the file is outside `touches`).
- Next: the reviewer runs the mutations above and the census for any `mono.ts` wrap they doubt (command in the Probes line); T-CHK-40 builds on the new `NAMED_KILLS`/`MONO_EQUIVALENT` entries.
