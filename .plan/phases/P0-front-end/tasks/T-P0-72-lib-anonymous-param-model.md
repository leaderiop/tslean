---
id: T-P0-72
title: "`ts-lean extract` crashes (uncaught SchemaError on `lib:__type`) when an admitted `Object.keys` takes a declared record: the `{}` parameter of the lib signature maps to an invalid library model id"
phase: P0
lane: front
status: done
owner: wf30-impl-T-P0-72
claimed_at: 2026-12-01T15:10:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/lib-anonymous-param.test.ts"
kpis: [TSL-M2]
adrs: [ADR-EL-004]
evidence: []
ccr: null
---

# T-P0-72 — `Object.keys` over a declared record crashes `ts-lean extract`

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf19-impl-T-P3-09 (2026-12-01), probing the ADR-EL-012 acceptance scenarios through the real CLI.

## Goal

`ts-lean extract` never ends in an uncaught exception when a reflective operation R-Exact admits (spec 007 §6) takes a declared record. Today the committed positive fixture `fixtures/ownership/positive/r-exact-literal.ts` crashes the CLI:

```ts
export interface Config { readonly timeout: number }
export function keyCount(): number {
  const c: Config = { timeout: 1 }
  return Object.keys(c).length
}
```

`node --experimental-strip-types packages/cli/src/main.ts extract --project <tsconfig>` (strict, `target: esnext`, with or without `--out`) → exit 1, `SchemaError: Expected <Declaration> at ["modules"][0]["externals"][0]["params"][0]["model"]`; nothing is written. `ts-lean extract --project fixtures/ownership/tsconfig.json` crashes the same way. `Object.keys({ a: 1 })` (no declared record) extracts.

**Diagnosis (main `391da024`).** The external `x:es/ObjectConstructor#keys` gets the parameter `{ k: "lib", model: "lib:__type", args: [] }`: `libTypeFor` (`packages/front/src/types.ts`, the `return { k: "lib", model: \`lib:${targetName}\` … }` line) maps the anonymous `{}` parameter type of `keys(o: {})` to `lib:<referenceName>`, and the checker's reference name of an anonymous type literal is `__type`. `LibModelId` (`packages/tsir/src/schema.ts`) requires `^(?:lib|pkg):[^/]+\/.+#[^#]+$`, so `decodeTsirProgram` throws. The front unit tests (`ownership-corpus.test.ts` included) never decode, so they pass. Related but distinct: T-P0-65 / T-P6-28 (monomorphic instance ids with two `#`).

## Read first
- `packages/front/src/types.ts` (`libTypeFor`, `mapObject`), `packages/tsir/src/schema.ts` (`LibModelId`)
- spec 007 §6 (R-Exact admits reflection over an exact value)

## Instructions
1. A test first that decodes (`decodeTsirProgram`, or the CLI) the extraction of the program above and fails today.
2. Map an anonymous, property-less library parameter type to a TSIR type the schema accepts (or refuse it with a located code); never emit an id the schema rejects.
3. Check the other reflective built-ins R-Exact admits (`Object.entries`, `Object.values`, `JSON.stringify`) over a declared record the same way.

## Acceptance criteria
- [x] `ts-lean extract --project fixtures/ownership/tsconfig.json` exits normally (refusals allowed), and the program above extracts `keyCount`
- [x] a test that decodes the extraction and fails before the change
- [x] `pnpm check` exits 0 (reviewer, §9 step 5; full gate: train wf30-train-1)

## Out of scope
- monomorphic instance ids (T-P0-65, T-P6-28)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf19-impl-T-P3-09 · created
- Probe (T-P3-09 worktree at main 391da024, the CLI on a one-file strict project): the program above → uncaught `SchemaError … ["externals"][0]["params"][0]["model"]`, exit 1; the external dumped through `extractProgram` carries `model: "lib:__type"`. Pre-existing; outside T-P3-09's touches. T-P3-09's BDD-S54 therefore asserts only the refusal half of R-Exact through the CLI.

