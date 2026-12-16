---
id: T-P2-143
title: "A read of a Record-sourced TSIR map (`m[k]`, `m.k`, `m?.[k]`) is emitted as ill-typed Lean, and DRT hands a Record-typed parameter a JS Map: refuse or model the plain-object read"
phase: P2
lane: translate
status: done
owner: wf85-impl-T-P2-143
claimed_at: 2026-12-15T21:53Z
size: M
priority: normal
depends_on: [T-P2-25, T-P0-46]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/tsir/src/value.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/drt/test/record-map-values.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/fixtures/panic/schemas.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-317
---

# T-P2-143 — Reads of a `Record<string, V>` value modelled as a TSIR `map`

## Goal

A TSIR `map` stands for both an ES `Map` and a string-keyed plain object (`Record<string, V>`: the alias declaration since
before T-P0-29, every checker-typed position since T-P2-25). The plain-object reads the front end extracts on it are
emitted as Lean that does not elaborate, and DRT decodes a `map` value to a JS `Map` even where the TypeScript parameter
is a plain object. Make each read either a registered translator refusal at the read (detail naming the plain-object
lookup: an own key or the prototype chain) or a modelled own-property read whose prototype-chain case is a model
failure, never a fabricated `undefined`; and make DRT build the value the parameter's TypeScript type declares (a plain
object for a `Record`) or skip it with a named reason.

## Why

Filed by T-P2-25 (PROTOCOL §6.5), measured on its branch with `extractProgram` + `translate()` over a probe:

- `(m: Record<string, number>, key: string) => m[key] ?? 0` extracts (the alias spelling `m: Lookup` did on `main`
  already) and emits `TsLean.Array.getIndex m key` with `m : TsLean.JsMap TsLean.JsNum`: a type error in Lean.
- `(m: Record<string, number>) => m.foo ?? 0` emits `m.foo` on a `JsMap`: "invalid field".
- `(m: Record<string, number> | undefined, k: string) => m?.[k]` emits `Option.bind m (fun p => TsLean.Array.getIndex p k)`.
- In JavaScript `m["toString"]` on a plain object reads `Object.prototype.toString`; `JsMap.get` would answer `none`,
  so a model of the read must fail there, not answer `undefined`.
- `packages/tsir/src/value.ts` decodes a `map` value to `new Map(...)` for the TS runner: a function that reads
  `m[k]` of a `Record` parameter would see `undefined` for every key.

The failure is loud today (Lean does not elaborate), not a silent wrong translation; no corpus or census module
extracts such a read at T-P2-25's merge (the TSIR goldens, `qadi.json` and the generality census have none).

Other operations on such a value are already refused by the front end: `k in m` (TSL-E201), `m[k] = v` (TSL-E314),
`delete m[k]` (TSL-E214), `for…in` (TSL-E233), `Object.keys/values/entries/hasOwn`, `JSON.stringify`, spread (TSL-E305),
`===` (TSL-E303).

## Acceptance criteria

- [x] the three reads above are refused at the read with a registered code (spec 008 row or trigger, CCR) or emitted as a modelled own-property read; a translator test pins each
- [x] DRT builds a plain object for a `Record`-typed parameter (or names the skip); a test pins it
- [x] the censuses the refusal moves are regenerated in this change (R1/R2): `node scripts/tsl-census.mjs --corpus generality` (check-step 88) and, once T-P0-46 releases it, `node --experimental-strip-types scripts/tsl-census.mjs` for `.reports/tsl/census/qadi.json` (check-step 71); extracted counts and TSL-C3 unchanged
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): full gate: train wf91-train-1, exit 0 with only the baseline failures (3 KNOWN-FAILURE evaluate-decision.differential), baseline-only

## Out of scope

