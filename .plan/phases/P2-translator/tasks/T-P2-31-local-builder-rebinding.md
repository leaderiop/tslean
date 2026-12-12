---
id: T-P2-31
title: "Accept local builders: emit `push`/`unshift`/`pop`/`shift`/`splice`, `Map#set/delete/clear`, `Set#add/delete/clear` on an owned, non-escaping local as a rebinding, narrowing TSL-E313, and re-port the groupByHead theorems"
phase: P2
lane: translate
status: review
owner: wf54-impl-T-P2-31
claimed_at: 2026-12-12T13:07:32Z
size: M
priority: normal
depends_on: [T-P0-47, T-P3-02, T-P2-11k, T-P2-11m]
human_gate: null
touches:
  - "packages/translate/src/**"
  - "packages/translate/test/local-builder-rebinding.test.ts"
  - "packages/translate/test/fixtures/local-builder-rebinding/**"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/loops.test.ts"
  - "packages/translate/test/fresh-shapes.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/test/receiver-mutation.test.ts"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
  - "proof/TsLeanProofs/GroupByHead.lean"
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-31.md"
  - ".reports/tsl/drt/pr.json"
  - "packages/front/src/lower/module.ts"
  - "packages/front/test/ownership-corpus.test.ts"
  - "packages/front/test/ownership-integration.test.ts"
  - "packages/front/test/value-sources.test.ts"
  - "fixtures/ownership/negative/E313-local-builder-vanishes.ts"
  - "fixtures/ownership/negative/E300-mutate-after-escape.ts"
  - "fixtures/ownership/positive/r-escape-rebuild.ts"
  - "fixtures/ownership/positive/r-receivermutation-fresh.ts"
  - "spec/components/007-ownership-tier1.md"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - "packages/cli/test/verify.test.ts"
  - ".reports/tsl/verify/report.json"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-S2, TSL-E3]
adrs: [ADR-EL-012]
evidence: []
ccr: CCR-EL-302
---

# T-P2-31 — Thread local builder mutation as a rebinding

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** T-P0-47 (the refusal this task narrows), T-P3-02 (ownership classification of locals), [T-P2-11k](T-P2-11k-proof-port-k.md) (the GroupByHead theorem table and the historical divergence evidence), [T-P2-11m](T-P2-11m-proof-port-m.md) (the same evidence for `field-path-project#groupByHead`)

## Goal

T-P0-47 refuses every declaration that calls a receiver-mutating built-in on anything but a fresh temporary (TSL-E313), because the value semantics has no in-place update. The accumulate-then-return builder (`const groups = new Map(); for (…) groups.set(k, v); return groups`, `const out = []; out.push(x); return out`) is the shape spec 007 §2/§3 admits (owned, non-escaping local moved out at the return). Emit it as a rebinding (`let mut groups := …; groups := JsMap.setM groups k v`, loop state carrying the builder), so the declaration extracts and means what the TypeScript means.

## Deliverables

