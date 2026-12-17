---
id: T-P6-70
title: "Admit a wider record value at a record class argument whose narrowing the callee cannot let out (post-lowering, by the callee's effects)"
phase: P6
lane: front
status: done
owner: wf102-impl-T-P6-70
claimed_at: 2026-12-17T07:12:58Z
size: M
priority: normal
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/integrate.ts"
  - "packages/front/test/record-class-argument-unobservable*.test.ts"
  - "packages/front/test/class-heritage.test.ts"
  - "packages/front/test/record-class-wider-value.test.ts"
  - "packages/translate/test/class-heritage.test.ts"
  - "packages/cli/test/drt-class-heritage.test.ts"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-70 — Admit a wider record value at a record class argument whose narrowing the callee cannot let out (post-lowering, by the callee's effects)

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-67](T-P6-67-record-class-wider-value.md)
> **Filed by:** T-P6-67 (wf98-impl-T-P6-67), from the T-P6-06 conflict its refusal at an argument position met.

## Goal

A value of a wider record type passed as an argument to a program function at a record class parameter is admitted again when the narrowed record provably never leaves the callee: its result type and its other parameters hold no record, it throws nothing (transitively), and it passes the parameter to no other function. T-P6-06's `viaBase` (`baseX(p)` with `p: Point3`, `baseX(p: Point)`) is extracted again and runs in the DRT with 0 divergences, as before T-P6-67.

## Why

T-P6-67 refuses a value of a wider record type at every position of a record class type (TSL-E214), arguments included, because the conversion to the class's record drops own properties Node keeps, and the narrowed value can come back out: as the callee's result (`function id(p: Pt): Pt { return p }`) or through the throw channel (`throw p` of a record is admitted: `function throwIt(p: Pt): number { throw p }`, extracted on main 2026-12-16). A judgement at lowering time cannot see the callee's throws or its calls, so T-P6-67 stays strict and refuses `viaBase`, which T-P6-06 admitted and whose DRT run had 0 divergences (`packages/cli/test/drt-class-heritage.test.ts`). The callee only reads the fields, which agree on both sides, and treats its parameter as possibly wider already (R-Exact, `ownership/exact.ts`: a parameter is not exact). So the refusal is sound but loses a T-P6-06 feature (a subclass value passed where its base is expected) and any read-only use of a wider value.

## Read first

- T-P6-67's handoff log (the probes of the leak channels: module `let` TSL-E231, a parameter mutation TSL-E313, `throw p` admitted) and `widerRecordClassValue` in `packages/front/src/lower/expr.ts`
- `packages/front/src/ownership/exact.ts` (`programFlows`, the post-lowering flow sites, effects); T-P6-06 and its tests

## Deliverables

- a post-lowering judgement of the argument flows T-P6-67 refuses, with the callee's TSIR (result, `throws`, `effects`, calls of the parameter), admitting those the callee cannot let out
- `viaBase` extracted again and back in the RUN list of `packages/cli/test/drt-class-heritage.test.ts` with 0 divergences; tests in `packages/front/test/record-class-argument-unobservable*.test.ts` (a read-only callee admitted; a callee that returns, throws or passes on the parameter refused)

## Acceptance criteria

- [x] `viaBase` is extracted and the DRT reports 0 divergences on it (cli test)
- [x] an argument into a callee that returns, throws or passes on the value stays refused TSL-E214 (front test)
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- `packages/front/src/lower/expr.ts` is a §8.1 shared hub: local edits only, cap 2.
- A refusal recorded at lowering cannot be withdrawn later: the argument case has to move to the post-lowering pass, not be added beside it.

## Out of scope

