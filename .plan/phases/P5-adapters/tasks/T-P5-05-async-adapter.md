---
id: T-P5-05
title: "Promise/async adapter (sequential semantics)"
phase: P5
lane: adapters
status: done
owner: wf7-impl-T-P5-05
claimed_at: "2026-11-30T00:10:18Z"
size: M
priority: normal
depends_on: [T-P3-06, T-P2-06, T-P4-05, T-P2-10, T-P5-01]
human_gate: null
touches:
  - "packages/front/src/adapters/async.ts"
  - "lean/TsLean/Lib/Async.lean"
  - "packages/translate/src/adapters/async.ts"
  - "packages/front/test/adapter-async.test.ts"
  - "spec/components/011-effect-adapter.md"
  - "spec/README.md"
  - "packages/front/src/registry/async.ts"
  - "spec/components/008-tsl-diagnostics.md"
  # §6.3 scope amendments (T-P5-05; no in-flight task touches them): the adapter's hooks in the lowering it extends
  - "packages/front/src/lower/expr.ts"          # `await`, async lambdas, the awaited/unawaited call type, the scheduling refusals, E308 at a module reference, the async contextual type
  - "packages/front/src/lower/module.ts"        # the async frame, the awaited result type, `effects.async`
  - "packages/front/src/lower/stmt.ts"          # `for await`
  - "packages/front/src/extract.ts"             # the located `a:realm.4.<name>` assumption of every surviving async function
  - "packages/front/src/diagnostics.ts"         # TSL-E308 (registered in spec 008 since CCR-EL-132), TSL-E406, TSL-E407
  - "packages/front/test/fixtures/adapter-async/**"
  - "packages/front/test/lower-panic.test.ts"   # the panic sweep reaches the adapter's contained reads through the adapter-async fixture
  - "packages/front/test/ownership-exact.test.ts" # `Promise.resolve<Len>(xs)` (nrExtPromise) is now TSL-E407, refused before its argument is related
  # the DRT acceptance ("a translated async example builds and passes DRT"): a corpus module and its regenerated artifacts (D-11, R1/R3)
  - "fixtures/apps/volume-quote.ts"
  - "fixtures/README.md"
  - "scripts/run-check.mjs"                     # a SKIP entry for fixtures/apps/volume-quote.ts: the legacy pipeline refuses async (no proof/Proof pairing can exist)
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLeanCorpus.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  # the corpus gains a module: the tests that pin the corpus's composition, and the in-process Node side of the oracle test, which awaits an async function (the task's Pitfall)
  - "packages/cli/test/verify.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/translate/test/oracle.test.ts"
  - "packages/translate/test/module-statements.test.ts" # `const mod = await import(…)` at module level is now TSL-E406 (a top-level await), was TSL-E214
kpis: [TSL-C3]
adrs: [ADR-EL-016, ADR-EL-012]
evidence: []
ccr: CCR-EL-246
---

# T-P5-05 — Promise/async adapter (sequential semantics)

> **Status:** `done` · **Size:** M · **Lane:** adapters · **Priority:** normal
> **Depends on:** [T-P3-06](../../P3-ownership/tasks/T-P3-06-callbacks-realm.md), [T-P2-06](../../P2-translator/tasks/T-P2-06-emit-functions.md), [T-P4-05](../../P4-drt/tasks/T-P4-05-drt-gate.md), [T-P2-10](../../P2-translator/tasks/T-P2-10-cli-verify-report.md), [T-P5-01](T-P5-01-effect-adapter-spec.md)
> **Unblocks:** [T-P5-EXIT](T-P5-EXIT-p5-exit.md), [T-P6-03a](../../P6-generality/tasks/T-P6-03a-generality-proofs-a.md), [T-P6-03b](../../P6-generality/tasks/T-P6-03b-generality-proofs-b.md), [T-P6-03c](../../P6-generality/tasks/T-P6-03c-generality-proofs-c.md)

## Goal