- the translator threads a receiver-mutating call on an OWNED, NON-ESCAPING local (T-P3-02's classification, wired for this) as `x := f x …` with `mut` loop state and the element-of-a-map case (`existing.push(rest)` where `existing` came from `groups.get`, which aliases the stored array: needs the write-back `groups := groups.set h (existing ++ [rest])`, or stays refused);
- `TSL-E313` narrows accordingly (spec 007 §4a, spec 008 row); every remaining shape stays refused, tests for both directions, a Node-derived `#guard` for `groupByHead [[a,x],[b,y],[a,z]]`;
- all 9 legacy theorems of `proof/Proof/GroupByHead.lean` (table in `.plan/reports/P2-proof-port/T-P2-11k.md`) re-ported over the emitted `group-by-head#groupByHead` in `proof/TsLeanProofs/GroupByHead.lean` once it extracts (counterpart, or obsolete with reason and witness; report `.plan/reports/P2-proof-port/T-P2-31.md`), and `field-path-project#groupByHead` with them (T-P2-28 then continues);
- supersedes the follow-up T-P2-11k filed as `T-P2-23-local-builder-mutation-dropped` (id collision with main's T-P2-23, the JSON re-run; dropped at the T-P2-11k merge, option (a) of that file is this task).

## Acceptance criteria

- [x] `groupByHead` extracts and its emitted Lean returns the grouped map (`#guard` against the Node value); a local builder that escapes or is aliased stays TSL-E313 — `npx vitest run packages/translate/test/local-builder-rebinding.test.ts` exit 0, 7 tests (11 builders extracted and `#guard`ed against Node, 40+ guards; 24 refused shapes each exactly `TSL-E313` (20 + the 4 second-holder fixtures of the 2026-12-12 review fix); control guard fails); `fixtures/golden/tsir/manifest.json`: `group-by-head#groupByHead`, `field-path-project#groupByHead` no longer refused
- [x] every legacy theorem of `proof/Proof/GroupByHead.lean` is listed in `.plan/reports/P2-proof-port/T-P2-31.md` (counterpart or obsolete with witness) — 9/9 ported (counterparts in `proof/TsLeanProofs/GroupByHead.lean`, 18 theorems; `FieldPathProject` +4), 0 obsolete
- [x] `pnpm check`, `lake build TsLeanCorpus TsLeanProofs`, `check-lean-axioms` (three libraries) exit 0 — `pnpm check`: deferred to §9 step 5; `lake build TsLeanCorpus` exit 0 (76 jobs), `lake build TsLeanProofs` exit 0 (89 jobs); `node scripts/check-lean-axioms.mjs TsLean|TsLeanCorpus|TsLeanProofs`: clean ×3; check-steps 75/76 exit 0
- [x] `.reports/tsl/drt/pr.json` re-pinned in this change, after the other generators it runs (TSIR goldens → Lean corpus → digest) (EL-COMP-009 §8.6, T-P4-14): `pnpm ts-lean drt --profile pr --out .tmp/drt-repin`, copy only `pr.json`; check-step 80 (`node -e 'import("./scripts/check-steps/80-drt-pr.mjs").then(async m=>process.exit(await m.run()))'`) → exit 0 with `0 stale module(s)`, and `pnpm vitest run packages/cli/test/drt-gate.test.ts` ("the committed pin is fresh") → exit 0; every rise and every changed per-declaration count of the re-pin is justified in the handoff — `pnpm ts-lean drt --profile pr --out .tmp/drt-repin` PASS (22604 cases), `pr.json` copied; check-step 80 exit 0, "117 declaration(s) held …, 0 rise(s), 0 stale module(s), 0 unpinned"; `packages/cli/test/drt-gate.test.ts` exit 0 (44 tests, in the cli suite 879/879); changes justified in the handoff

## Pitfalls

- Never special-case `group-by-head`; the same drop happens for every receiver-mutating call on a local.
- `existing.push(rest)` mutates an array stored in the map: the update must reach the map.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-30T08:54Z · wf13-hygiene · todo (plan amendment, PROTOCOL §6.3)
- Scope: `.reports/tsl/drt/pr.json` added to `touches`, and one acceptance criterion (the re-pin). Reason: T-P4-14 pin freshness: re-pin after changing corpus TSIR. Since T-P4-14 (EL-COMP-009 revision 1.12 §8.6, CCR-EL-251) `ts-lean drt --pin` (check-step 80) and the drt-gate freshness test fail on a pin whose `modules` (`{path, tsirHash}`) differ from the run's; this task changes corpus TSIR (its `touches` include the TSIR goldens or a new corpus module), so it re-pins in the same change.
- `pr.json` is not a D-11 regenerated artifact (D-11 lists it as excluded; T-P4-14 decision (3) keeps it outside the closed class), so it is listed here and concurrent re-pinning tasks do not run together (§3.4). No ordering edge is added: V8 binds `.tasks` pairs only. On a rebase onto a `main` that re-pinned, regenerate the pin on the rebased tree; never merge it by hand.

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/translate/test/**` → `packages/translate/test/local-builder-rebinding.test.ts`, `packages/translate/test/fixtures/local-builder-rebinding/**`, `packages/translate/test/expr.test.ts`, `packages/translate/test/stmt.test.ts`, `packages/translate/test/loops.test.ts`

### 2026-12-12T16:10Z · wf54-impl-T-P2-31 · in-progress → review
- Did: front end (`packages/front/src/lower/receiver-mutation.ts`): `admittedLocalBuilders` admits a `push`/`unshift`/`pop`/`shift`/`Map#set`/`delete`/`clear`/`Set#add`/`delete`/`clear` STATEMENT on an owned, non-escaping local (declared in the function body by a fresh-storage initialiser, never assigned, otherwise only read: field/index base, value/fresh/part read call with no callback argument, array spread item, `for…of` it does not update, `return`; any bare use, closure occurrence, `finally` update, lambda/genBlock frame rejects it), and `findReceiverMutations` skips those calls; `desugarMapWriteBacks` rewrites the get-then-push idiom (`const e = m.get(k); … e.push(r)`) as `m.set(k, [...e, r])` under path conditions (fresh-valued `new Map()` builder with a source `set`, primitive never-assigned key, `e` only tested against `undefined` and written back, at most one write-back per path and none after a map write, none in a loop/switch/try), built through `lowerOpaqueCall` at a `synthesized` site (`module.ts`; the function's externals are collected from the rewritten body). Translator (`packages/translate/src/builders.ts`, new; `scope.ts`, `funs.ts`, `expr.ts`, `program.ts`): `localBuilderRebindings` marks the admitted calls, `rebindStatements` turns them into `assign`s of the local (so `let mut`, loop and try state apply), `emitRebinding` emits the `REBINDINGS` row (`TsLean.Array.concat`, `List.dropLast`/`tail`, `JsMap.set(M)`/`delete(M)`/`empty`, `JsSet.add(M)`/`delete(M)`/`empty`; `M` over number keys); any other receiver-mutating call on a bare local is `TSL-E500` (never a dropped update); a rebound call declares no Lean `opaque`. Spec: EL-COMP-007 §4a *The owned local builder* (rev 1.21), EL-COMP-008 `TSL-E313` row (rev 1.73), `spec/README.md` 1.301, CCR-EL-302 (reserved on `main` fbd2099bd under the lock). Proofs: `proof/TsLeanProofs/GroupByHead.lean` (18 theorems: `groupByHead_eq` emitted = `foldl step`, the 9 legacy counterparts, two Node witnesses), `FieldPathProject.lean` (+4, `groupByHead_eq_app` by `rfl`); report `.plan/reports/P2-proof-port/T-P2-31.md`. Tests: `local-builder-rebinding.test.ts` + fixture (new), front `receiver-mutation`, `ownership-corpus`, `ownership-integration`, `value-sources`; translate `fresh-shapes` (the 8 fresh local builders now extract and are `#guard`ed against Node), `sourcemap` totals; cli `verify` (the 6 `MapGetSpec` theorems); ownership corpus fixtures (`E313-local-builder-vanishes.ts` is now the ALIASED builder, the old shape moved to `r-receivermutation-fresh.ts#groupByHead`; comments of `E300-mutate-after-escape.ts`, `r-escape-rebuild.ts`).
- Acceptance: `npx vitest run packages/front` exit 0, 129 files / 7968 tests; `npx vitest run packages/translate` exit 0, 171 / 3170; `npx vitest run packages/cli` exit 0, 31 / 879; `npx vitest run tests/vitest-projects.test.ts packages/translate/test/local-builder-rebinding.test.ts` exit 0, 14; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (675 valid; tracker-stale warning only, no tracker edit on the branch); `node spec/scripts/check-registries.mjs && check-links && check-ccr` exit 0 (297 registered, 297 cited); generators `gen-tsir-goldens --check` / `gen-corpus-lean --check` byte-identical; check-steps run one at a time, each exit 0: 10, 11, 12, 13, 14, 71-census-freshness, 71-tsir-determinism, 72, 73, 74, 75, 76, 77, 78, 79, 80-drt-pr, 80-lake-oracle, 83 (after the fix in d2f9536ad), 84, 85, 88, 90; `lake build TsLeanCorpus TsLeanProofs` exit 0; `check-lean-axioms` ×3 clean; `pnpm check`: deferred to §9 step 5.
- Tree: d2f9536ad tree abc70fa38c7140a77b752d3912c99606ea70e86b (before this entry); base `main` fbd2099bd.
- Baseline-only: yes (no failure outside the documented baseline; none seen).
- Probes (implementer mutations; killing test in `local-builder-rebinding.test.ts` "the owned, non-escaping builders extract …" unless named): `finally` guard removed → killed (pushedInFinally); bare-use guard removed → killed (aliased/stored); fresh-initialiser guard removed → killed (fromParameter; it survived before that fixture existed); live-iteration guard removed → killed (liveIteration); callback-argument guard removed → killed (handedToCallback; found as a real hole while probing: `out.map((x, i, arr) => arr)` held the builder); frame check removed → killed (readByClosure); root-frame requirement → killed (insideLambda); read-kind restriction → killed (viewThenPush); assign guard removed → killed (fresh-shapes "every reassigned-local … refused"); write-back `written||pushed` (and each half) → killed (pushedTwice, pushedAfterSet); fresh `set` values → killed (pushedShared); `sets === 0` → killed (pushedWithoutSet); key-assigned → killed (keyReassigned); loop/switch/try → killed (pushedInLoop); other uses of the entry → killed (entryReadAfter); translator `refuseDroppedLocalWrite` → killed ("… refused by the translator, never dropped"); `program.ts` external-use skip → killed (3 tests); `unshift` row argument order → killed (emission + Node guard). Survivors removed as unreachable: the lambda-capture guard (every capture occurrence is in the lambda's own frame, so the frame check rejects it) and the raw external-edge skip (the front's thrown-type analysis already gives such a function a thrown type, so the error-type reach it fed was unchanged; `gen-corpus-lean --check` identical).
- Regenerated artifacts: changed. TSIR goldens (`apps__group-by-head`, `apps__field-path-project`, manifest: both `groupByHead` extracted; `iterative-role-names#flattenAll` TSL-E313 → TSL-E217, its own `keys.add` is now an admitted Set builder but it calls the still-refused `flattenPermissions`), Lean corpus (`GroupByHead.lean` gains `groupByHead`, new `GroupByHead/Oracle.lean`, `FieldPathProject.lean` gains `groupByHead`, `External.lean` gains `ext_es_Map_prototype_get_f5d10786`). Digest claims part vs `main`: summary extracted/translated/built 311 → 313, extractionRefused 64 → 62, theorems/proven 675 → 697, declarationsWithProvenTheorems 165 → 167, theoremsAboutNoDeclaration 127 → 139, theoremsWithExternalHypotheses 0 → 6; assumptions register gains `h:TsLeanProofs.GroupByHead.MapGetSpec: external-hypothesis`; the 22 new theorems PROVEN; TSL-C3 66.87 %. Census `qadi.json` (step 71): 65 → 67 extracted at qadi a3ac039a (`FieldLattice.ts#mergeUnion`, a local `Set` builder; `FieldPath.ts#groupByHead`), TSL-E313 8 → 5, one TSL-E313 → TSL-E217 (`Role.ts`, as `flattenAll`). Generality census unchanged (step 88 exit 0).
- DRT re-pin (`pr.json`): functions 116 → 117 (new `group-by-head#groupByHead`, 200 cases, 58 ok, 0 divergences, 142 `none:external`); totals cases 22404 → 22604, agree 20165 → 20223, ok 19979 → 20037, outOfModel 2239 → 2381 (all of the +142 are `group-by-head#groupByHead`'s `none:external`: the oracle's `Map.prototype.get` is the opaque corpus external, which the oracle cannot run, so every input that reaches a `get` — every input with a non-empty tail — is outside the model; the 58 in-model cases are the inputs whose tails are all empty); one new warning for that ratio (71 %); `field-path-project#groupByHead` is not exported (not run); the other tsirHash changes are the two modules' goldens. No rise of any previously pinned declaration.
- Flakes: `packages/front/test/scale-sweep.test.ts` "10,000 interfaces … within 20 s" failed once at load 56 (24.1 s), passed alone at load 22.66 (§11.10); none other.
- Evidence: `.plan/reports/P2-proof-port/T-P2-31.md`, `.reports/tsl/drt/pr.json`, `.reports/tsl/verify/report.json`, `packages/cli/test/golden/corpus.report.digest.json`, `.reports/tsl/census/qadi.json`; commits 48b726ad2..d2f9536ad.
- Deviations: (1) the translator does not read T-P3-02's `fn.ownership` classification: `escapingLocals` lists `groups` (its interior escapes through the `get` read), so the admission is the front end's own syntactic one (`admittedLocalBuilders`), shared by the lowering and the translator (`localBuilderRebindings` recomputes it on the TSIR; the two member tables are pinned equal by a test), and the ownership passes still run on the rewritten body; (2) `splice` is not rebound (no Lean model of its clamping; adding one is a `lean/TsLean` change outside this task) and stays TSL-E313, so the title's `splice` is not delivered; (3) the map write-back is a front-end TSIR rewrite (the passes then see the `set` it is), not a translator emission, and is limited to the shapes listed in spec 007 §4a; (4) `Map.prototype.get` stays an opaque external: the proofs take the named hypothesis `MapGetSpec` (satisfiable, `mapGetSpec_satisfiable`) and the `#guard`s implement it by `JsMap.get` in the probe; `groupByHead_nil`/`drops_empty` need none. A follow-up that interprets `Map#get` (as T-P2-26 did for `Number.is*`) would delete the hypothesis; (5) builders declared in a lambda or generator block are not admitted (stay TSL-E313; `insideLambda`); (6) a CCR (CCR-EL-302) was reserved after the claim, in a plan commit on `main` under the lock, because the Deliverables require the spec 007 §4a / spec 008 narrowing and `ccr` was `null`; (7) `touches` amended (§6.3; §3.4 checked against the claimed tasks T-P2-64, T-P2-120: no overlap; T-P0-79 is blocked): `packages/front/src/lower/module.ts`, `packages/front/test/{ownership-corpus,ownership-integration,value-sources}.test.ts`, `fixtures/ownership/{negative/E313-local-builder-vanishes,negative/E300-mutate-after-escape,positive/r-escape-rebuild,positive/r-receivermutation-fresh}.ts`, `spec/components/007-ownership-tier1.md`, `spec/components/008-tsl-diagnostics.md`, `spec/README.md`, `packages/cli/test/golden/corpus.report.digest.json`, `packages/cli/test/verify.test.ts`, `.reports/tsl/verify/report.json`, `.reports/tsl/census/qadi.json`, `packages/translate/test/{fresh-shapes,sourcemap}.test.ts`; `vitest.config.ts` SPAWNING_TESTS membership only (no entry, `tests/vitest-projects.test.ts` exit 0).
- Open: no task filed. Candidates: interpret `Map#get` (drop `MapGetSpec`); `splice` model; builders in lambda bodies.
- Next: reviewer: rebase onto `main` and regenerate (goldens → corpus → digest → DRT pin → qadi census) if `main` moved any of them; T-P0-79 (blocked on this task) can be unblocked; T-P2-28 continues from `field-path-project#groupByHead`.

### 2026-12-12T15:10Z · wf54-rev-T-P2-31 · review → in-progress (changes requested)
- Reviewed: branch head c8c97be74 on base `main` fbd2099bd (main has not moved). §9 step 1: tracker diff empty; diff inside `touches` (vitest.config.ts is a `SPAWNING_TESTS` membership-only hunk); `node scripts/check-plan.mjs` exit 0 (675 valid, tracker-stale warning only). Step 2 (partial, stopped at the bounce): `npx vitest run packages/translate/test/local-builder-rebinding.test.ts` exit 0, 7/7. Step 3: throwaway probes at the public interface (`extractTypeValid` + `translate` on an ad-hoc module, gitignored `.tmp/probe/input.ts` in the worktree) found a silent wrong translation, so steps 4-5 were not run.
- Findings (blocking first):
  - [ ] **Soundness: the map write-back is applied while another name holds the stored array.** `desugarMapWriteBacks` rewrites `e.push(r)` as `m.set(k, [...e, r])`, which replaces the entry by a NEW array; JavaScript mutates the stored array, which every other holder sees. `mapOk`'s "values read only by such initialisers" counts EVERY `const x = m.get(k)` as an initialiser, including those whose local fails `usesOk` (returned, read later, assigned elsewhere), and it ignores the bare-`m` iteration `for (const entry of m)` (which `admittedLocalBuilders` admits as a read), so the stored array can have another holder. Probes, all `extracted` and emitted, each diverging from Node:
    ```ts
    export const savedByGet = (k: string): number[] | undefined => {
      const m = new Map<string, number[]>(); m.set(k, [1])
      const saved = m.get(k); const e = m.get(k)
      if (e === undefined) m.set(k, [0]); else e.push(2)
      return saved }                      // Node [1, 2]; emitted Lean (get = JsMap.get) some [1]
    export const savedByGetLen = (k: string): number => {
      const m = new Map<string, number[]>(); m.set(k, [1])
      const saved = m.get(k); const e = m.get(k)
      if (e !== undefined) e.push(2)
      return saved === undefined ? -1 : saved.length }   // Node 2; Lean 1
    export const savedByIteration2 = (k: string): number[] => {
      const m = new Map<string, number[]>(); m.set(k, [1])
      let saved: number[] = []
      for (const entry of m) saved = entry[1]
      const e = m.get(k)
      if (e === undefined) m.set(k, [0]); else e.push(2)
      return saved }                      // Node [1, 2]; Lean [1] (no external involved: `saved := entry.2`)
    ```
    Fix: admit the write-back only when NO value of `m` can reach another name: every `m.get` of the body must be the initialiser of a local that itself passes `usesOk` (tested against `undefined` / written back only), and any iteration of `m` (`for…of m`, `forEach`, `entries`/`values`, spread) and any other value-returning read rejects the map (or prove the holder dead at the push, which is harder). Add these three as `REFUSED_E313` fixtures (each must stay TSL-E313) and the mutation of the new guard → killing test. Fix spec 007 §4a's sentence "(so no other name holds a stored array)", which is false as written: fresh `set` values alone do not guarantee it; state the get/iteration condition.
  - [ ] Re-check the regenerated artifacts after the fix (TSIR goldens → Lean corpus → digest → DRT pin → qadi census): `groupByHead` (both copies) and qadi's `FieldLattice.ts#mergeUnion` / `FieldPath.ts#groupByHead` must still extract, or the handoff must say why not.
  - [ ] (non-blocking, §6 step 5) The handoff lists three open candidates (interpret `Map#get` to drop `MapGetSpec`; a `splice` model; builders in lambda bodies) and the title's `splice` is not delivered, but no follow-up is filed: file them (plan commit on `main` under the lock), or state in the task file that they are out of scope, so the title's `splice` and the 6 external-hypothesis theorems have an owner.
- Mutations: none run (bounced at the probe stage; the next review runs §9 steps 1-4 on the new diff, the finding-specific probes above, then the pre-merge gate).
- baseline-only: n/a (no full or pre-merge gate run).

### 2026-12-12T16:55Z · wf54-impl-T-P2-31 · in-progress → review
- Fixed (findings of wf54-rev-T-P2-31, 2026-12-12T15:10Z):
  - [x] **Soundness (blocking): the map write-back with another holder of the stored array.** `desugarMapWriteBacks`/`mapOk` (`packages/front/src/lower/receiver-mutation.ts`): an `m.get` is accepted only when it is the initialiser of a local that itself passes `usesOk` (tested against `undefined`, written back at least once); a `get` kept in any other local (`const saved = m.get(k)`, returned or read later) rejects the map. Every other occurrence of `m` must be the receiver of a classified built-in call or the operand of `return m`: a bare `m` anywhere else (`for (const entry of m)`, `[...m]`, passed, bound to a name) rejects the map, and a call on `m` that takes a callback (`m.forEach(f)`) or returns anything but a value (`m.values()`, `entries`) rejects it; a non-catalogued call on `m` now rejects instead of asserting. New `REFUSED_E313` fixtures (each exactly `TSL-E313`, Node values checked: `[1, 2]`, `2`, `[1, 2]`): `savedByGet`, `savedByGetLen`, `savedByIteration2` (the reviewer's three) and `savedByForEach` (`m.forEach(keep)`, the caller's `keep` holds the array). Spec 007 §4a: the false "(so no other name holds a stored array)" replaced by the get/iteration/callback holder condition (same CCR-EL-302 and revision 1.21, not yet merged; its Change History entry names the holder condition). `packages/front/test/ownership-corpus.test.ts`: `E313-local-builder-vanishes.ts` kept-mode codes back to `main`'s `["TSL-E300", "TSL-E307"]` (`const view = groups` is a second holder, so the write-back is no longer applied there and the ownership passes see `e.push` again), with a comment.
  - [x] **Regenerated artifacts re-checked:** `gen-tsir-goldens --check` (52 byte-identical) and `gen-corpus-lean --check` (147 byte-identical) exit 0, so the digest, `report.json` and the DRT pin (whose inputs are the goldens and the corpus) are unchanged; `group-by-head#groupByHead` and `field-path-project#groupByHead` still extract (goldens byte-identical; `receiver-mutation.test.ts` "both copies of groupByHead extract" passes); check-step 71-census-freshness exit 0, `qadi.json` fresh at 67/986 extracted (`FieldLattice.ts#mergeUnion` and `FieldPath.ts#groupByHead` still extracted, absent from the refusals); check-step 88 exit 0.
  - [x] **Open candidates filed** (§6 step 5, plan commit c27e8c3e5 on `main` under the lock, `--check-trackers` exit 0): T-P2-138 (interpret `Map#get`, drop `MapGetSpec` and the 6 external-hypothesis theorems' hypothesis), T-P2-139 (`splice` rebinding with a Lean model of its clamping: the title's `splice`), T-P2-140 (builders in lambda bodies); each `depends_on: [T-P2-31]`.
- Commands (all in the worktree, base `main` fbd2099bd; `main` has since moved by plan commits only): `npx vitest run packages/front` exit 0, 129 files / 7968 tests (first run: 1 failure, the `ownership-corpus` expectation above, fixed and re-run); `npx vitest run packages/translate` exit 0, 171 / 3170; `npx vitest run packages/cli` exit 0, 31 / 879; `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` exit 0 (675 valid, tracker-stale warning only); `node spec/scripts/check-registries.mjs && check-links && check-ccr` exit 0 (297 registered, 297 cited); check-steps one module at a time, each exit 0: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 88-census-generality-fresh (75/76/77/80 not re-run: their inputs, the goldens and corpus, are byte-identical); `pnpm check`: deferred to §9 step 5.
- Mutations of the fix → killing test (`local-builder-rebinding.test.ts` "the owned, non-escaping builders extract; every other receiver stays TSL-E313"): `get` initialisers not filtered by `usesOk` → killed (`savedByGet` extracted); bare-occurrence walk disabled → killed (`savedByIteration2` extracted); `return m` not allowed → killed (`groupByHead`, `groupByParity` refused); call receivers not allowed → killed (same). Survivors, equivalent on every reachable input: the callback guard (`m.forEach(f)`: `admittedLocalBuilders` already rejects `m` because `isReceiverRead` refuses a callback-taking call, so `m`'s own `set` stays `TSL-E313` and the declaration is refused with or without the rewrite; `savedByForEach` pins that outcome); the non-catalogued-call fallback (every `libCall`/`extCall` whose receiver is a `Map` local carries an `es/Map` id that `builtinRef` resolves; it replaces a non-null assertion); the `usesOk` memo (pure caching). Load during the runs 11-82 (1-min).
- Tree: 1f8d47e83 tree 2d6485ea935a42e43614dffd83e8680852dddb01 (before this entry).
- Baseline-only: n/a (no full check by the implementer, §7).
- Next: reviewer: §9 steps 1-4 on the new diff (c8c97be74..HEAD), the finding probes, then the pre-merge gate; rebase onto `main` (plan commits only since fbd2099bd, plus whatever lands) and R4.
