---
id: T-P2-78
title: "A string literal whose text equals a type alias name is typed as that alias: `mapType` looks the alias up by the reference-site text (`propertyNameOf(at)`), and a literal node's text is its value"
phase: P2
lane: front
status: done
owner: wf37-impl-T-P2-78
claimed_at: 2026-12-02T23:05:49Z
size: S
priority: normal
depends_on: [T-P2-51]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/literal-alias-text.test.ts"
  - "packages/front/test/fixtures/literal-alias-text/**"
  - "packages/translate/test/literal-alias-text.test.ts"
  - ".reports/tsl/census/qadi.json"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-78 — A string literal named like a type alias takes the alias's type

## Goal

The TSIR type of a string literal expression never depends on the type aliases the module declares: `"x"` is a string literal type whether or not the module declares `type x = …`.

## Why

Found by T-P2-51 (wf30-impl-T-P2-51, 2026-12-01) while writing its fixture, reproduced on `main` (`086892bb`):

- `export type x = number` and `export const g = (s: string): boolean => s === "x"`: the literal `"x"` in `g`'s body is `{ "k": "lit", "value": "x", "type": { "k": "num" } }` in TSIR. The emitted Lean happens to be right (`s == JsString.ofUtf16 "x"`: the translator reads the value), but the TSIR type is wrong, and the DRT oracle and the shapes read TSIR types.
- `export type A = { readonly p: string }`, `export type S = { readonly kind: "a" } | { readonly kind: "A" }`, `export const mk = (n: number): S => (n > 0 ? { kind: "a" } : { kind: "A" })`: the `kind` value `"A"` is typed `ref` to `A`'s record, and the translator refuses `mk` with TSL-E512 (`slot at body[0].value.else.then.fields.kind: RecordP-… → …`). Loud here; not shown to be loud everywhere.

Cause (read, not yet proven by a mutation): `mapType` in `packages/front/src/types.ts` (the block after "Alias references resolve through the reference site") takes `propertyNameOf(ctx.adapter, at)` and returns `caches(ctx).aliases.get(referenceName)`. For a string-literal node `at`, `propertyNameOf` returns the literal's text, so any alias of that name matches.

## Read first

- `packages/front/src/types.ts` `mapType`: the `referenceName` lookup and its T-P1-17 fallback (`nodeText`).
- `propertyNameOf` (which node kinds it reads).

## Deliverables

