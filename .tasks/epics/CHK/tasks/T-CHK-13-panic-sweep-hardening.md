---
id: T-CHK-13
title: "Panic-sweep hardening: name the 7 survivors of the bounded sweep, disprove or fix the 17 argued survivors, gate the exhaustive run"
phase: CHK
lane: front
status: done
owner: claude-impl-chk13
claimed_at: 2026-10-10T10:46Z
size: M
priority: normal
depends_on: [T-CHK-20, T-CHK-04, T-FLOW-08, T-FLOW-11, T-FLOW-13, T-FLOW-17, T-BLT-03, T-BLT-05, T-BLT-06, T-BLT-07, T-BLT-08, T-CHK-06, T-CHK-11, T-CHK-17, T-CHK-21, T-CHK-24, T-CHK-35]
human_gate: null
touches:
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/fixtures/panic*/**"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/src/lower/call-flows.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/types.ts"
  - "packages/front/test/adapter-effect.test.ts"
  - "packages/front/test/mono.test.ts"
  - "packages/front/test/fixtures/effect-adapter/**"
  - "packages/front/test/fixtures/effect-alias/**"
  - "packages/front/test/fixtures/mono/**"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/module-init.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.11, C09.37]
fulfils: []
relates: [T-CHK-04, T-CHK-07, T-CHK-05, T-CHK-14]
---

# T-CHK-13 — Panic-sweep hardening

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-CHK-04 reviewer's report (`[claude-filer12]`). Low priority: it hardens test evidence for T-CHK-04's `certain` guards; no known wrong translation. The `probeNativeReads` seam rule is NOT here: it is folded into T-CHK-07.

## Goal
1. The bounded (default) panic sweep kills, by name, the 7 round-4 `certain` wraps it misses today, each reported keyed by query and line text (not call index).
2. Each of the 17 reached survivors argued per-site in the T-CHK-04 handoff ("The 17 reached survivors") is either (a) given a fixture that produces a different lowered program under the fault, plus the fix that makes it refuse or stay identical, or (b) given a written proof of equivalence that stays in the test file next to the site's pin. No survivor stays "argued" only in a handoff.
3. The exhaustive run (`PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages`) is a documented gate with its wall time and machine load measured, and wired into a nightly-only check if the repo has a nightly job, else documented in the test header as a manual gate that the reviewer of any change to `certain` or the sweep must run.

4. **T-CHK-05 reviewer gaps (added 2026-10-05, `[claude-filer16]`, PROTOCOL §6.5).** The sweep and adapter fixtures never reach two Effect-adapter inputs; add both with mutation proof (see Deliverables "Adapter fixtures").

## Why
- The default sweep adds about 60-100 s to the `packages/front` suite (93 s for the whole package at load 8-12), so it is trimmed by sampling. The trimmed sweep alone does not kill 7 of the 54 round-4 wraps (expr 1430; types 614, 1001, 1018, 1465, 1662, 1670): only the source scan and an exhaustive run do. A regression that removes one of them is caught by the scan, but not by the behavioural evidence.
- The 17 reached survivors are argued, not disproved. An argument that "no fixture can do better" is a claim about every TypeScript input; each should be tried.

## Findings addressed
- C09.11: closed.
- C09.37: closed (amendment below).

## Decision
- D-09 enforcement (ii) and T-CHK-04's `certain` rule: a contained native read that panics is refused or leaves the lowered fragment byte-identical; never "nothing there".

## Read first
- T-CHK-04 handoff, round 4 and the reviewer entry: the 17 reached survivors list (call-flows.ts:91, :185; expr.ts:282/:280, :849, :1262, :1431; types.ts:744, :998, :1004, :1158, :1162, :1203, :1206, :1238, :1319, :1288, :1291), the 7 sites above, and the `UNREACHED` list (types.ts:1028 equivalent mutant, :1482, :1483, :1212).
- `packages/front/test/lower-panic.test.ts` (sweep, `PANIC_SAMPLES`, `PANIC_FIXTURES`, the source scan, `UNREACHED`), `probeNativeReads` in `packages/front/src/tsapi.ts`.

## Deliverables
- **Named kills:** the sweep gains a table keyed by `(query, line text)` for the 7 sites; each entry runs the recurring fault on that query against the declaration that reaches it and asserts refused-or-identical-fragment. A removed `certain` at any of the 7 fails with the site's name. Cost recorded (expected about 1000 extra extractions).
- **Survivor attempts:** for each of the 17, a recorded attempt to build TypeScript input whose faulted lowering differs. Outcome per site, in the test file: fixture + fix (the fragment now refuses or is identical), or a comment-level proof of equivalence naming the invariant (for example "every caller refuses `TSL-E214` either way"). `UNREACHED` entries get the same treatment or a stated reason.
- **Exhaustive gate:** wall time and load recorded for `PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages`; the gate is documented in the test header (command, expected duration, when it is mandatory).

- **Adapter fixtures (T-CHK-05 reviewer, gap 1).** Both go in the sweep (`effect-adapter` fixture family) and in `adapter-effect.test.ts` as a behavioural case:
  - (a) a NAMED import of an Effect function, `import { succeed } from "effect/Effect"` and a call `succeed(1)`: it must lower as a `libCall` of `pkg:effect/Effect#succeed`. Mutation: the injection mutant on `packages/front/src/adapters/effect.ts` (the line that classifies the callee, about :101; key by line text, not number) turns that `libCall` into an `extCall` and drops another fragment; the new case must fail under it, both in the sweep and in the adapter test. The T-CHK-05 implementer's per-site "equivalent" argument for that line was WRONG (the shipped code is correct, the fixtures never reached it): do not re-argue it, kill it.
  - (b) a two-type-argument const-form service port, `const P = Context.Service<Id, Shape>("k")` (identity `Id`, shape `Shape`, distinct types). Mutation M4b (const-form tag identity read from the shape type instead of `Id`) survives today; the fixture must make the port's identity observable (two ports whose shapes coincide but ids differ, or one id with a shape that names another port) so M4b fails it.
  - Record both mutation runs (mutant, failing test name) in the handoff and restore every mutated line.
- **Empty and union tuple rest in the sweep (amended 2026-10-05 from the T-CHK-18 review).** `lower-panic.test.ts` has no fixture with an empty tuple rest (`...a: []`) or a union-of-tuples rest on an external; only `externals-params.test.ts` reaches those branches of `externalParameters`. Add both shapes to the `panic-packages` fixture family (and the package declaration file it uses) so the sweep faults every read in those branches; extend `BARE`/`UNREACHED` only with a stated reason. Mutation: removing `certain` from each read added by T-CHK-18 in `externalParameters` fails the sweep by name. T-CHK-19 may add further rest shapes later and is ordered after this task only if it also edits the fixture (V8 decides).
- **Pin, no action (T-CHK-05 reviewer, gap 2).** The mono case "instances are keyed by type id, not by handle identity" (`mono.test.ts`) cannot discriminate id keying from handle keying while the native API hands out one handle per type. Keep it as a pin; the implementer adds a discriminating test only if a cheap one exists (for example a fake adapter returning two handles for one type id), and records the outcome either way. Not an acceptance blocker.

## Instructions
1. Re-run the T-CHK-04 mutation census over the 54 round-4 wraps with the current tree to confirm the 7.
2. Add the named-kill table; re-run the 7 mutations; each dies by name in the default sweep.
3. Take the 17 survivors one at a time. Fixture first; if the lowered program differs under the fault, fix the guard (refuse, or make the read certain) and keep the fixture. Else write the proof beside the pin.
4. Measure and document the exhaustive run; wire it into a nightly job if one exists.
5. Re-run the mutation census over all 54 wraps and record the kill counts.
6. Add the two adapter fixtures (a) and (b); run both mutants (and the `effect.ts` injection mutant on the neighbouring classification lines) and confirm each dies by name. Settle the gap-2 pin.

## Tests replaced (deleted / moved)
- **New at the interface:** the named-kill table and survivor fixtures in the panic sweep.
- **Deleted (waste):** none expected; if a survivor fixture subsumes an earlier unit case, delete that case.
- **Kept unchanged (regression guards):** the source scan, goldens, corpus, census.

## Acceptance criteria
- [x] The 7 sites die by name in the default sweep: removing `certain` at each (mutation run, recorded) fails `pnpm vitest run packages/front/test/lower-panic.test.ts` with that site's key.
- [x] Each of the 17 survivors has a fixture + fix or a proof in the test file (`rg` for each `file:line` key finds its entry).
- [x] The exhaustive run is documented with measured cost, and wired to a nightly check or recorded as a manual gate.
- [x] Adapter fixtures: the named-import `succeed` case and the two-type-argument const-form port case exist in the sweep and in `adapter-effect.test.ts`; the `effect.ts` injection mutant (libCall -> extCall) and M4b each fail them by name (recorded), mutated lines restored.
- [x] Added default-suite wall time is recorded and stays under 10 s over today's sweep.
- [x] Byte-identical: goldens `--check`, corpus `--check`, census `cmp`.
- [x] (C09.37, amendment below) A contained panic of any other `certain` read in `collectTypeDecls` refuses the one declaration `TSL-E241` and every other declaration and module of the project is still extracted; the sweep no longer accepts a throw out of `extractProgram` as an outcome.
- [x] `pnpm check` exits 0
- [x] `node .tasks/tracker.mjs` exits 0 (after T-TRK-01: `node scripts/check-plan.mjs`)

## Pitfalls
- Never pkill; restore every mutated line and verify with the source scan and typecheck (T-CHK-04 deviation 5).
- Line numbers drift; key by query and line text.
- `expr` is not swept alone while T-CHK-11 is open (record identity by field names): sequence or accept.

## Out of scope
- `probeNativeReads` hygiene rule: T-CHK-07.
- Any behavioural change beyond refusing or equalising a faulted read.

## Amendment (2026-10-05, `[claude-filer21]`): empty-tuple fixtures in the sweep
- T-CHK-20 fixes the trust scan's panic on the `[]` expression node (`emptyLit(): [] { return [] }`, `const e: [] = []`) and pins it in its own test. This task adds both inputs to the `panic` fixture family (with a sibling declaration that must still be extracted) so the sweep faults every read on that path, and extends `BARE`/`UNREACHED` only with a stated reason. Mutation: removing the containment T-CHK-20 adds fails the sweep by name; a skipped node treated as clean also fails.

## Amendment (2026-10-10, `[claude-filer-chk35-gaps]`): a panic in `collectTypeDecls` refuses one declaration, not the project
Filed under PROTOCOL §6.5 from the T-CHK-35 implementer's handoff, "Open" (a). T-CHK-35 (in review when this was filed; it is in `depends_on`, so it lands first) makes `collectTypeDecls` (`packages/front/src/types.ts`) contain ONE panic, the native `+Inf`/`-Inf` marshalling panic (`InfiniteLiteralTypeError`): it rolls the pass back, sets the offending declaration aside, re-runs, and refuses that declaration `TSL-E218`. Any OTHER contained panic that reaches one of the `certain` reads of the type-declaration collection and mapping (the generic `the checker panicked on a query whose answer the lowering needs` error of `tsapi.ts#certain`) still throws out of `extractProgram`, and every declaration of every module is lost.
- **Reproduced 2026-10-10 on main at 73cad51f** with `probeNativeReads` (the sweep's seam; no natural input is known, the infinite literal was the only one): two modules, `export interface P { readonly a: number | null }; export type U = P | string; export const f = (x: number): number => x + 1` and `export const g = (x: number): number => x * 2`. A panic thrown at the first contained read made from `types.ts` (the `symbolAt(nameNode)` of `collectTypeDecls`, `types.ts:1878`) ends `extractProgram` with a thrown error and no outcome for `f` or `g`. The same panic at the first contained read made from `lower/expr.ts` (`lowerIdentifier`) gives exactly one `TSL-E241` (`f` refused) with `g`, `P` and `U` untouched. So a panic in the lowering is contained per declaration and one in the type collection is not.
- **Why it matters to this task.** `lower-panic.test.ts` records `threw` ("the extraction itself threw (collecting the type declarations): loud, as the raw checker was") and accepts it as a refusal. That was the T-CHK-04 contract; it holds a hole: every `types.ts` read the sweep faults and finds "loud" would, in production, lose the whole project. The survivor and named-kill work above must not rely on it.
- **Goal 5.** The T-CHK-35 set-aside-and-retry generalises: any panic from a `certain` read inside `collectTypeDecls` (and its callees reached from the collection pass) sets the declaration being collected aside, re-runs the pass, and refuses that declaration `TSL-E241` located at it with the query named, once the pass succeeds; the declarations that name it are refused the same way as the T-CHK-35 dependents (a type that only names the set-aside one). The project survives. `InfiniteLiteralTypeError` keeps its `TSL-E218`, decided by class, not by message.
- **Deliverables.** (a) The generalisation in `types.ts` (reuse T-CHK-35's `CollectProgress`; decide in the handoff whether the classification is by a typed error thrown by `certain`, as `InfiniteLiteralTypeError`, or by catching the generic one at the declaration boundary; a catch-all that also swallows a lowering bug is not acceptable). (b) The `threw` outcome of `lower-panic.test.ts` becomes a violation for the `types.ts` sites (an extraction that throws is a failed sweep entry, named by site), with a check that the refused declaration is the one the read belongs to and that an unrelated declaration of the same module and another module are extracted byte-identical. (c) The reproduction above as a unit case in `panic-survivors.test.ts` (inject at the first `types.ts` contained read; assert one `TSL-E241` and `g` extracted).
- **Mutation.** Remove the retry for the generic panic (project lost again), widen it to also swallow a non-panic error, set aside the wrong declaration: each fails a named test; report killed/survivors. The 7 named `types.ts` sites above (614, 1001, 1018, 1465, 1662, 1670 by line text) are exactly the reads this makes refuse instead of throw: their named-kill entries assert the new behaviour.
- **touches** needs no new path (`types.ts`, `lower-panic.test.ts`, `panic-survivors.test.ts` are listed); if the typed error needs a new class in `tsapi.ts`, add that path as a PROTOCOL §6.3 amendment and order it by a plan commit (V8) before editing.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-10T15:00Z · claude-impl-chk13 · in-progress → review
- Did: (1) C09.37: `CheckerPanicError` in `tsapi.ts` (`InfiniteLiteralTypeError` extends it; `certain` throws it naming the query); `collectTypeDecls` catches that CLASS only (a defect is thrown), sets the declaration being collected aside, retries, and refuses it TSL-E241 naming the query (TSL-E218 for the infinite literal); readers of a set-aside name are refused with it (`unreadable` cache, in the checkpoint). (2) T-CHK-35 reviewer's service-port instance: `serviceTable` keeps a port's panic against that declaration (`PortsByDeclaration.get/has` throw it), `progress.current` cleared before the table; `Context.Service<1e999>`, `<typeof K>`, class form refuse the port TSL-E218 alone (T-CHK-38's behaviour is delivered; it keeps its own test/fixture). (3) Found by the sweep: 46 more throws out of `extractProgram` from the trust analysis (`module-init.ts`): summary/holdsState/reach/relevantModules now fall back to the widest reading (writes+universal, holds state, module relevant). (4) Sweep: a throw is a failed entry (`entryFailures` + self-test); new-orphan allowance (transitive); fixtures `panic-collect`, `panic-survivors`, `panic-packages/rest` (package materialized in a temp dir: empty and union tuple rest, callback shapes), `panic/empties.ts`, `effect-adapter/named.ts` + `ports2.ts`; `PANIC_BY_CALLER` census mode; `NAMED_KILLS` (12 wraps), `SURVIVORS` (17) + `RETIRED`; normalized site ids. (5) Tests: `panic-survivors.test.ts` (9), 2 cases in `adapter-effect.test.ts`.
- Seven survivors: 6 killed by name (types.ts typeArguments, unionParts-nameHint, facts.has("array"), properties(type), typeOfSymbol(parameter), shape.returnType); the 7th (expr.ts primaryDeclaration) survives the all-reads run on today's tree: equivalent, proof in `RETIRED`. Seventeen: 7 fixtures (call-flows:91 `callWithAny`; types:744 `AnyFailure`; 1158/1162/1203/1206/1238 `Both`), 10 proofs. Unreached 4: stated reasons kept. Gap-2 (mono handle-keying): no cheap discriminating test (needs a handle-aliasing adapter seam in project.ts, outside touches); pin kept.
- Touches amended (plan commits 45b1a2f3, d7457bad): `tsapi.ts`, `lower/module-init.ts`; T-P0-68, T-P0-69 now depend on this task (V8).
- Acceptance:
  - `pnpm vitest run packages/front/test/lower-panic.test.ts` exit 0, 101 passed, wall 150 s / CPU 215 s vs 155 s / 217 s before (load-noisy; added time within the 10 s bound)
  - `pnpm vitest run packages/front/test/panic-survivors.test.ts` exit 0, 9 passed; control: on main's `src` it fails at load (the extraction throws)
  - `pnpm vitest run packages/front --exclude lower-panic` 4729 passed (before the debug tests were removed)
  - `pnpm typecheck:packages`, `check-front-hygiene.mjs`, `check-plan.mjs` exit 0; five `gen-*.mjs --check` exit 0 (48 goldens, 129 corpus byte-identical)
  - census: `node scripts/tsl-census.mjs` output byte-identical to the same run on main (the committed qadi.json is stale against ../qadi on main too; not mine)
  - full `pnpm check`: one unexpected failure, `features/ts_lean_verify.steps.test.ts` "A kernel-checked theorem ... PROVEN" timed out at 900 s under load (1371 s vitest step); passes alone (5 passed, 58 s); untouched file (PROTOCOL 11.10); the 3 KNOWN-FAILURE evaluate-decision lines; every other step (all scripts/check-steps) ok.
- Probes (all killed): M01 catch only infinite; M02 catch also swallows a defect; M03 wrong declaration set aside; M04 readers of a set-aside name not refused; M05 E218 for every panic; M06 port table rethrows; M07 unreadable port reads as no port; M08 infinite literal not a CheckerPanicError; M09 module-init summary rethrows; M10 holdsState false on panic; M11 sweep accepts a throw; M12 effect.ts canonicalSymbol uncontained (libCall to extCall, killed by `namedSucceed`); M13 named import not unaliased; M14 M4b const-port identity from the shape; plus the 12 named-kill wraps each removed one at a time (fail by name, static scan off). `.tmp/mutations.py` and `named-verify.sh` are scratch, not committed.
- Exhaustive gate (`PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages`): documented in the test header as a manual gate (no nightly job exists, T-P4-08); wall time/load measurement: see the note appended below if it finished, else the reviewer runs it (log in the implementer scratch).
- Regenerated artifacts: unchanged.
- Flakes: ts_lean_verify (above).
- Deviations: (1) a set-aside declaration's anonymous records can remain as orphan types in the module (not named by any accepted item; the sweep ignores them); (2) trust.ts catch-all not touched (filed T-CHK-41).
- Open: filed T-CHK-40 (call-flows relation wraps survive the all-reads sweep: census found lines 101, 143, 146, 147, 148 at de712c1f), T-CHK-41 (a59228c8). The census covered the 28 named wraps, not all 180.
- Next: reviewer rebases on main, re-runs the exhaustive gate once.

### 2026-10-10T18:15Z · reviewer-chk13 · review → done
- Verdict: approved after fixes. Diff read against Deliverables, Out of scope and Pitfalls; no tracker edit on the branch; touches amended by plan commits 45b1a2f3 and d7457bad (V8), `check-plan` clean.
- Narrowness of the catch (probe): `collectTypeDecls`, `serviceTable` and the trust analysis catch `CheckerPanicError` only. A `TypeError` thrown by an adapter query at the first declaration collected, and at EVERY read of the trust analysis (11 `certain`-wrapped queries, over all modules and over two, up to 400 reads each), comes out as thrown (`panic-survivors.test.ts`); widening the catch at any of the four sites fails a named test.
- **Defect found and fixed in-task (trust-analysis fallback was not the widest reading).** A unit whose scan met a contained panic got `writes` and `universal`, which only matter for UNMODELLED code. For the readers step (`refusals`, step 2) the unit's `refs` stayed partial, so a modelled reader of a tainted unit lost its `TSL-E217` and was ACCEPTED (`module-statements`: `readDV`, panic at the scan's `symbolAt` of `DV`). Fixed: `Summary.unreadable`; an unreadable unit is a reader of the first tainted unit. Test: for every read of each wrapped query a panic never removes a refusal of a declaration of the program; mutations (fix reverted, fallback narrowed, any-error swallowed at four sites, import edge not opened) each fail a named test; one survivor, the `universal = true` of the re-export chain read (`moduleUnits`), is not reached by this fixture.
- **A written proof was wrong.** `expr.ts:1431` ("a host constant has no initializer in a declaration file") falls to `export const KEYLIT2 = "n"` in a package `.d.ts` (valid without `declare`): with the source-file read lost the key lowered with the host's value (`hostKey2` extracted instead of `TSL-E214`). Now a fixture (`panic-packages/rest`), a `SURVIVORS` fixture entry and a `NAMED_KILLS` entry (dies by name). Of four proofs challenged with counter-fixtures (`call-flows.ts:185` generic and overloaded callees; `types.ts:998` enum, literal union, optional, branded; `types.ts:1004` nested/optional intersections; `expr.ts:1431`) one fell; the six unchallenged proofs are added to T-CHK-40 (plan commit 242c7066), which also owns the census over the other wraps (28 of about 180 were run here).
- Named kills: all 12 re-verified by a one-line `certain(() => X)` -> `(X)` mutation each (fails by site name), plus the new 13th. Adapter: `effect.ts` canonicalSymbol uncontained (libCall -> extCall) fails `namedSucceed`; M4b fails the `ports2` case. Control: on main's `src` the new `panic-survivors.test.ts` and the sweep fail wholesale (the extraction throws).
- T-CHK-38: the port guard is delivered here; amended to test-only (plan commit 242c7066). T-CHK-40/41 filed by the implementer are sound. Not filed: orphan anonymous types left by a set-aside declaration (not reproduced: no new item in 3 set-aside cases of `panic-collect`); the mono handle-keying pin has no cheap discriminating test (needs a handle-aliasing seam in `project.ts`).
- Gates on the rebased tree (main `dcc130d5` + plan commit 242c7066): five `gen-*.mjs --check` exit 0; `typecheck:packages`, `check-front-hygiene`, `check-plan` exit 0; census `qadi.json` byte-identical to the same run on a clean main worktree (cmp); full `pnpm check` exit 0 with exactly 3 KNOWN-FAILURE evaluate-decision lines, no timeout (18 min, load 7 to 23, the exhaustive run alongside).
- Exhaustive gate (re-run by the reviewer; the implementer's single-process run had died with "context canceled" and mine died twice the same way, at about 23 and 65 minutes, killed from outside, no failure in the log): sharded by adapter query (36 shards, `PANIC_QUERIES`, `PANIC_SAMPLES=100000 PANIC_FIXTURES=panic,panic-packages`, branch HEAD `55ad65db`): every sweep test of every shard passed (the only failing test per shard is the "every contained read is reached" scan, which cannot hold under a restricted `PANIC_FIXTURES`: the header now says `PANIC_STATIC=0`). Wall 2067 s (34.5 min), load average 3.5 to 12.6 (other agents' suites). Recorded in the `lower-panic.test.ts` header.