- Mapping `Record<string, V>` itself (T-P2-25). Writes and reflective operations (refused by the front end today).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The reads are index and field emission in `translate/expr.ts`, which is a hub, so it can share with T-P0-76 at cap 2. A translator refusal is a `TRANSLATOR_CODES` row in `refusal.ts`. DRT Map construction is `value.ts` decode plus `drt/arbitrary.ts`, with `tsrunner.ts` when the TS type decides. The globs `translate/src/**` and `drt/src/**` are dropped.

### 2026-12-15T23:55Z · wf85-impl-T-P2-143 · claimed → in-progress → blocked (on T-P0-46: `.reports/tsl/census/qadi.json`)
- Claim: plan commit 8bed0e1ad (CCR-EL-317 reserved; `hub packages/translate/src/expr.ts shared 2/2` beside T-P0-76). Amendments on `main` (§6.3): da0faa52a (+`packages/front/src/lower/expr.ts`, hub shared 1/2: only the front end knows whether `.size` on a TSIR `map` is `Map#size` or a `Record` key `size`), 1541df812 (+`packages/front/test/flag-dependent-types.test.ts`, +`packages/front/test/fixtures/panic/schemas.ts`, +`.reports/tsl/census/generality/**` with its R2 acceptance line; depends_on += T-P0-46, status blocked). Filed 5dbeb987f: **T-P2-158** (TSIR plain-object marker on `map`, DRT plain-object value, modelled own-property read); T-P6-46 depends_on += T-P2-158.
- Found: TSIR erases `Record<string, V>` vs `Map<string, V>` (`types.ts` maps both to `{ k: "map" }`; `TsirParam`/`DrtFunction` carry no TS type), so the translator alone cannot tell them apart. Worse than the filed symptom: `m.size` on a `Record<string, number>` (flag `noUncheckedIndexedAccess` off: type `number`) lowered to the same TSIR as `Map#size` and elaborated as `TsLean.JsMap.size` (entry count) where JavaScript reads the key `"size"`: silently wrong, and DRT (which hands a `map` parameter a JS `Map`) agreed (probe `.tmp/probe2`, and the hazard row of `record-map-values.test.ts`).
- Did: (1) front `refusePlainObjectRead` (`packages/front/src/lower/expr.ts`, called from `lowerPropertyAccess` and `lowerElementAccess`): a read on a receiver whose TSIR type is a `map` (aliases followed, through an option) is refused `TSL-E214` at the read unless its resolved origin is a built-in instance member (`Map#size`); detail names the read (`[…]`, `?.[…]`, `.k`, `?.k`), the own key / prototype chain, and the `Map` model. (2) translator backstop (`packages/translate/src/expr.ts`, local `mapReceiver`, new import line only): `index` on a `map` and `field` other than `size` refused `TSL-E500` (reachable from hand-built TSIR only). (3) `value.ts`: comment at the `map` decode (no behaviour change). (4) spec 008 rev 1.80 (`TSL-E214` and `TSL-E500` trigger text, no new code), spec/README rev 1.312, CCR-EL-317. (5) Tests: `packages/translate/test/record-map-reads.test.ts` (7 tests: the refused reads, flag on and off, with Node's own answers; the kept Map members translate; the hand-built TSIR backstop), `packages/drt/test/record-map-values.test.ts` (4 tests: `map` parameters are generated/decoded as a JS `Map`; the skip is named at the source, TSL-E214; a pass-through and a field of a fresh record agree under the stand-in through the real TS runner; the `size` hazard). (6) `flag-dependent-types.test.ts`: `mapNeedsValue`/`mapOption` move from the T-P6-27 matrix to a TSL-E214 row (flag off, on, omitted); `fixtures/panic/schemas.ts#useNested` returns `n.inner` instead of reading `n.inner["a"]`, so `lower-panic.test.ts`'s `types.ts:882` anchor (held by T-P6-15, not edited) still reaches an extracted declaration.
- Acceptance:
  - [x] the three reads (and `m?.k`, `m.size`, alias and nested spellings) are refused at the read with a registered code: `npx vitest run packages/translate/test/record-map-reads.test.ts` → 7 passed.
  - [x] DRT: the skip is named (front `TSL-E214`; no declaration that reads a `Record` parameter reaches the oracle or Node); a `Record` parameter stays a JS `Map` stand-in, unobservable by every admitted use, pinned; the plain-object value is T-P2-158: `npx vitest run packages/drt/test/record-map-values.test.ts` → 4 passed. Deviation for the reviewer: the criterion's first alternative (build a plain object) needs a TSIR marker (schema change, §7 exception (a)); taken as "names the skip", recorded here and filed as T-P2-158.
  - [ ] censuses: generality regenerated (`node scripts/tsl-census.mjs --corpus generality` → exit 0; `--check` → exit 0, so deterministic; delta: tempo `escapeTokens` refused `TSL-E214` before its `TSL-E246`, refusal-code order only, extracted counts and TSL-C3 unchanged). qadi NOT regenerated: check-step 71 reports `Resource.ts` stale (`resourceIdOf`, already refused `TSL-E213`, now also `TSL-E214` at `resource?.["id"]`; 71/986 extracted unchanged), and `.reports/tsl/census/qadi.json` is T-P0-46's exclusively (D-14). **Blocked** until T-P0-46 is `done`.
  - [ ] `pnpm check` exits 0: deferred to §9 step 5.
- Pre-review gate (before the two test files were amended; load 30-70): `npx vitest run packages/tsir` 2068 passed; `packages/drt` 407 passed; `packages/translate` 3219 passed; `packages/front` 8535 passed, 4 failed in `flag-dependent-types.test.ts` (3) and `lower-panic.test.ts` (1), both fixed after the amendment: `npx vitest run packages/front/test/flag-dependent-types.test.ts packages/front/test/lower-panic.test.ts` → 369 passed. Steps (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step …`): 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus pass; 71-census-freshness FAILS (qadi, above); 88-census-generality-fresh failed before the regeneration, `--check` passes after it.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 725 tasks valid (warnings only); spec `check-registries` / `check-links` / `check-ccr` exit 0; `npx vitest run tests/vitest-projects.test.ts` passed (the DRT test imports `arbitrary.ts`/`tsrunner.ts` directly, so it needs no `SPAWNING_TESTS` entry). `--touches-diff` is not implemented yet: `git diff --name-only main...HEAD` compared by hand with `main`'s touches, all inside.
- Implementer mutations (each applied alone, the two new test files run): front property-access call removed → killed (record-map-reads, record-map-values); front element-access call removed → killed; built-in-member keep removed → killed (Map rows refused); option not looked through → killed (`?.` rows); non-map guard inverted → killed; translator field refusal removed → killed (`m.foo`); `size` exception removed → killed; index refusal removed → killed; translator option not looked through → killed; translator alias not followed → killed. Survivor: front `unaliased` removed (alias not followed): equivalent on every front-produced input: the front end inlines a map alias (probe: `type Lookup = Record<…>`, an interface field of it and an index-signature alias each yield an inline `map`, never a `ref`); kept to match `refuseFunctionProperty`.
- Hubs: `hub packages/translate/src/expr.ts: clean` (`git merge-tree --write-tree --name-only tsl/T-P0-76-unknown-constructor-match HEAD` exit 0). `packages/front/src/lower/expr.ts`: no co-holder.
- Open: on unblock (T-P0-46 merged): rebase onto `main` (expected conflicts: the two generality census files, regenerate; the spec/README and spec 008 Change History cells, keep both and renumber this entry), add `.reports/tsl/census/qadi.json` to touches by plan commit, run `node --experimental-strip-types scripts/tsl-census.mjs`, re-run check-step 71 and 88 and the whole front, translate, drt and tsir suites, then `review`.

### 2026-12-16T09:20Z · wf91-impl-T-P2-143 · blocked → in-progress → review
- Unblocked: T-P0-46 and T-P0-77 are `done`, `.reports/tsl/census/qadi.json` is free (no claimed / in-progress / review task lists it). Owner and `claimed_at` kept.
- Plan commits on `main` (§6.3, §5 lock): 4689cafe3 `touches +.reports/tsl/census/qadi.json`; c4b280277 `touches +packages/front/test/unknown-passthrough-params.test.ts` (no active holder).
- Rebase onto `main` (c4b280277): conflicts were the append-only Change History cells only (kept both; this entry renumbered: spec/README revision 1.322, spec 008 revision 1.84, the `TSL-E500` row takes T-P6-50's narrowing plus this task's trigger) and the two regenerated generality census files (took `main`'s side, then re-ran the generator).
- Did: (1) regenerated both censuses on the rebased tree, commit `T-P2-143: regenerate the generality and qadi censuses…`. Generality: `node scripts/tsl-census.mjs --corpus generality` → exit 0; delta: tempo `escapeTokens` refused `TSL-E214` (`<name>` read as a property of a string-keyed plain object) before `TSL-E246`, so the code ranking moves one declaration from E246 to E214 and one tempo flag-reliance row (noUncheckedIndexedAccess 3 → 2); extracted counts and TSL-C3 unchanged. Qadi: `node --experimental-strip-types scripts/tsl-census.mjs` → exit 0, `91/986 declarations extract across 73 modules` (main: `extractedTotal` 91, `refusedTotal` 565, unchanged); delta: `Resource.ts#resourceIdOf` refused `TSL-E214` (at `resource?.["id"]`) instead of `TSL-E213` (E213 66 → 65, E214 18 → 19). (2) The whole front suite found a new interaction with T-P0-46 (merged after my last gate): `unknown-passthrough-params.test.ts` row `attribute` (`(bag: Readonly<Record<string, unknown>>) => bag["k"]`, fixture line 33) expected `TSL-E101` "the object of an element read" and now gets `TSL-E214`: the plain-object read is refused at the read, before the unknown-use pass judges the bag. That is this task's intended refusal (a `Record` read), so the row now pins `TSL-E214` with the message `` `[…]` read as a property of a string-keyed plain object `` (comment names T-P2-143). `unknown-uses.ts`'s "object of an element read" refusal stays reachable for an array or tuple whose shape is not admitted.
- Acceptance:
  - [x] the three reads refused at the read (unchanged code since the previous entry): `npx vitest run packages/translate` → 3243 passed (includes `record-map-reads.test.ts`).
  - [x] DRT names the skip (deviation recorded in the previous entry, plain-object value filed as T-P2-158): `npx vitest run packages/drt` → 407 passed (includes `record-map-values.test.ts`).
  - [x] censuses regenerated in this change: generality (check-step 88) and qadi (check-step 71), above; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → all steps passed; `--step 88-census-generality-fresh` → all steps passed (so the regeneration is deterministic against its `--check`).
  - [ ] `pnpm check` exits 0: deferred to §9 step 5 (train).
- Pre-review gate (rebased tree, load 33-47): `npx vitest run packages/tsir` → 2068 passed; `packages/drt` → 407 passed; `packages/translate` → 3243 passed; `packages/front` → 8630 passed, 1 failed (the `attribute` row above), fixed: `npx vitest run packages/front/test/unknown-passthrough-params.test.ts` → 57 passed. Main moved after that run only by plan files (`git diff --name-only 4689cafe3 main`: 3 `.plan`/`.tasks` paths), so the suite results stand. Steps, one module per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): 71-census-freshness, 88-census-generality-fresh, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each exit 0, "all steps passed".
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 735 tasks valid (25 warnings, none on this task); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 5 registries OK, 261 links OK, 312 registered / 312 cited; `node scripts/check-plan.mjs --touches-diff T-P2-143` → 14 changed paths, all inside its touches on main.
- Implementer mutations: the ten of the previous entry stand (implementation unchanged by the rebase). New for this fix: front element-access `refusePlainObjectRead` call replaced by `undefined` → killed by `unknown-passthrough-params.test.ts` "attribute is refused TSL-E214 at line 33" (1 failed / 57).
- Hubs: `hub packages/translate/src/expr.ts: clean` with co-holder T-P2-140 (`git merge-tree --write-tree --name-only tsl/T-P2-140-builders-in-lambda-bodies HEAD`: the hub auto-merges; the only conflicts are the append-only `spec/README.md` and spec 008 Change History cells, train-resolvable). `packages/front/src/lower/expr.ts`: no active co-holder.
- Open (for the orchestrator, §6.3): T-P6-47 (wf88-impl-T-P6-47) added `.reports/tsl/census/qadi.json` to its touches in 641073298 (08:33), after this task took it in 4689cafe3 (08:15); qadi.json is not a §8 regenerated artifact, so §6.3(c) applied to that amendment. Both branches regenerate it from their own inputs (deterministic, check-step 71): whichever lands second must re-run `node --experimental-strip-types scripts/tsl-census.mjs` after rebasing. Reviewer: the rebase renumbered CCR-EL-317's revisions (spec/README 1.322, spec 008 1.84); T-P2-140 also writes those cells.

### 2026-12-16T10:00Z · wf91-rev-T-P2-143 (reviewer) · review → review (approved (train))
- Verdict: **approved (train)**. Not a solo exception (no §7 (a)/(b) path in the diff, not an exit task, `priority: normal`).
- §9 step 1: diff read against Goal, Acceptance, Out of scope. Front `refusePlainObjectRead` (property and element access, decided by resolved origin, option looked through), translator `TSL-E500` backstop (`index` on a `map`, `field` other than `size`), `value.ts` comment only, spec 008 `TSL-E214`/`TSL-E500` triggers with CCR-EL-317. `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. `node scripts/check-plan.mjs --touches-diff T-P2-143` → 14 paths, all inside its touches on main. Deviations judged: (a) DRT "names the skip" instead of building a plain object: accepted; TSIR erases `Record` vs `Map`, so a plain-object value needs a schema marker (§7 exception (a)); every read that could observe the `Map` stand-in is now refused at the front, and the work is filed as T-P2-158. (b) qadi.json held by both this task (4689cafe3) and T-P6-47 (641073298, later): not this task's defect; `git merge-tree --write-tree --name-only tsl/T-P6-47-imported-class-types HEAD` → exit 0 today; whichever lands second re-runs `node --experimental-strip-types scripts/tsl-census.mjs`. (c) the `attribute` row of `unknown-passthrough-params.test.ts` moving TSL-E101 → TSL-E214 is the intended refusal (a `Record` element read), correct.
- §9 step 2 (acceptance, re-run, load 40-50): `npx vitest run packages/translate/test/record-map-reads.test.ts packages/drt/test/record-map-values.test.ts packages/front/test/flag-dependent-types.test.ts packages/front/test/unknown-passthrough-params.test.ts packages/front/test/lower-panic.test.ts` → 5 files, 445 passed. Censuses: `node scripts/tsl-census.mjs --corpus generality` and `node --experimental-strip-types scripts/tsl-census.mjs` on the rebased tree → exit 0, no diff (deterministic, matches the committed files); delta vs main as the implementer reports (tempo `escapeTokens` E246 → E214; qadi `resourceIdOf` E213 → E214, 91 extracted unchanged, TSL-C3 unchanged).
- §9 step 3 (independent probes): throwaway probe (`extractTypeValid` + `translate`): `const { foo } = m` and a `Record` destructured parameter → TSL-E230 (no bypass); index-signature alias `{ readonly [k: string]: number }` read, `Partial<Record<…>>` read, `m[k]!` → TSL-E214; `Record<number, string>` → TSL-E104; `m.size + 1` on a `Map` → extracted and emitted `JsMap`. Mutations (each alone, `record-map-reads.test.ts`): R2 translator field refusal skipped under `optionalChain` → killed (`m.foo` and `m?.foo`); R3 front detail spells `?.[…]` as `[…]` → killed (2 front rows). Survivors: R1 front `"code" in obj.type` guard removed → survives, equivalent (a refused receiver's type is a Diagnostic, never `k: "map"`, so the next guard returns `undefined`; mirrors `refuseFunctionProperty`); R4 the built-in keep narrowed to `name === "size"` → survives: only `Map#size` exercises the origin keep (a call `m.get(k)` does not go through this read), so a detached `m.get` read would get the plain-object message instead of the detached-method one; refusal outcome unchanged, diagnostic text only (nit, no bounce).
- §9 step 4 (cheap gates, rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → ok; `node scripts/check-plan.mjs` → 736 tasks valid (27 warnings, trackers stale by design on a branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → 5 registries OK, 261 links OK, 313 registered / 313 cited.
- §9 step 5: rebased onto main fe0365177 (after train wf90-train-1 merged T-P2-140 and T-P6-16). Conflicts: the append-only Change History cells only (spec/README.md, spec 008), kept both in merge order; this task's entry renumbered to spec/README revision **1.323** and spec 008 revision **1.85** (T-P2-140 took 1.322 / 1.84). Hub `packages/translate/src/expr.ts`: T-P2-140 is now on main, the hunks auto-merged (no hub conflict). R4: regenerated artifact `.reports/tsl/census/generality/**` re-generated → no change; qadi re-generated → no change. Pre-merge gate on the rebased tree, one module per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <NN>`): 71-census-freshness, 88-census-generality-fresh, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 75-lake-corpus → each "all steps passed". Suites: `npx vitest run packages/drt` → 407 passed; `packages/translate` → 3250 passed; `packages/front` → 8645 passed; `packages/tsir` → 2068 passed (on the first rebase, ff to 843362698; tsir unchanged by fe0365177's commits). Cheap gates re-run green (above).
- `pnpm check` exits 0: not run by the reviewer (merge train §9.1); ticked by the train's full gate.
- baseline-only: n/a (no full run here; the train records it).
- train: ready

### 2026-12-16T11:56Z · wf91-train-1 · review → done
- Train wf91-train-1 (§9.1), carrying T-P2-157 then T-P2-143; boarded at main 7d1044d2d (branch head 314fdd26c). Stack in a detached worktree: T-P2-143 cherry-picked onto T-P2-157 with no stop (no append-only conflict; spec/README revision 1.323 and spec 008 revision 1.85 still free on main).
- R4 on the stack top (bc50a3459): TSIR goldens (check-step 72) and Lean corpus (check-step 74) fresh, no regeneration; digest re-run (`pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json`) → exit 0, verdict pass, TSL-C3 244/320 (76.25 %), no change (`git status` clean). This task's regenerated artifacts: `node scripts/tsl-census.mjs --corpus generality` and `node --experimental-strip-types scripts/tsl-census.mjs` re-run on the stack top (after T-P6-47, which also writes qadi.json, landed on main) → exit 0, no change; no regeneration commit.
- full gate: train wf91-train-1, `pnpm check` on bc50a3459 → exit 0 (`run-check: all steps passed`); vitest 3 failed | 16975 passed of 16978, the 3 failures being the known `tests/differential/evaluate-decision.differential.test.ts` KNOWN-FAILURE baseline; baseline-only. Load 1-min 15-240 during the gate (shared machine).
- Main moved during the gate by plan-only commits (e03f816a2..a5daf5470: two claims, two touches amendments, `.plan/mutation-jobs.json`, both trackers); stack rebased onto a5daf5470 cleanly (no file of this train changed); §9 step 3 rule: `node scripts/check-plan.mjs` exit 0 (736 valid), `run-check --step 10-plan-lint` passed; no check-step reads `.plan/mutation-jobs.json`.
- Flakes: none.