- `packages/front/src/types.ts`: the alias lookup by reference-site text applies only when `at` is a type reference (or the alias declaration's name node), never a literal or another expression node.
- A test with the two probes above: the literal's TSIR type is its literal type, and `mk` translates and agrees with Node in real Lean.

## Instructions

1. Test first (red on `main`): the two probes above.
2. Restrict the lookup; keep the T-P1-17 schema fallback working (`schema-*` tests).
3. `gen-tsir-goldens --check` and `gen-corpus-lean --check` stay byte-identical, or justify every change.

## Acceptance criteria

- [x] the probes are typed by their literal and `mk` agrees with Node in real Lean — `pnpm vitest run packages/front/test/literal-alias-text.test.ts`
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The text lookup exists because some schema-wrapped handles hide their relations (T-P1-17); a fix that drops it for every node breaks the Schema path.

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-51 · created
- Probe: `.tmp/p2/input.ts` in the T-P2-51 worktree (scratch), extraction on the T-P2-51 branch and on `main`'s `types.ts`: same result.

### 2026-12-03T03:05Z · wf37-impl-T-P2-78 · in-progress → review
- Did: `mapType`'s reference-site text lookup (`caches(ctx).aliases.get(referenceName)`) now keys only when `namesAType(adapter, at)`: `at` is a `TypeReference`, or an `Identifier` whose parent is a `TypeAliasDeclaration` or `InterfaceDeclaration` (the only identifier child either declaration has is its name, so no position check is needed). Every literal, every expression and every variable's name is typed by the checker. The text reads themselves (`propertyNameOf` and the T-P1-17 `nodeText` retry) are unchanged and still run first: `lower-panic.test.ts` pins that retry line (census `types.ts:1037`, reached unfaulted by `module-statements/dynkey.ts#KEY`'s `""`), so only the lookup is gated, and no census/sweep table had to change. New test `packages/front/test/literal-alias-text.test.ts` + fixture (5 tests): the two probes of the task (`g`: `"x"` beside `type x = number`; `mk`: tag `"A"` beside record alias `A`), a template literal, a returned literal, a parameter `T`, a declarator initializer `const v = T`, a local `const T = n * 2` (all beside `type T = { q }`), alias references still resolving (`mk.result` is `ref S`), and 34 Node-vs-Lean `#guard` rows in the real Lean compiler. Spawns Lean, so classified in `SPAWNING_TESTS` (membership-only `vitest.config.ts` hunk, §8; `npx vitest run tests/vitest-projects.test.ts packages/front/test/literal-alias-text.test.ts` → 2 files, 12 passed).
- Deviation (for the reviewer): the Deliverable says "a type reference (or the alias declaration's name node)". The instrumented front suite (7575 tests, pre-fix) showed the lookup hit at `TypeReference` (2292×), `Identifier` under `TypeAliasDeclaration` (12) / `InterfaceDeclaration` (4), and `Identifier` under `VariableDeclaration` (42: Schema constants `Pick`, `SA`, `ValueRef`, … named like their alias). I first kept `VariableDeclaration` for the T-P1-17 Schema path, but (a) dropping it changed no output: extraction of the 7 Schema/same-name fixtures byte-identical, front suite green, goldens/corpus byte-identical, translate `alias-variant-order`/`checker-string-fidelity`/`record-identity`/`schema-nested-record`/`schema-tagged-struct`/`synthesized-names` → 6 files, 11 passed; and (b) keeping it types a local `const T = n * 2` beside `type T` as the record (`localT` refused TSL-E305). So a variable's name is not a type-naming site; the probe `localT` pins it.
- Side effect on an existing fixture: `packages/translate/test/fixtures/alias-variant-order/input.ts:57` `_tag: "WR"` beside `type WR` was typed `ref WR`; now `lit "WR"` (the bug T-P2-77 noted and routed here). Its translate test passes.
- Acceptance:
  - `pnpm vitest run packages/front/test/literal-alias-text.test.ts` → exit 0, 5 passed (red on the claim base: 5 failed)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 51 goldens byte-identical; `scripts/gen-corpus-lean.mjs --check` → exit 0, 138 corpus files byte-identical
  - `pnpm check` exits 0 → deferred to §9 step 5 (no §7 exception: the `vitest.config.ts` hunk is one `SPAWNING_TESTS` entry)
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0, 636 tasks valid (1 warning: stale tracker, by design on a branch).
- Pre-review gate: `npx vitest run packages/front` → exit 0, 118 files, 7580 passed (final tree, load 5.5). Check-steps one at a time (`node --input-type=module -e '…' ./scripts/check-steps/<NN>.mjs`): 71-census-freshness → exit 1 first (qadi census moved, see below), exit 0 after regenerating; 71-tsir-determinism → 0; 72-tsir-goldens → 0; 73-assumptions → 0 (50 modules, 348 assumptions); 74-corpus-lean → 0; 88-census-generality-fresh → 0 (generality census unchanged). 75/76 not run: the Lean corpus is byte-identical and no Lean file changed.
- Census delta (`.reports/tsl/census/qadi.json`, regenerated with `node --experimental-strip-types scripts/tsl-census.mjs` at the unchanged pin a3ac039a; added to touches, §6.3, no active task touches it): 51 → 55 of 986 extracted, 680 → 676 refused. `Errors.ts` `enforcementErrorTags`/`enforcementDenialTags` (arrays of tag literals such as `"AccessDenied"`, each named like a type alias: TSL-E108 before) and `ENFORCEMENT_ERROR_TAGS`/`ENFORCEMENT_DENIAL_TAGS` (TSL-E217 on those) now extract; `Explanation.ts#isDefaultFieldStrategy` moves TSL-E303 → TSL-E213 (its literal `"AllOf"` beside `type AllOf` is no longer the alias; the next refusal is the unresolved callee). All four are this bug class.
- Implementer mutations (each run on literal-alias-text, checker-string-fidelity, types, record-identity, union-capability, synthesized-names, effect-adapter-golden, hardening, lower-panic, recursive-types; 378 tests):
  - lookup guard dropped (`referenceName !== ""` only) → killed: literal-alias-text (4 tests) + lower-panic reach scan
  - `TypeReference` → false → killed: lower-panic `checker-string-fidelity: nodeText (2 panic positions)`
  - `Identifier` → always false → killed: types.test.ts (3 tests: tuples/maps/sets, `Record<string, number>`, any/unknown/symbol) + lower-panic
  - `TypeAliasDeclaration` removed from the set → killed: types.test.ts (2 tests)
  - `InterfaceDeclaration` removed → killed: types.test.ts `refuses any, unknown and symbol`
  - `VariableDeclaration` added back → killed: literal-alias-text (`localT`, 3 tests)
  - parent kind check dropped (any parent) → killed: literal-alias-text (3 tests: the parameter `T`)
  - survivor, justified equivalent: `parent === undefined` → true. Every unfaulted `Identifier` has a parent (only a `SourceFile` has none), so the branch is reached only when the contained `parentOf` read misses (a checker panic); there `false` maps the type by its checker handle (the conservative side: no name-keyed shortcut), and the lower-panic sweep accepts either.
- Filed: T-P2-110 (plan commit 0d6d5fb2 on `main`): a module-level `export const T = 3` beside `export type T = { … }` is still refused TSL-E305 (and its readers TSL-E217), with or without this change — another path types the constant through the alias; cause not located. Out of scope here.
- Note: no `fixtures/README.md` provenance row (the recent `packages/front/test/fixtures/*` of T-P2-48/50/51 have none; the file is outside touches).
- Load: 1-min load 6 to 76 during the work (two contaminated runs discarded: a front-suite run that overlapped my own mutation runner, re-run clean).
- Open: none. / Next: reviewer §9 (train).

### 2026-12-03T04:35Z · wf37-rev-T-P2-78 · review → review (approved (train))
- Diff (§9 step 1): `types.ts` gates only the alias lookup by reference-site text behind `namesAType` (a `TypeReference`, or an `Identifier` named by a type alias or interface declaration); the T-P1-17 text reads stay, so the Pitfall (Schema path) holds. Files: `types.ts`, the new test and its fixture, `.reports/tsl/census/qadi.json` (touches amended §6.3), and one `SPAWNING_TESTS` entry in `vitest.config.ts` (§8 membership-only: inside touches, no §7 exception). Tracker diff vs `main` is empty. Out of scope respected.
- Deviations judged against reproduced evidence: (1) no `VariableDeclaration` naming site: accepted. I extracted 9 Schema / same-name fixtures (front: checker-string-fidelity, record-identity/schema, synthesized-names, union-capability, types, panic-packages; translate: alias-variant-order, schema-nested-record, schema-tagged-struct) with the branch `types.ts` and with `main`'s. The only TSIR difference is alias-variant-order's `_tag: "WR"`, which goes from `ref WR` to `lit "WR"`, the intended fix. (2) qadi census in touches: accepted. 71-census-freshness reproduces it after the rebase (55/986), and the 4 decls that moved are tag-literal arrays plus `isDefaultFieldStrategy` E303→E213, all this bug class. (3) accepted. (4) no `fixtures/README.md` row: accepted as precedent; the 7 rows for `packages/front/test/fixtures` do not cover synthesized-names, checker-string-fidelity, record-identity or es-global-functions either (nit, not a bounce). (5) n/a.
- Acceptance re-run (clean branch tree, then again after the rebase onto `main` 54b12356):
  - `pnpm vitest run packages/front/test/literal-alias-text.test.ts` → 5 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 51 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 138 byte-identical
  - `pnpm check` exits 0 → left to the merge train (§9.1)
- Independent probes: a throwaway module under `.tmp/rprobe` with `type K`, `interface I`, a record with fields `K`/`I`, `s === "K"`, a `switch` on `"K"`/`"R"` and an array `["K","I","R"]`. On `main`, `"K"` and `"R"` were typed as the records and `cmp` was refused TSL-E303. On the branch every literal is `lit` and all 7 functions extract. Fields named like aliases are unaffected on both.
- Reviewer mutations (front literal-alias-text, types, lower-panic, checker-string-fidelity, record-identity and synthesized-names tests; 356 tests):
  - m0 lookup ungated (main behaviour) → killed (4 literal-alias-text tests)
  - m1 a StringLiteral counted as naming a type → killed (3)
  - m2 Identifier with any parent → killed (3)
  - m3 TypeAliasDeclaration removed → killed (types.test.ts, 2)
  - m4 Parameter added as a naming declaration → killed (Lean agreement test)
  - test mutations: t1 MK_VARIANT `A`→`a` → killed (Lean); t2 the `#guard` equality negated → killed (Lean), so the guards really run in Lean
  - survivors: none
- Pre-merge gate on the rebased tree (load 7.7 to 14.7): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (642 valid, 1 warning: stale tracker, by design on a branch); `npx vitest run tests/vitest-projects.test.ts packages/front/test/literal-alias-text.test.ts` → 12 passed. Check-steps one module at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean and 88-census-generality-fresh → each 0. `npx vitest run packages/front` → 119 files, 7584 passed. Translate alias-variant-order, schema-nested-record, schema-tagged-struct and synthesized-names tests → 4 files, 7 passed.
- R4: the task lists no D-11 regenerated artifact. The qadi census was re-checked by 71-census-freshness after the rebase and needed no regeneration.
- Verdict: approved (train)
train: ready

### 2026-12-03T04:10Z · wf37-train-4 · review → in-progress (changes requested: merge train red)
- Merge train wf37-train-4 (§9.1) stacked T-P2-81 then T-P2-78 on `main` e86e523a (cherry-picks applied cleanly; stack top 85d5b38f) and ran one full `pnpm check`: exit 1. The only failing step was `84-translate-imports`; every vitest project and every other check-step passed (no known-baseline failure appeared either).
- Failure (check-step 84, translator interface: nothing outside `packages/translate` imports `packages/translate/src/*` but its entry):
  - `packages/front/test/literal-alias-text.test.ts:6: imports "../../translate/src/lean-names.ts", behind the translator's entry; import @ts-lean/translate (packages/translate/src/index.ts) and read a Translation instead`
  - `packages/front/test/literal-alias-text.test.ts:7: imports "../../translate/src/print.ts", behind the translator's entry; ...`
- Bisect (targeted reruns, `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 84-translate-imports`): the T-P2-81 prefix (dde7daf0) → exit 0; the stack with T-P2-78 (85d5b38f) → exit 1. The failure belongs to this task.
- Findings:
  - [ ] `packages/front/test/literal-alias-text.test.ts` must not import `packages/translate/src/lean-names.ts` or `print.ts`. Go through `@ts-lean/translate`'s entry (or move the Lean-agreement part of the test under `packages/translate/test/`), and keep the `#guard` checks that make the Lean test count.
  - [ ] the pre-review and pre-merge gates should have included `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 84-translate-imports`, since the diff adds an import that crosses the translator boundary. Run it before review.

### 2026-12-03T05:05Z · wf37-impl-T-P2-78 · in-progress → review
- Did (train finding 1): `packages/front/test/literal-alias-text.test.ts` no longer imports `packages/translate/src/lean-names.ts` or `print.ts`. It imports only the translator's entry (`../../translate/src/index.ts`, as `field-callee.test.ts` does) plus `translate/test/support/lean-probe.ts` (a file inside `packages/translate`, so its own `src/` imports are allowed). The namespace is now `translate([module]).modules.get(INPUT)!.lean` (the `ModuleOutcome.lean` of the public `Translation`); `jsStringTerm` is a local helper that writes `(TsLean.JsString.ofUtf16 <JSON string>)` and throws on anything but printable ASCII (the fixture's strings are `"x"`, `"y"`, `"X"`, `""`, `"s"`, where JSON and Lean string escapes agree); `lineCommentText` is a local newline escape (the labels are single-line JSON). The test is otherwise unchanged: same 5 tests, same 34 `#guard` rows in the real Lean compiler. Fix kept inside touches (no other file changed; no move to `packages/translate/test`, so the `SPAWNING_TESTS` entry stays right).
- Train finding 2: check-step 84 is now part of my gate (below).
- Commands and results (load 7.7 to 11.9):
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 84-translate-imports` → exit 0 (`check-translate-imports: ok (786 source files outside packages/translate)`); the same step as a module (`node --input-type=module -e '…' ./scripts/check-steps/84-translate-imports.mjs`) → exit 0
  - `npx vitest run packages/front/test/literal-alias-text.test.ts tests/vitest-projects.test.ts` → 2 files, 12 passed
  - `npx vitest run packages/front` → 119 files, 7584 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`
  - The other check-steps of the earlier gate (71, 72, 73, 74, 88) are unaffected: only a test file changed, no source, census, golden or Lean input.
- Mutations of the new test code (each killed in the Lean agreement test, so the Lean run really judges the namespace and the guards):
  - namespace `+ "X"` → killed (1 failed: unknown identifiers in Lean)
  - `#guard` equality negated (`decide (v ≠ …)`) → killed (1 failed)
  - survivor, justified: dropping the printable-ASCII precondition of the local `jsStringTerm` changes nothing on this fixture (every string is ASCII); it is a guard against a future non-ASCII input being escaped differently from the translator's `jsStringTerm`.
- Acceptance: probes + Lean agreement → 5 passed; goldens/corpus `--check` unchanged from the previous entry (no source change); `pnpm check` exits 0 → deferred to §9 step 5 / merge train.
- Open: none. / Next: reviewer §9 (train).

### 2026-12-03T05:12Z · wf37-rev-T-P2-78 · review → review (approved (train))
- Re-review after train wf37-train-4 (§9 step 2, after a change request: steps 1 to 4 on the new diff, finding-specific tests and mutations, pre-merge gate). Rebased onto `main` 8bc33769 (the new commits are T-P2-107 docs and a T-P2-95 claim: no package, census or Lean input).
- Diff (step 1): since the earlier approval only `packages/front/test/literal-alias-text.test.ts` changed. The `lean-names.ts`/`print.ts` imports are gone. The test imports the translator's entry (`../../translate/src/index.ts`) and `translate/test/support/lean-probe.ts`. The namespace is `translate([module]).modules.get(INPUT)!.lean`. The local `jsStringTerm` matches `print.ts`'s form `(TsLean.JsString.ofUtf16 <escaped>)` for printable ASCII, where JSON and Lean escapes agree, and it throws otherwise. The local `lineCommentText` is only used inside `--` comments. Implementation, fixture, census and `SPAWNING_TESTS` entry are unchanged. Tracker diff vs `main` is empty. Touches respected. No deviation claimed; none found.
- Train finding 1: fixed. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 84-translate-imports` → exit 0; as a module → exit 0 (`check-translate-imports: ok (786 source files outside packages/translate)`). Train finding 2: step 84 is now in both gates.
- Acceptance (rebased tree): `npx vitest run packages/front/test/literal-alias-text.test.ts tests/vitest-projects.test.ts` → 2 files, 12 passed; `gen-tsir-goldens.mjs --check` → 0, 51 byte-identical; `gen-corpus-lean.mjs --check` → 0, 138 byte-identical; `pnpm check` exits 0 → left to the merge train (§9.1).
- Reviewer mutations (independent):
  - test: the local `jsStringTerm` writes `s + "!"` → killed (Lean agreement test)
  - test: namespace with its last component stripped → killed (Lean agreement test)
  - implementation: lookup ungated again (`main` behaviour) → killed (4 literal-alias-text tests)
  - survivors: none
- Pre-merge gate (rebased tree, load 4.2 to 11.2): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (642 valid, 1 warning: stale tracker, by design on a branch). Check-steps one module at a time: 12-fixture-types, 13-idiom-freeze, 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 84-translate-imports, 85-extract-callers and 88-census-generality-fresh → each 0. `npx vitest run packages/front` → 119 files, 7584 passed.
- R4: the task lists no D-11 regenerated artifact. The qadi census was re-checked by 71-census-freshness after the rebase and needed no regeneration.
- Verdict: approved (train)
train: ready

### 2026-12-03T05:50Z · wf37-train-5 · review → in-progress (changes requested: merge train wf37-train-5 red)
- Train wf37-train-5 (§9.1) carried T-P2-81 (18eecd7c) then T-P2-78 (rebased cleanly onto it, stack top e04778f4, `main` 8bc33769). Full gate on the stack top: `pnpm check` → exit 1. Only the `vitest` step failed (92 other steps ok): the 3 known `evaluate-decision.differential` failures plus 2 unexpected ones in `tests/stryker-lean-skip.test.ts`.
- Bisect (targeted reruns, `npx vitest run tests/stryker-lean-skip.test.ts`, load 1.6): prefix T-P2-81 (18eecd7c) → 17 passed; stack top with T-P2-78 → 2 failed, 15 passed. Deterministic, not a load flake.
- [ ] Finding 1: `tests/stryker-lean-skip.test.ts` > "only the translate run changes: …" and > "the vitest config of a run applies it: translate keeps the probe files with the switch, front is as before" fail. The new `packages/front/test/literal-alias-text.test.ts` imports only `packages/translate/test/support/lean-probe.ts` (plus non-spawning modules), so `stryker.config.vitest.mjs` derives it as Lean-probe-only. Front's mutation run (`mutationRunOf("front")`) then gets `env: { TSL_LEAN_PROBE: "skip" }`, `isolate: true`, and drops the file from `exclude`; the test expects front's run to be exactly `{ exclude: SPAWNING_TESTS, env: {}, isolate: false }`. Fix it inside the task's scope, for example by keeping the front test out of the derived set, or amend touches (§6.3) if the Stryker config or its test must change, with the reason in the handoff.
- [ ] Finding 2: add `npx vitest run tests/stryker-lean-skip.test.ts` to the pre-review and pre-merge gates of this task: it reads `SPAWNING_TESTS` and every spawning test's imports.

### 2026-12-03T06:05Z · wf37-impl-T-P2-78 · in-progress → review
- Did (train wf37-train-5 finding 1): split the test so front has no Lean-probe file. `packages/front/test/literal-alias-text.test.ts` keeps the 4 TSIR tests (literal types, identifier expressions, alias references still resolving, every function extracted) and now imports nothing from `packages/translate` and starts no process: removed from `SPAWNING_TESTS`, so the front mutation run is again `{ exclude: SPAWNING_TESTS, env: {}, isolate: false }`. The Lean agreement test (same 34 `#guard` rows, same fixture under `packages/front/test/fixtures/literal-alias-text/`) moves to the new `packages/translate/test/literal-alias-text.test.ts`, classified in `SPAWNING_TESTS` (membership-only hunk, §8). Inside `packages/translate` it uses the translator's own `namespacePrefix`/`DEFAULT_LEAN_ROOT` and `jsStringTerm`/`lineCommentText` again (the local copies of the previous round are gone), and it extracts through `extractTypeValid` (check-step 85). It is Lean-probe-only, so translate's mutation run keeps it with `TSL_LEAN_PROBE=skip`, which is the T-P2-68 design for translate.
- Scope (§6.3): `packages/translate/test/literal-alias-text.test.ts` added to touches. Reason: the finding needs the Lean-probe file out of `packages/front` without changing `stryker.config.vitest.mjs` or its test, and the translator's tests are where the Lean probe belongs. No active task touches it (checked the touches of every claimed/in-progress/review task).
- Finding 2: `npx vitest run tests/stryker-lean-skip.test.ts` is now in my gate, and so is check-step 85-extract-callers. Step 85 failed first on the new file (`extractProgram`, the untyped door) → switched to `extractTypeValid` → exit 0.
- Commands and results (load 5.4 to 8.7):
  - `npx vitest run tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts packages/front/test/literal-alias-text.test.ts packages/translate/test/literal-alias-text.test.ts` → 4 files, 29 passed. Verbose: the Lean test ran in the `spawning` project, not skipped.
  - `LEAN_PROBE_ONLY_TESTS` includes `packages/translate/test/literal-alias-text.test.ts`; `mutationRunOf("front")` → env `{}`, isolate `false`
  - check-steps one module at a time: 84-translate-imports → 0 (`ok (786 source files outside packages/translate)`); 85-extract-callers → 0 (`ok (1277 source files outside packages/front, 8 allowlisted)`); 12-fixture-types → 0; 13-idiom-freeze → 0. 71/72/73/74/88 not re-run: no source, census, golden or Lean input changed since the last gate (only test files and a `SPAWNING_TESTS` entry).
  - `npx vitest run packages/front` → 119 files, 7583 passed (one test fewer: it moved to translate)
  - `npx vitest run packages/translate` → 143 files, 2744 passed
  - `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → 0 (642 valid, 1 warning: stale tracker, by design on a branch)
- Mutations:
  - the front test imports the Lean probe again (not in `SPAWNING_TESTS`) → killed: `tests/vitest-projects.test.ts` rule (d)
  - the same, and classified in `SPAWNING_TESTS` (the bounced state) → killed: 2 `tests/stryker-lean-skip.test.ts` tests (the train's failures)
  - translate test: `#guard` equality negated → killed (Lean); namespace `+ "X"` → killed (Lean)
  - implementation: lookup ungated (`main` behaviour) → killed: 3 front TSIR tests and the translate Lean test
  - survivors: none
- Acceptance: probes → front 4 passed and translate Lean 1 passed (the acceptance command now spans both files: `pnpm vitest run packages/front/test/literal-alias-text.test.ts packages/translate/test/literal-alias-text.test.ts`); goldens/corpus `--check` unchanged (no source change); `pnpm check` exits 0 → deferred to §9 step 5 / merge train.
- Open: none. / Next: reviewer §9 (train).

### 2026-12-03T06:12Z · wf37-rev-T-P2-78 · review → review (approved (train))
- Re-review after train wf37-train-5 (§9 step 2 after a change request: steps 1 to 4 on the new diff, finding-specific tests and mutations, pre-merge gate). Rebased onto `main` 00f80655 (clean; the new commits since 8bc33769 are T-P2-74/mutation-cost reports, `stryker.config.gate.mjs`, check-step 65 and `tests/mutation-gate.test.ts`, plus plan commits: no front/translate source, census or Lean input; `tests/mutation-gate.test.ts` added to the gate since it reads Stryker config).
- Diff (step 1): since the last approval the Lean agreement test left `packages/front` for the new `packages/translate/test/literal-alias-text.test.ts` (same fixture, same 34 `#guard` rows + 2 `mk` rows, translator's own `namespacePrefix`/`jsStringTerm`/`lineCommentText`, extraction through `extractTypeValid`). The front test keeps the 4 TSIR tests, imports only `../src/extract.ts`, starts no process, and is out of `SPAWNING_TESTS`; the translate file is in it (one-line membership hunk, §8). Implementation, fixture and census unchanged. Tracker diff vs `main` empty; every file inside touches.
- Deviations judged: (1) touches amended with `packages/translate/test/literal-alias-text.test.ts` (§6.3): accepted. No claimed/in-progress/review task touches it, and reading a fixture under `packages/front/test/fixtures/` from a translate test has precedent (checker-string-fidelity, flag-dependent-types, call-callee-guard). (2) acceptance line 1 still names only the front file: accepted, I ran the two-file command from the handoff (nit: the line should name both files). (3) 71/72/73/74/88 not re-run by the implementer: I re-ran them all on the rebased tree (below). Nit, not a bounce: the new `SPAWNING_TESTS` entry sits between `block-lambda` and `callback-recursion` (the list is not sorted, so harmless).
- Train finding 1: fixed. `tests/stryker-lean-skip.test.ts` passes on the rebased tree; finding 2: it is in both gates now.
- Acceptance (rebased tree): `pnpm vitest run packages/front/test/literal-alias-text.test.ts packages/translate/test/literal-alias-text.test.ts` → 2 files, 5 passed (the Lean test ran in the `spawning` project, verbose); `gen-tsir-goldens.mjs --check` → 0, 51 byte-identical; `gen-corpus-lean.mjs --check` → 0, 138 byte-identical; `pnpm check` exits 0 → left to the merge train (§9.1).
- Reviewer mutations (independent):
  - test: boolean `term` inverted in the translate test → killed (Lean agreement test), so the `g`/`tpl` guards are judged by Lean
  - test: `MK_VARIANT` swapped (`a`↔`A`) → killed (Lean agreement test)
  - implementation: `VariableDeclaration` added to the naming set → killed (2 front tests: extraction and identifier types, plus the translate Lean test)
  - implementation: lookup ungated (`main` behaviour), translate test alone → killed (`TSL-E512: function ret: … num → EnumXY has no conversion`), so the moved test still guards the fix on its own
  - survivors: none
- Pre-merge gate (rebased tree, load 2.9 to 9.3): `pnpm typecheck:packages` → 0; `check-front-hygiene` → ok; `check-plan.mjs` → 0 (642 valid, 1 warning: stale tracker, by design on a branch); `npx vitest run tests/stryker-lean-skip.test.ts tests/vitest-projects.test.ts tests/mutation-gate.test.ts <both literal-alias-text tests>` → 72 passed. Check-steps one module at a time: 12-fixture-types, 13-idiom-freeze, 71-census-freshness (55/986, fresh), 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 84-translate-imports, 85-extract-callers, 88-census-generality-fresh → each 0. `npx vitest run packages/front` → 7583 passed; `npx vitest run packages/translate` → 2744 passed.
- R4: the task lists no D-11 regenerated artifact; the qadi census re-checked fresh by 71-census-freshness after the rebase.
- Verdict: approved (train)
train: ready

### 2026-12-03T05:32Z · wf37-train-6 · review → done
- Train wf37-train-6 (PROTOCOL §9.1): carried T-P2-81 then T-P2-78 (both handoffs ended `train: ready`); cherry-picked
  cleanly in that order onto `main` 7f481a8c in a detached worktree (only an auto-merge of the two `SPAWNING_TESTS`
  lines in `vitest.config.ts`); R4: nothing to regenerate (no D-11 regenerated artifact in either task's touches).
- full gate: train wf37-train-6, `pnpm check` → exit 0 ("run-check: all steps passed") on the stack top c0322dec;
  vitest 3 failed | 14630 passed (14633), 1 failed | 427 passed files, the 3 failures being the KNOWN-FAILURE
  `evaluate-decision.differential` tests; baseline-only: yes. Load at start 10.45, at end 3.42. `main` did not move
  during the gate.
- Ticks "`pnpm check` exits 0". Status done.