### 2026-12-01T15:35Z · wf30-impl-T-P0-72 · in-progress → review
- Did: `libTypeFor` (`packages/front/src/types.ts`) spells the model of a member-less object type with a checker symbol as `lib:ts/<symbol name>#type` (was `lib:<symbol name>`, which `LibModelId` rejects): the anonymous `{}` of `keys(o: {})` is `lib:ts/__type#type`, a member-less generic interface `Handle<T> {}` is `lib:ts/Handle#type [T]`. The namespace is the existing type-only one of `lib:ts/never#type` (EL-COMP-011 §10), which `builtinRef` does not parse. Only the id spelling changes; the type stays `lib`. New test `packages/front/test/lib-anonymous-param.test.ts` (6 tests) DECODES every extraction.
- Choice (instruction 2), for the reviewer. Two other mappings were tried and rejected on evidence:
  - refusing it (`TSL-E116`, located; an external parameter then becomes `opaque` through `externalParameters`): `packages/front/test/call-flows.test.ts` "a library value inside an object parameter the mapper does not take may hold a record: not vacuous (R8)" and "relates the mapped argument at the property (T-FLOW-36)" failed. `holdsNoRecord` (`call-flows.ts`) falls through to the member walk for a type the mapper refuses, and a member-less type has no members, so `{}` / `Handle<Len>` would be related R8 *vacuously* (holds no record), although `{}` accepts a record. The `lib` result is what makes `reachesRecord` answer "may hold a record". `lower-panic.test.ts` also failed (its census of contained reads). Reverted.
  - `opaque`: `call-flows.ts` `shapeFlow` documents "The type mapper never yields an `opaque` value" and treats `lib` (not `opaque`) as NOT_APPLICABLE, so it would change flow verdicts. Not taken.
  - Keeping `lib` leaves every in-memory consumer unchanged: translator `leanType` gives `lib` and `opaque` `TsLean.TslValue`; `reachesRecord`, `shapeFlow`, exactness (`exact.ts`, same-model equality stays injective in the name), `mono.ts` `encodeTypeInstance` (escapes `#`) read it as before. No new code, no spec change (ccr: null).
- Instruction 3: `Object.entries(c)`, `Object.values(c)` over a declared record (refused `TSL-E100`, the `any` of the `{}` overload, located) and `JSON.stringify(c)` (extracted) decode on main already, each in its own project; they are kept as guards (`it.each`). (A first draft of the test made them fail too, but only because it passed an absolute tsconfig path, which the schema's `project.tsconfig` rejects; fixed by a scratch dir under the repository's gitignored `.tmp` and a repository-relative tsconfig.)
- Side observation, not changed: a member-less interface declared in ANOTHER module of the project (`import type { Empty }`, `Empty {}`) also reaches `libTypeFor` and is now `lib:ts/Empty#type` (main: the same SchemaError crash). Same-module `Empty` maps to `ref` as before.
- Acceptance:
  - `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/ownership/tsconfig.json --out .tmp/own-out` → exit 1 = the `refused > 0` path (negative fixtures), summary `extract: 72 declarations, 24 extracted, 29 refused, 28 error diagnostics`, files written, no SchemaError / internal error (main: uncaught SchemaError); `positive__r-exact-literal.tsir.json` holds `keyCount`, the `keys` parameter `{ k: "lib", model: "lib:ts/__type#type", args: [] }`. The task's one-file program (strict, esnext) → `extract: 2 declarations, 1 extracted, 0 refused, 0 error diagnostics`, exit 0, with and without `--out`.
  - `npx vitest run packages/front/test/lib-anonymous-param.test.ts` → 6 passed; with `types.ts` at main (stash) → 3 failed (keys, the `{}`/`Handle` parameter, the ownership fixtures), 3 passed (entries/values/stringify guards).
  - `pnpm check` exits 0: deferred to §9 step 5 (no §7 exception: the diff touches neither `scripts/**`, `package.json`, the lockfile, lake files nor `packages/tsir/src/schema.ts`, nor `vitest.config.*`).
