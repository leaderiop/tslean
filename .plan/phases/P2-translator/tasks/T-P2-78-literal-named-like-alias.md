---
id: T-P2-78
title: "A string literal whose text equals a type alias name is typed as that alias: `mapType` looks the alias up by the reference-site text (`propertyNameOf(at)`), and a literal node's text is its value"
phase: P2
lane: front
status: review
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
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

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