`async` functions and `await` are translated with sequential semantics (`await` = bind), under the refusal rule 'no shared mutable state is read or written across an `await`' and a declared assumption 'no concurrent interleaving is modelled'. `Promise.all` over independent pure computations is allowed; `Promise.race`, timers and events are refused.

## Why

Most non-Effect TS business code is `async`. Sequential semantics are sound exactly when nothing shared can change across an await (review T5d).

## Read first

- `spec/components/007-ownership-tier1.md`
- the ECMAScript job-queue semantics (for the assumption text)

## Deliverables

- front/translate/Lean pieces + tests + a spec section + a CCR row

## Instructions

1. Detection: an `await` inside a function that reads or writes a captured or module-level mutable binding → refuse (`TSL-E4xx`).

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/adapter-async.test.ts` passes
- [x] a translated async example builds and passes DRT
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied (baseline-only: the 3 KNOWN-FAILURE tests and one load flake re-run alone, see the handoff)

## Pitfalls

- An `async` function that throws produces a rejected promise, not a synchronous throw. The DRT TS runner must `await` and capture the rejection.

## Out of scope

- Concurrency (P8+)

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-11-30T02:55Z · wf7-impl-T-P5-05 · in-progress → review
- Did: the Promise/async adapter, front-end only (`packages/front/src/adapters/async.ts`, hooked from `lower/expr.ts`, `lower/module.ts`, `lower/stmt.ts`, `extract.ts`; codes in `diagnostics.ts`). An `async` function is extracted with sequential semantics: `await f(x)` lowers to the `call` itself typed by the awaited type (bind in the translator's `JsResult`), the TSIR `result` is the awaited `T` of `Promise<T>` (annotated or inferred), `effects.async` is set (the DRT runner and the corpus oracle test await it and capture the rejection as the throw), and a returned value's contextual `T | PromiseLike<T>` is read as `T`. `await Promise.all([f(a), g(b)])` lowers to the tuple `array` of the calls in order, admitted only when each element is a call of a DECLARED async function of the program whose body has no `await` (so each runs to completion before the next is called and the first rejection in time is the first in order). Refusals: `TSL-E406` (a Promise outside `await`: an unawaited call of an async function — statement, binding, `return f(x)`, argument, module constant —, `await` of a non-call, of a call that does not return the ES Promise, of an external's promise, an unawaited or non-literal `Promise.all`, an element that awaits or is not a declared async function (an alias is refused), a non-async function returning a Promise, async lambda / method / generator, `for await`, top-level `await`); `TSL-E407` (every `Promise` static but `all`, `new Promise`, `then`/`catch`/`finally` by resolved ES origin; `setTimeout`/`setInterval`/`setImmediate`/`queueMicrotask`/`requestAnimationFrame`/`requestIdleCallback` by name of a global that is no local and no program declaration; `addEventListener`/`removeEventListener`/`dispatchEvent`); `TSL-E308` (a function that awaits and reads or writes a module-level `let`/`var`, located at the reference). Every surviving async function carries the located `realm` assumption `a:realm.4.<name>` ("no concurrent interleaving is modelled …", ECMAScript job-queue wording). Spec: EL-COMP-011 rev 1.3 §11 (new), EL-COMP-008 rev 1.50 (E406/E407 rows, E308 row rewritten and marked produced, E408–E499 reserved), spec/README rev 1.247, all CCR-EL-246. Corpus: `fixtures/apps/volume-quote.ts` (six async exports, arrow form; provenance row in `fixtures/README.md`; `scripts/run-check.mjs` SKIP entry because the legacy pipeline refuses async), with its goldens, Lean corpus and digest regenerated.
- Acceptance:
  - `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 40 passed (11 admitted functions checked for result/async/assumption, Promise.all tuple, contextual return type; 14 TSL-E406, 6 TSL-E407, 2 TSL-E308 refusal cases, located).
  - DRT: `pnpm ts-lean drt --profile pr --only v:apps/volume-quote.ts --out .tmp/drt-vq` → exit 0, PASS: 6 functions, 1200 cases, agree 916 (ok 730, throw 186), outside the model 284, divergences 0, flaky 0, harness 0 (run on the first, function-declaration version of the module). The final module (arrow form, bounded loop) runs in check-step 80 of the full run below: `drt: 94 functions, 18203 cases: agree 15918 (ok 15732, throw 186) … divergences 0, flaky 0, harness 0`, PASS; the 186 throw agreements are the module's rejections. `pnpm vitest run packages/translate/test/oracle.test.ts` → exit 0, 13 passed: the corpus oracle agrees with in-process Node (now awaiting async functions) on every async export, including a rejection of `basePrice`. The module builds in `lake` (check-step 75/77 and the oracle build).
  - `pnpm check` (detached, on the tree before rebasing onto `a3900918`) → exit 1; STEP-SUMMARY 89/90 steps ok, `vitest` FAILED only by the ratchet: the 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/cli/test/oracle-build.test.ts > … processProgramOracleAsync (SIGTERM ignored …)`, which passed alone (`pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22 passed; loadavg 3.00 5.04 6.42). An earlier full run had found 8 real failures (corpus counts, the oracle test's unawaited Node side, the migration tests' `hoisted`, module-statements' top-level await); each is fixed in the commits after it.
  - After the rebase onto `main` `a3900918` (T-FLOW-27, translator only): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 50 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 135 byte-identical; `pnpm vitest run packages/cli/test/verify.test.ts packages/front/test/adapter-async.test.ts` → exit 0, 73 passed (the digest gate).
  - Cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (526 tasks valid, 2 stale-tracker warnings by design); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean. Other affected vitest files, each exit 0: `packages/front` whole (before the last fixes: 2 failures, both fixed and re-run: `lower-panic.test.ts` 183 passed, `ownership-exact.test.ts` 561 passed), `packages/translate/test/sourcemap.test.ts`, `module-statements.test.ts`, `packages/tsir/test/form-migration.test.ts`, `rest-migration.test.ts`, `packages/front/test/corpus-accounting.test.ts`.
- Tree: base `main` `a3900918`; code tree before this handoff commit `81fefbf7`.
- Baseline-only: yes (3 KNOWN-FAILURE tests; `oracle-build.test.ts` a load flake, passed alone).
- Probes: 5 mutations of `adapters/async.ts`, all killed: M1 an unawaited promise not refused (3 tests fail), M2 an awaiting Promise.all element admitted (4), M3 no TSL-E308 (2), M4 the awaited-operand check dropped (survived at first; the `awaitSync` case, `await` of a call that returns a number, was added and kills it: 4), M5 every Promise static admitted as `all` (2). Edge probes at `extractProgram` (throwaway fixture): a write of a module `let` after an await (E308), awaiting a refused promise-returning function (E217), `try { return await rejecting(a) } catch` (extracted), a generic async function (instance extracted), `await` inside `&&` and in an argument (extracted), a module constant `addOne(1)` (E406).
- Regenerated artifacts: changed. TSIR goldens: `apps__volume-quote.tsir.json` new, `manifest.json` lists the module (no other golden changes: the module sorts last, so no trust id of another module shifts). Lean corpus: `Apps/VolumeQuote.lean`, `.sourcemap.json`, `VolumeQuote/Oracle.lean` new; `TsLeanCorpus.lean`, `Oracle.lean`, `Shapes.lean` gain the module. Digest claims part vs `main`: `register` +12 ids (`a:realm.4.{basePrice,bulkTotal,handlingFee,quote,total,totalOrZero}` realm, `a:trust-26…31` numberInput), `summary` declarations 329 → 336, extracted/translated/built 254 → 261; `verdict` pass, `steps` and `theorems` unchanged (586 PROVEN), no id removed.
- Flakes: `packages/cli/test/oracle-build.test.ts` (SIGTERM-ignored escalation case) failed in the full run, passed alone, loadavg 3.00 5.04 6.42.
- Evidence: this handoff; the commits of `tsl/T-P5-05-async-adapter`.
- Deviations:
  1. Codes: the task says `TSL-E4xx` for the cross-await rule; it is `TSL-E308`, the code spec 008 registered for exactly this rule (CCR-EL-132) and that `ownership/realm.ts` names as P5-05's. The adapter's own refusals take the next adapter-block codes, `TSL-E406` and `TSL-E407`.
  2. No `lean/TsLean/Lib/Async.lean`, no `packages/translate/src/adapters/async.ts`, no `packages/front/src/registry/async.ts` (all listed in `touches`). Sequential semantics need no new emission: the lowered body is the sequential one and `await` is the existing `JsResult` bind (EL-COMP-011 §11 "Lean and translator"); a vacuous Lean file would prove nothing about JavaScript. A registry area may not carry `lib:es/` ids (`origin.test.ts` pins it; ES built-ins come from the catalogue, D-03), and `Promise` is ES, so the adapter keys on resolved ES origin directly.
  3. Admission is deliberately narrower than "Promise.all over independent pure computations": an element's callee must not await (otherwise the first rejection in time can be a later element's, which the sequential model would not throw), and `return f(x)` in an async function is refused (write `return await f(x)`; inside a `try` the two differ).
  4. Scope amendments (§6.3), each a plan commit on `main` with the V10 edges check-plan required: `6763ae20` (lowering hooks, corpus module and regenerated artifacts; T-CHK-39, T-CHK-45, T-CHK-46 depend on T-P5-05), `204eeec0` (`lower-panic.test.ts`, `ownership-exact.test.ts`; T-FLOW-29, T-FLOW-31, T-CHK-47), `39e830aa` (`scripts/run-check.mjs`), `b2789611` (`verify.test.ts`, `sourcemap.test.ts`, `oracle.test.ts`, `module-statements.test.ts`). Because `scripts/**` changed, the full run was required and was run.
  5. Behaviour changes outside the new surface, each pinned: `Promise.resolve<Len>(xs)` (`ownership-exact` `nrExtPromise`) is now `TSL-E407` before its argument is related (was `TSL-E305`; the E305 relation is still covered by the other external rows); `const mod = await import(…)` at module level (`module-statements` `dyn.ts#mod`) is now `TSL-E406` (was `TSL-E214`).