- Cheap gates: `pnpm typecheck:packages` → exit 0 (after dropping `relative` from `node:path`, absent from the packages' path shim); `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`, exit 0; `node scripts/check-plan.mjs` → exit 0, `589 tasks valid` (warnings: stale tracker on the branch by design, the T-P2-61/T-P3-10 active overlap); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`, exit 0.
- Pre-review gate: `npx vitest run packages/front` → 104 files, 7303 tests passed, exit 0. `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>`, one per command: `71-census-freshness` ok, `71-tsir-determinism` ok, `72-tsir-goldens` ok, `73-assumptions` ok, `88-census-generality-fresh` ok (all exit 0). 74/75/76 not run: the goldens are byte-identical, so the translator's input and the Lean corpus are unchanged.
- Implementer mutations (no guard or branch added; the one changed expression):
  - model back to `` `lib:${targetName}` `` → killed by "Object.keys over a declared record …", "a declared `{}` parameter and a member-less generic interface …", "the committed ownership fixtures …" (3 failed)
  - model `lib:ts/object#type` (drop the name: not injective) → killed by the first two (2 failed)
- `git diff --stat main...HEAD`: the task file, `packages/front/src/types.ts`, `packages/front/test/lib-anonymous-param.test.ts`, all inside touches; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty. New test spawns no process (in-process `extractProgram`), so no `SPAWNING_TESTS` entry.
- Loads: 13–35 (1-min) during the work; no flaky test seen.
- Open: none. Next: T-P3-09's BDD-S54 can assert the admitted half of R-Exact through the CLI (`r-exact-literal.ts` extracts).


### 2026-12-01T16:55Z · wf30-rev-T-P0-72 · review (approved (train))
- Diff (§9 step 1): 3 files, all in touches (`packages/front/src/types.ts`, `packages/front/test/lib-anonymous-param.test.ts`, the task file); tracker diff vs main empty; no §7 exception (a)/(b); no regenerated artifact listed, so R4 has nothing to regenerate. One changed expression: `libTypeFor` spells a member-less object type's model `lib:ts/<symbol name>#type` (was `lib:<symbol name>`, rejected by `LibModelId`).
- Deviation (lib kept, no E116 refusal, no `opaque`) judged: accepted. Instruction 2 allows either; `lib` keeps `reachesRecord`/`shapeFlow` answering "may hold a record" for `{}`, which accepts a record, so it is the sound choice. Consumers checked: translator treats `lib` generically (`describe` prints the model; Lean `TslValue`); `builtinRef` documents it does not parse `lib:ts/…`, so the new ids cannot be mistaken for ES catalogue rows; the only other `lib:ts/` id is `lib:ts/never#type` (Effect adapter), which a member-less symbol cannot produce (`never` is a keyword). Non-injectivity across same-named member-less library types is unchanged from main.
- Acceptance re-run (clean branch, HEAD cb15b00e = main 0d44c6b4 + 4): `node --experimental-strip-types packages/cli/src/main.ts extract --project fixtures/ownership/tsconfig.json --out .tmp/rev-own` → `extract: 72 declarations, 24 extracted, 29 refused, 28 error diagnostics`, exit 1 (refusals), files written, `positive__r-exact-literal.tsir.json` has `keyCount` and `lib:ts/__type#type`; with `types.ts` at main → uncaught `SchemaError: Expected <Declaration>`. The task's one-file strict/esnext program → `extract: 2 declarations, 1 extracted, 0 refused, 0 error diagnostics`, exit 0 with and without `--out`; downstream probe `ts-lean translate --tsir <out> --namespace RevProbe` → `2 declarations translated, 0 refused`, exit 0 (`keyCount : TsLean.JsResult TsLean.TslValue TsLean.JsNum`). `npx vitest run packages/front/test/lib-anonymous-param.test.ts` → 6 passed; with `types.ts` at main → 3 failed, 3 passed (as the implementer reported).
- Reviewer mutations (independent): args dropped (`args: []`) → killed (1 failed: `{}`/`Handle` test); constant `lib:ts/__type#type` → killed (1 failed: `Handle` test); namespace `lib:es/<name>#type` → killed (2 failed). Test mutation: every `decodeTsirProgram` assertion removed, with `types.ts` at main → the ownership-fixtures test passes (2 others still fail): the decode is load-bearing there, as intended; no survivor in the implementation.
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → `589 tasks valid (2 warning(s))`, exit 0; `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → `51 goldens byte-identical`.
- Pre-merge gate (rebase: branch already on main 0d44c6b4, no-op): `npx vitest run packages/front` → 104 files, 7303 passed, exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one at a time: 71-census-freshness, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 88-census-generality-fresh → each `all steps passed`, exit 0. 74/75/76 not needed (goldens byte-identical).
- Nit (outside touches, not blocking): `packages/front/test/call-flows.test.ts:591` and `packages/front/test/fixtures/call-flows/input.ts:376` comments still say `lib:Handle`.
- Loads: 31–68 (1-min) during review; front suite run at ~20–24. No flake seen. baseline-only: n/a (full gate is the train's).
- Verdict: approved (train). `pnpm check exits 0` stays for the train's full gate (§9.1 step 4).
train: ready

### 2026-12-01T16:50Z · wf30-train-1 · review → done
- full gate: train wf30-train-1, `pnpm check` exit 0 (baseline-only: yes; `Test Files 1 failed | 360 passed (361)`, `Tests 3 failed | 12627 passed (12630)`, the 3 failures the KNOWN-FAILURE `evaluate-decision.differential` tests; `run-check: all steps passed`), on the stack top 20fd5278 = main a35d649a (T-P0-71 merged by wf23-train-7) + this branch's 5 commits, applied cleanly. Load 1-min 5–22 during the run.
- R4: no regenerated artifact listed; `gen-tsir-goldens --check` → 51 byte-identical.
- Main moved during the gate (T-P6-29, solo: `scripts/lib/census-generality.mjs`, `scripts/tsl-census*.mjs`, `tests/census-generality.test.ts`, the generality census; no `packages/**`). §9 step 3 rule: rebased onto main 0e2f8cb0 (clean) and re-ran what those commits can affect: `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` and `--step 88-census-generality-fresh` → each `all steps passed`, exit 0; `npx vitest run tests/census-generality.test.ts` → 36 passed; `pnpm typecheck:packages` exit 0; `node scripts/check-plan.mjs` → 589 tasks valid, exit 0.