- Any position other than an argument (T-P6-67 refuses them; their narrowed value is the caller's own).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-17T09:40Z · wf102-impl-T-P6-70 · in-progress → review
- Claim: `plan(claim)` on main (hub `packages/front/src/lower/expr.ts` shared 2/2; the other holder on main is T-P6-58, not T-P6-69: see Deviations 1). Touches amended on main before any edit (9d01b0a7d): `+packages/front/src/ownership/integrate.ts`, `+packages/front/test/record-class-wider-value.test.ts`.
- Did:
  - `packages/front/src/lower/expr.ts` (hub, local edits only: new functions, a new branch in `widerRecordClassValue`, a new block around `lowerCall`'s one-for-one argument loop, one new statement at the `resolveModuleDecl` arm; no rename, move or signature change): `widerRecordClassFlows` (T-P6-67's flow search, now returning every flow; `widerRecordClassValue` refuses with the first, same message as before); `deferrableProgramCall` (the call lowers to a `call` of a program function declaration with its arguments one for one: identifier callee that `resolveModuleDecl` resolves, no monomorphized instance; called only in the non-rest branch); `DEFERRABLE_ARGUMENTS` / `PENDING_NARROWINGS`: a wider value whose every flow is the value itself (path `""`) at such an argument is NOT refused at lowering (a refusal cannot be withdrawn); `noteNarrowedArguments` hands it, with T-P6-67's message and the argument's span, to the post-lowering pass on the `call` node built at the `resolveModuleDecl` arm. A wider value below the argument (`[]`, `.f`), a generic callee, a rest parameter, a constructor and a namespace member call stay refused at lowering, located at the argument, as before.
  - `packages/front/src/ownership/exact.ts`: `noteArgumentNarrowings` (side table keyed by the call node's span object, which survives a `{ ...call }` rewrite), `argumentNarrowingRefusals(program)`: for each noted call, `narrowingEscape` on the callee's TSIR: refused `TSL-E214` unless the callee throws nothing (`effects.throws`, transitive, externals counted), its result and its other parameters hold no record (`holdsRecord`: a record/union/unresolved ref, a `lib` or `opaque` value (`unknown`, `{}`), or a container or function type over one), and its body uses the parameter only as the object of field reads (`usedBeyondFieldReads`, per (node, child) pair so the walk's once-per-node visit cannot hide a use). The message is T-P6-67's, plus `it is argument N of the call of F at file:line:col, and F can let the narrowed value out: <reason> (T-P6-70)`.
  - `packages/front/src/ownership/integrate.ts`: `OwnershipRefusalCode` += `TSL-E214`; `ownershipFindings` adds `argumentNarrowingRefusals(program)` (refuses through the existing `refuseAfterLowering`, E217 closure over users included); doc comment.
  - Tests: new `packages/front/test/record-class-argument-unobservable.test.ts` (4 tests, temp fixture with a second module): admitted `okRead`, `okMiddle` (argument 2 of 3), `okEnum` (string-literal union result), `okCapture` (a field read inside a returned lambda), `okList`, `okImported` (callee in another module), `okExact`, `okTypeofUnion`, `viaAsync`; refused TSL-E214 at the caller's declaration with the reason: `viaId`, `viaOption`, `viaArray`, `viaMaker`, `viaTuple`, `viaMap`, `viaUnknown`, `viaEmpty`, `viaCurried` (+E309), `viaThrower`, `viaPick`, `viaThrow`, `viaThrowsLater` (transitive), `viaPassOn`, `viaAlias`, `viaPair`; still refused at lowering, located at the argument: `viaArrayArgument`, `viaNew`, `viaRest`, `viaNamespace`. `packages/front/test/class-heritage.test.ts`: `viaBase` extracted, argument type Point3, no E214 on its line. `packages/translate/test/class-heritage.test.ts`: `viaBase` emitted. `packages/cli/test/drt-class-heritage.test.ts`: `viaBase` back in the RUN list. `packages/front/test/record-class-wider-value.test.ts`: T-P6-67's `argument` (`take(o)`, `take` reads only `p.x`) moved from REFUSED to admitted.
- Acceptance:
  - `npx vitest run packages/cli/test/drt-class-heritage.test.ts` → exit 0, 2 passed (RUN list `sum3, sum4, nameLength, baseX, viaBase, pairX`, `divergences: []`, harness 0, verdict pass)
  - `npx vitest run packages/front/test/record-class-argument-unobservable.test.ts packages/front/test/record-class-wider-value.test.ts packages/front/test/class-heritage.test.ts` → exit 0, 3 files, 31 passed
  - `npx vitest run packages/translate/test/class-heritage.test.ts` → exit 0 (3 passed, in the run with the cli file below)
  - `pnpm check` exits 0: deferred to §9 step 5 (or the merge train §9.1)
- Pre-review gate (§7), tree 7ff346b48e67cc592309bb2e090f66154ce84c91 (= HEAD a5b5ca1ec), load 1-min 41–53 (other waves):
  - `npx vitest run packages/front` → exit 0, 166 files, 8811 passed
  - `npx vitest run packages/translate` → exit 0, 193 files, 3264 passed
  - `npx vitest run packages/cli` → exit 0, 36 files, 890 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens` (52 byte-identical), `73-assumptions`, `74-corpus-lean` (153 byte-identical), `88-census-generality-fresh` → each exit 0, `run-check: all steps passed` (no extraction outcome of the qadi or generality corpus changes: TSL-C3 unaffected)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (743 tasks valid; stale-tracker warning only, branch); `node scripts/check-plan.mjs --touches-diff T-P6-70` → exit 0 (8 paths inside touches on main); no tracker change on the branch.
- Hub: `hub packages/front/src/lower/expr.ts: clean` with T-P6-58 (`git merge-tree --write-tree --name-only tsl/T-P6-58-math-member-over-literal-union-key HEAD`: expr.ts auto-merges; the one conflicted path, `spec/README.md`, is not changed by this branch).
- Tree: 7ff346b48e67cc592309bb2e090f66154ce84c91; base main 9d01b0a7d (main has moved since; the reviewer rebases).
- Baseline-only: not run (the full gate is the reviewer's / train's).
- Implementer mutations (each alone, `npx vitest run` of the 3 front files above; driver in the agent's private scratch dir): KILLED: defer every wider value (`DEFERRABLE_ARGUMENTS.has` → true) → record-class-wider-value (4 tests); `flows.every(path === "")` → true → `viaArrayArgument`; `noteNarrowedArguments` removed → REFUSED table; identifier-callee check removed → `viaNamespace`; `resolveModuleDecl(…) !== undefined` → true → `viaNew`/`viaRest` block; refuse every narrowing → `viaBase`, `okRead`, `argument`; result check removed, other-params check removed, uses check removed → REFUSED table; `effects.throws` ignored → `viaThrow`; enum → true → `okEnum`; typeofUnion → true → `okTypeofUnion`; array/set, option, tuple, map → false → `viaArray`, `viaOption`, `viaTuple`, `viaMap`; fn → false, fn params ignored, fn result ignored → `viaMaker`, `viaCurried`; lib/opaque → false (together and each alone) → `viaEmpty`, `viaUnknown`; primitive → true → admitted table; depth bound 16 → 0 → `okList`; statement uses ignored → `viaAlias`; field read counted as a use → admitted table; not wired in `integrate.ts` → REFUSED table. Survivors, equivalent on every reachable input: (a) monomorphized-instance check removed: a call in `mono.instanceByCall` names a generic, whose base id `buildProgram` leaves out of `declIds`, so `resolveModuleDecl` is already `undefined` (kept as a guard: the instance arm builds no noted call); (b) the `finally` delete of `DEFERRABLE_ARGUMENTS` and (c) the delete of a consumed `PENDING_NARROWINGS` entry: the predicate and the flow are functions of the AST node and the program-wide `declIds`/checker, so a re-lowering of the same argument node decides the same; (d) `narrowing.callee !== expr.callee`: a span object is created per call node, and a rewrite that copies it keeps the callee; (e) unknown callee (`fn === undefined`) → admitted: a callee refused at lowering takes its callers with it before the passes (probe: `viaBad` → TSL-E217 only); (f) missing or rest parameter → admitted: TypeScript's arity and the non-rest branch; (g) unresolved ref → false and alias → false: every ref the program holds has its declaration in some module's table, and the front end never emits an `alias` declaration (T-P6-67's handoff, `git grep 'k: "alias"' -- packages/*/src`). Removed as equivalent before review (not kept as survivors): a `new` check in `deferrableProgramCall` (a class is never a `resolveModuleDecl` target), the rest parameter of it (called only in the non-rest branch), `fn.throws !== null` beside `effects.throws` (they agree by construction, `effects.ts`; probes `throwIt`, `throwsLater`, `divide`, `cmp`, `norm`: both set), a function type's thrown type in `holdsRecord` (a returned function value is built or referenced in the callee, whose throw is then its own: `viaThrower`, `viaPick`), a per-declaration dedupe set (`ownershipFindings` dedupes).
- Regenerated artifacts: unchanged (TSIR goldens, corpus Lean, census fresh; none listed in touches).
- Flakes: `packages/cli/test/drt-class-heritage.test.ts` failed once when run together with `packages/translate/test/class-heritage.test.ts` (`oracle unavailable: lake build tsl-oracle failed (exit 1)`, message truncated to a deprecation warning; load 48.54); the oracle of the same modules built alone in a probe, and the file re-run alone passed (2 passed, load 52.07), and passed again inside the cli suite.
- Evidence: this entry; commit a5b5ca1ec.
- Deviations:
  1. The prompt named T-P6-69 as the co-holder of the hub; on main T-P6-69 does not list `expr.ts`, T-P6-58 does (claim commit message: `hub … shared 2/2 (with T-P6-58)`).
  2. Touches amended on main (9d01b0a7d): `ownership/integrate.ts` (the post-lowering refusal joins the ownership findings, whose code type had no `TSL-E214`) and `record-class-wider-value.test.ts` (T-P6-67's `argument` case is exactly what this task admits). One src file, same package: no estimate miss.
  3. A post-lowering refusal is located at the caller's declaration (`refuseAfterLowering` uses the function's span); the message names the argument's `file:line:col`. T-P6-67's lowering-time refusals keep their argument span.
  4. Conservative beyond the Goal's list: a parameter used other than by field reads (e.g. `p === undefined` of an optional parameter, an alias `const q = p`) and a returned function type over a record are refused. The extraction path without the `annotate` hook (`lower/module.ts` `extractProgram` called directly: tests and `scripts/check-determinism.mjs`) runs no ownership pass, so a deferred argument is not judged there; no production caller uses it.
- Open: none.
- Next: reviewer: §9 steps 1–5; the DRT acceptance is `packages/cli/test/drt-class-heritage.test.ts` (run it alone under load, see Flakes).

### 2026-12-17T10:10Z · wf102-rev-T-P6-70 · review → review (approved (train))
- Rebased onto main 0b02d7c86 (clean, no conflict); reviewed tree dbc1947e6241eae831b881493d87faf58f000263 (HEAD 14f3570d8 before this entry).
- §9.1 diff review: the 9 changed paths match Deliverables; `check-plan --touches-diff T-P6-70` → exit 0 (all inside touches on main, amendment 9d01b0a7d); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. Out of scope respected (only the argument position moves to the post-lowering pass; binding, assignment, field, return stay refused at lowering, `record-class-wider-value.test.ts` REFUSED table). Pitfalls: `expr.ts` hub edits are local (new functions, one block around the one-for-one argument loop, one statement at the `resolveModuleDecl` arm); the argument case is deferred, not refused-then-withdrawn. Read `lowerCall` between the argument loop and the `resolveModuleDecl` arm: for an identifier callee that `resolveModuleDecl` resolves and no mono instance, no other arm builds a call node from `args` (static-method/class arms need a member or `new`, the origin arms need lib/package origins), so a deferred argument always reaches `noteNarrowedArguments` or its call is refused.
- Deviations judged: 1 (hub co-holder T-P6-58) confirmed on main; 2 (touches amendment, same package) acceptable; 3 (post-lowering refusal at the caller's declaration, argument position in the message) is the existing `refuseAfterLowering` contract and the tests pin the position; 4 (stricter than the Goal) is conservative, sound; 5 (no-annotate `extractProgram`): `git grep 'extractProgram('` shows only `packages/front/src/extract.ts` (annotate path), `scripts/tsl-census.mjs` (via extract.ts) and `scripts/check-determinism.mjs` (determinism only): accepted. Observation (non-blocking): the hand-off is keyed by the call's span object, so a future rewrite that rebuilds a call node with a fresh span would drop a narrowing silently (fail-open); today the only cloning between lowering and the ownership passes is `receiver-mutation.ts` `mapSetOf`, which clones a map key while the original call stays in the program.
- Acceptance (re-run on the rebased tree, load 1-min 22–40):
  - `npx vitest run packages/cli/test/drt-class-heritage.test.ts` → exit 0, 2 passed (`viaBase` in the RUN list, `notRun: []`, `divergences: []`, harness 0)
  - front tests (`record-class-argument-unobservable`, `record-class-wider-value`, `class-heritage`) and `packages/translate/test/class-heritage.test.ts`: inside the package suites below, all passed
  - `pnpm check` exits 0: left to the merge train (§9.1)
- Throwaway probes at the public interface (`extractTypeValid`, temp fixture, file deleted after): admitted `pDefault` (default parameter `n = p.x`), `pArrow` (module const arrow callee reading `p.x`); refused TSL-E214 after lowering: `pOpt` (`p === undefined`), `pRec` (recursion passes `p`), `pKeys` (`Object.keys(p)`), `pStr` (`JSON.stringify(p)`), `pArrowId` (const arrow returning `p`), `pNested` (`take(idPt(o))`), `pInLambda` (call inside a local lambda), `pConstLambda`, `pConst` (module constant initializer `idPt(W).x`), `Q.constructor` and `Q.s` (class constructor / static method bodies), `pGeneric__num` (a generic caller's instance); refused at lowering: `cond` (`take(b ? o : new Pt())`), `pSpread` (`take(...t)`); `pInstance` (`p instanceof Pt` callee) refused through its callee (E213 → E217). `pConstOk = take(W)` admitted. No unsound admission found.
- Mutation probes (§9 step 3): not run: deferred by the owner's request of 2026-12-17 ("ignore running mutation test for now until we finish all"); the implementer's mutation list stands in the handoff above, unverified by the reviewer.
- Pre-merge gate (rebased tree dbc1947e6):
  - `npx vitest run packages/front` → exit 0, 167 files, 8816 passed
  - `npx vitest run packages/translate` → exit 0, 193 files, 3264 passed
  - `npx vitest run packages/cli` → exit 0, 37 files, 892 passed
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>` for `71-census-freshness`, `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh` → each exit 0, `run-check: all steps passed`
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (744 tasks valid; stale-tracker warning only, branch); `--touches-diff T-P6-70` → exit 0.
- Hub: `hub packages/front/src/lower/expr.ts: clean` with T-P6-58 (`git merge-tree --write-tree --name-only tsl/T-P6-58-math-member-over-literal-union-key HEAD` after the rebase: expr.ts auto-merges; the conflict in `spec/README.md` is between main and T-P6-58, not a path of this branch).
- R4: no regenerated artifact in touches; `72-tsir-goldens` and `74-corpus-lean` byte-identical on the rebased tree, nothing to regenerate.
- Baseline-only: not run (the full gate is the train's).
- Verdict: approved (train)
train: ready

### 2026-12-17T14:05Z · wf102-train-3 · review → done
- Train wf102-train-3 (§9.1), carried alone: T-P6-70. Stack: detached worktree at main 470e6ff15, the 3 branch commits cherry-picked cleanly (no conflict); no regenerated artifact listed, R4 not applied.
- full gate: train wf102-train-3, `pnpm check` exit 0 on the stack top 3d72eb7fd (tree = this branch's tree before this entry, less main's later plan amend), `run-check: all steps passed`; vitest `Tests 3 failed | 17130 passed (17133)`, the 3 failures being the baseline KNOWN-FAILURE `evaluate-decision.differential` tests (baseline-only); load 1-min 8.8–10.2.
- Main moved during the gate (470e6ff15 → dc10fb135): two `plan(amend)` commits editing only T-P6-71's task file; rebased this branch onto dc10fb135 (clean; diff to the gated stack top = that task file only) and re-ran what they can affect: `node scripts/check-plan.mjs` → exit 0 (745 tasks valid, stale-tracker warning only, branch).
- Ticked "`pnpm check` exits 0" from this gate. Mutation probes stay deferred (owner request 2026-12-17), as in the reviewer entry.
- Verdict: merged (train wf102-train-3), status done.