- Open: none filed. Risk: the E407 host-global names are by name (no ES library declares them); a project global of the same name that is a program declaration is not affected.
- Next: the reviewer rebases and re-runs the generators (TSIR goldens → Lean corpus → digest); any translator change that lands first may change `VolumeQuote.lean`. The async corpus module is the DRT gate's only async coverage.


### 2026-11-30T03:30Z · wf7-rev-T-P5-05 · review → in-progress (changes requested)
- Reviewed: `tsl/T-P5-05-async-adapter` at `82f96047` (base `main` `a3900918`, no rebase needed). The diff is inside `touches` (32 files); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty.
- Acceptance re-run (§9.2):
  - `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 40 passed.
  - `pnpm ts-lean drt --profile pr --only v:apps/volume-quote.ts --out .tmp/drt-rev` → exit 0, PASS: 6 functions, 1200 cases, agree 927 (ok 741, throw 186), outside the model 273, divergences 0, flaky 0, harness 0.
  - `pnpm vitest run packages/cli/test/verify.test.ts packages/front/test/ownership-exact.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 777 passed.
- Cheap gates (§9.4), all green: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0 (526 valid, 2 stale-tracker warnings by design); spec `check-registries && check-links && check-ccr` → 0; `gen-tsir-goldens --check` → 50 byte-identical; `gen-corpus-lean --check` → 135 byte-identical; `check-lean-axioms TsLeanCorpus` → clean.
- Mutations of `adapters/async.ts` / `lower/module.ts` (15), each run against `adapter-async.test.ts`: killed MC (no assumption), MD (`for await` admitted), ME (timers), MG (`effects.async` false), MH (contextual return type), MM (`new Promise`), MO (async lambda); MK (top-level await admitted) survives here but is killed by `packages/translate/test/module-statements.test.ts`. Survivors: MA (drop `sameNode`) and MB (no function-boundary stop in `containsAwait`), equivalent because a later guard refuses with the same code; ML (non-async function returning a Promise), masked because every Promise a sync function can produce is already refused; **MI** (async method admitted: `class Svc { async get(x) { return await tick(x) } }` is then *extracted*); MJ (async generator), MF (event members), MN (non-literal `Promise.all`), each masked by an unrelated refusal (E238 / E213 / tuple check) and untested. Fixture mutations (the `Promise.all` order swapped, `rejecting` not throwing, the E308 read moved before the await) are all killed.
- Deviations: 1 (TSL-E308 per CCR-EL-132) accepted; 2 (no Lean/translator/registry file: the `JsResult` bind is the semantics) accepted, the emitted `do` block confirms it; 3 accepted, but see F1: "the element does not await" is not enough; 4 and 5 accepted (pinned by `ownership-exact` and `module-statements`); 6 moot (the reviewer's full run comes after the fixes).
- Findings:
  - [x] **F1 (soundness, blocking): `await Promise.all([...])` mistranslates the thrown value when a later element's arguments throw or await.** In JS every element is called before `Promise.all` runs, so an earlier element's rejection is deferred, while a synchronous throw or a rejected `await` in a LATER element's argument escapes first. The model is the sequential tuple, so it throws the earlier element's error. Reproduction (one thrown type, both functions *extracted*, 0 diagnostics): `async function boomA(x: number): Promise<number> { if (x < 0) throw x - 100; return x }`, `function check(x: number): number { if (x < 0) throw x - 200; return x }`, `async function boomB(x: number): Promise<number> { if (x < 0) throw x - 300; return x }`, `async function tick(x: number): Promise<number> { return x }`; `allSyncThrow = await Promise.all([boomA(x), tick(check(x))])` and `allArgAwaitThrow = await Promise.all([boomA(x), tick(await boomB(x))])`. The emitted Lean is `let boomA_11 ← boomA x; let check_12 ← check x; …`, which throws -101 at x = -1. Node throws -201 and -301 and also reports an `unhandledRejection` of -101. DRT cannot see this: the corpus has no such shape. Fix: admit an element only when the arguments of every element after the first can neither throw nor await (for example, only locals, parameters and literals), or refuse any `Promise.all` whose element arguments contain a call, an `await` or a JsResult-bound operator. Correct the EL-COMP-011 §11 "Semantics" bullet and its admission row to state the rule. Add both shapes above to `adapter-async` as TSL-E406 regression cases.
  - [x] **F2 (test coverage): each refusal row of EL-COMP-011 §11 needs a case in `adapter-async.test.ts` that fails if it regresses.** Missing: an async method (mutation MI makes `Svc.get` *extracted* with every test still green), an async generator (MJ), `addEventListener`/`removeEventListener`/`dispatchEvent` (MF), and a `Promise.all` whose argument is not an array literal (MN). Assert TSL-E406/TSL-E407 with the adapter's message, as the existing tables do.
- Baseline-only: n/a (no full run: changes requested before §9.5).
- Next: the implementer fixes F1 and F2. The re-review repeats §9.1–4 for the new diff, runs the finding-specific tests and mutations, then does the rebase, R4 and one full run.

### 2026-11-30T04:10Z · wf7-impl-T-P5-05 · in-progress → review
- Did (review fixes, base `main` `a3900918`, no rebase):
  - F1: `lowerPromiseAll` (`packages/front/src/adapters/async.ts`) admits an element after the first only when each of its arguments is inert (`isInertArgument`: a local or parameter of the function being lowered (`localOf`), a numeric/bigint/string/no-substitution-template literal, possibly negated, `true`/`false`/`null`); otherwise `TSL-E406` located at the argument ("an argument of a later element of Promise.all must be a local, a parameter or a literal: every element is called before Promise.all runs, …"). The first element's arguments stay unrestricted: JavaScript evaluates them before any element is called, as the model does. Spec: EL-COMP-011 §11 "Semantics" bullet and admission row, its rev 1.3 change-history entry, the EL-COMP-008 `TSL-E406` row and its 1.50 entry, and the spec/README CCR-EL-246 entry state the rule (same CCR, no revision bump: all three revisions are this task's and unmerged). The corpus module's `Promise.all([basePrice(units), handlingFee(units)])` still qualifies (goldens and Lean corpus byte-identical).
  - F1 regression cases (fixture `adapter-async/input.ts`, the reviewer's shapes): `allSyncThrow` (`await Promise.all([boomA(x), tick(check(x))])`) and `allArgAwaitThrow` (`await Promise.all([boomA(x), tick(await boomB(x))])`) are refused `TSL-E406` with the new message; `boomA`, `boomB`, `tick` are admitted; `bothArgs` (`Promise.all([addOne(tick2(a) + 1), double(a), addOne(-1)])`) is admitted and lowers to the three calls in order (the first element may call; a later one takes a parameter and a negated literal).
  - F2: refusal cases in `adapter-async.test.ts`, each asserting the code and the adapter's message as the existing tables do: `Svc.get` (async method, `TSL-E406` "is an async method"), `generated` (async generator, `TSL-E406` "is an async generator"), `allOfArray` (`await Promise.all(xs)`, `TSL-E406` "takes one array literal"), `listens`/`unlistens`/`dispatches` (`addEventListener`/`removeEventListener`/`dispatchEvent` on an `Emitter` interface declared in `globals.d.ts`, `TSL-E407` naming the member). The "no refused body" list includes all of them.
- Acceptance:
  - `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 53 passed (was 40).
  - Mutations of `adapters/async.ts` against `adapter-async.test.ts`, all killed: F1 restriction off (`if (index > 0)` → `if (false)`): 5 failed; MI (`if (method)` → `if (false)`): 3 failed; MJ (asteriskToken check off): 1 failed; MF (`EVENT_MEMBERS` check off): 3 failed; MN (array-literal check off): 1 failed.
  - `pnpm vitest run packages/front/test/adapter-async.test.ts packages/front/test/lower-panic.test.ts packages/front/test/ownership-exact.test.ts packages/cli/test/verify.test.ts` → exit 0, 830 passed (`lower-panic` is the other reader of the fixture; `verify` is the digest gate). loadavg 4.14 5.18 5.96.
- Cheap gates (§7): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (526 tasks valid, 2 stale-tracker warnings by design); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 50 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 135 byte-identical; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean.
- Full check: not run by the implementer (the fix touches no `scripts/**`, config or schema; §7). The reviewer's single full run on the rebased tree is pending (§9.5).
- Scope: inside `touches` (no amendment).
- Regenerated artifacts: unchanged by this fix (both generators byte-identical).
- Open: none. Next: re-review per §9 (finding-specific tests and mutations, rebase, R4, one full run).


### 2026-11-30T05:10Z · wf7-rev-T-P5-05 · review → in-progress (changes requested)
- Reviewed: `tsl/T-P5-05-async-adapter` at `7885c491` (base `main` `a3900918`; `main` is now `e17cc235`, T-FLOW-28, not yet rebased: no full run before approval). Diff of the fix commit: `adapters/async.ts` (`isInertArgument`, the `index > 0` argument guard), the fixture, the test, three spec docs; inside `touches`. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty. The spec text of F1 (EL-COMP-011 §11 Semantics bullet and admission row, EL-COMP-008 `TSL-E406` row, both change-history entries, spec/README CCR-EL-246) states the rule correctly.
- Acceptance re-run: `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 53 passed.
- Throwaway probes at `extractProgram` (fixture removed afterwards): a later element's argument `...xs`, a module `const`, `-(x)`, `x as number`, `x!`, `o.v` → each `TSL-E406` at the argument (conservative, accepted); `(boomA(y))` with a local `y` → extracted; a later element that writes a module `let` → the `let` is already `TSL-E231` and the writer `TSL-E215`, so no module state can differ after an earlier element's rejection.
- Mutations of the F1 guard (`adapters/async.ts`) against `adapter-async.test.ts`: killed A (`index > 1`: 5 failed), B (every argument inert: 5), F (the first element restricted too: 4), G (no identifier inert: 6). **Survivors:** C (every identifier inert: no test; not soundness-bearing, since any identifier read after module initialisation neither throws nor awaits), **D** (`PrefixUnaryExpression`: any operator on any operand inert, so `tick(-check(x))` is admitted and the F1 mistranslation is back), **E** (only the first argument checked: `.arguments.slice(0, 1).find(…)`, so `pair(x, check(x))` is admitted and F1 is back).
- Cheap gates, all green: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; spec `check-registries && check-links && check-ccr` → 0; `gen-tsir-goldens --check` → 50 byte-identical; `gen-corpus-lean --check` → 135 byte-identical; `check-lean-axioms TsLeanCorpus` → clean.
- F1 and F2 of the previous review: fixed (the reviewer's two shapes and the four refusal rows are pinned; MI, MJ, MF, MN killed as the implementer reports).
- Findings:
  - [ ] **F3 (test coverage of a soundness guard, blocking):** two branches of `isInertArgument`/the argument scan can regress to the F1 mistranslation with every test green (mutations D and E). Add two `TSL-E406` regression cases to `adapter-async` (fixture `input.ts`, the E406 table with the F1 message, and the "no refused body" list): (a) a non-first element's *second* argument throws, e.g. `export async function pair(a: number, b: number): Promise<number> { return a + b }` (admitted) and `allSecondArgThrow = await Promise.all([boomA(x), pair(x, check(x))])`; (b) a negated non-literal, e.g. `allNegatedThrow = await Promise.all([boomA(x), tick(-check(x))])`. Both must fail under D and E respectively (re-run those two mutations and record them).
  - [ ] **F4 (nit, optional):** the argument refusal is reported under the `TSL-E406` title "A Promise is used outside `await`:", which reads oddly for an argument rule; the code is correct per EL-COMP-008, so wording only if cheap.
- Baseline-only: n/a (no full run: changes requested before §9.5).
- Next: the implementer adds F3's cases (F4 optional). The re-review runs `adapter-async`, mutations D and E, the cheap gates, then rebases onto `main`, applies R4 and does the one full run.

### 2026-11-30T05:40Z · wf7-impl-T-P5-05 · in-progress → review
- Did (review fixes, base `main` `a3900918`, no rebase; no implementation change):
  - [x] F3: two `TSL-E406` regression cases in `packages/front/test/fixtures/adapter-async/input.ts`, the reviewer's shapes: `pair(a, b)` (admitted, added to `ADMITTED`), `allSecondArgThrow` (`await Promise.all([boomA(x), pair(x, check(x))])`) and `allNegatedThrow` (`await Promise.all([boomA(x), tick(-check(x))])`); both are in the E406 table of `adapter-async.test.ts` with the F1 message (naming `pair`'s and `tick`'s arguments) and in the "no refused body" list.
  - [ ] F4 (nit, optional): not changed. The title "A Promise is used outside `await`" is the registered `TSL-E406` title in EL-COMP-008 and is shared by every E406 row (async method, generator, `for await` also read loosely under it); renaming it is a spec 008 table and change-history edit, not cheap; the per-diagnostic message states the argument rule exactly.
- Acceptance:
  - `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 56 passed (was 53).
  - Mutations of `packages/front/src/adapters/async.ts` against `adapter-async.test.ts` (script patches, runs, restores; the restored file passes 56/56): **D** (`PrefixUnaryExpression` returns true for any operator/operand) → 4 failed, killed; **E** (`.arguments.slice(0, 1).find(…)`: only the first argument checked) → 4 failed, killed.
  - `pnpm vitest run packages/front/test/adapter-async.test.ts packages/front/test/lower-panic.test.ts` → exit 0, 239 passed (`lower-panic` is the other reader of the fixture). loadavg 2.99 3.05 4.55.
- Cheap gates (§7): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → 50 byte-identical; `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 135 byte-identical; `node scripts/check-lean-axioms.mjs TsLeanCorpus` → clean. No spec file changed (spec scripts not needed).
- Full check: not run by the implementer (test and fixture only; §7). The reviewer's single full run on the rebased tree is pending (§9.5).
- Scope: inside `touches` (no amendment). Regenerated artifacts: unchanged.
- Open: none. Next: re-review per §9 (adapter-async, mutations D and E, cheap gates, rebase, R4, one full run).

### 2026-11-30T06:20Z · wf7-rev-T-P5-05 · review → done (approved)
- Reviewed: `tsl/T-P5-05-async-adapter` at `07deabac` (F3 fix: test and fixture only, `adapters/async.ts` unchanged), then rebased onto `main` `e17cc235` (T-FLOW-28: translator `convert.ts`, its tests, `vitest.config.ts`; no conflict). Diff inside `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` is empty.
- F3: fixed. `allSecondArgThrow` and `allNegatedThrow` are in the fixture, the E406 table (F1 message) and the "no refused body" list.
- F4 (optional nit): not done; the deviation is accepted (the title is the registered EL-COMP-008 `TSL-E406` title shared by every E406 row; the message states the argument rule).
- Acceptance re-run (§9.2): `pnpm vitest run packages/front/test/adapter-async.test.ts` → exit 0, 56 passed. DRT: check-step 80 of the full run below, `drt: 94 functions, 18203 cases: agree 15918 (ok 15732, throw 186) … divergences 0, flaky 0, harness 0`.
- Mutations of `adapters/async.ts` against `adapter-async.test.ts` (reviewer's own script, file restored): **D** (any prefix-unary inert) → 4 failed, killed; **E** (`.arguments.slice(0, 1)`) → 4 failed, killed; D2 (any prefix operator on a numeric literal inert) → survives, equivalent (`!1`, `~1`, `+1` neither throw nor await); D3 (a negation of any non-call operand inert) → survives, so `tick(-(await boomB(x)))` would be admitted under it; not blocking (the implementation is correct, see the probe below), noted as an untested branch.
- Throwaway probes at `extractProgram` (copied fixture, removed afterwards): `Promise.all([boomA(x), tick(-(await boomB(x)))])` → refused TSL-E406; `tick((check(x)))` → refused TSL-E406; `[boomA(x), tick(x), pair(x, -1)]` → extracted.
- Cheap gates (pre-rebase tree), all green: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 0; spec `check-registries && check-links && check-ccr` → 0; `gen-tsir-goldens --check` → 50 byte-identical; `gen-corpus-lean --check` → 135 byte-identical; `check-lean-axioms TsLeanCorpus` → clean.
- R4 (rebased tree): `gen-tsir-goldens` → 50 written, no diff; `gen-corpus-lean` → 135 written, no diff; `pnpm ts-lean verify --gate --report … --digest packages/cli/test/golden/corpus.report.digest.json` → exit 0, verdict pass, digest byte-identical (the `.reports/tsl/verify/report.json` side effect restored). Digest claims part vs `main` `e17cc235`: `register` +12 (`a:realm.4.{basePrice,bulkTotal,handlingFee,quote,total,totalOrZero}`, `a:trust-26…31`), `summary` declarations 329 → 336, extracted/translated/built 254 → 261; `verdict`, `steps`, `theorems` unchanged (586 PROVEN); no id removed. Matches the implementer's justification.
- Full run (once, rebased tree, detached): `pnpm check` → exit 1; STEP-SUMMARY 89/90 ok, `vitest` FAILED by the ratchet only: 3 KNOWN-FAILURE `evaluate-decision.differential` tests and `packages/cli/test/oracle-build.test.ts > … processProgramOracleAsync (SIGTERM ignored …)`, which passed alone (`pnpm vitest run packages/cli/test/oracle-build.test.ts` → 22 passed; loadavg 6.83 7.29 5.91 before, 4.95 6.81 5.79 after), the known load flake.
- Baseline-only: yes.
- Next: merge (ff-only) and regenerate both trackers on `main`.
