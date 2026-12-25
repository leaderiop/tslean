---
id: T-P6-181
title: "`has` on a set, `get` on a map and `new Map(entries)` keyed by a literal or a literal union have no form"
phase: P6
lane: translate
status: done
owner: wf161-impl-T-P6-181
claimed_at: 2026-12-25T04:03Z
size: S
priority: normal
depends_on: [T-P6-171]
human_gate: null
touches:
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/test/map-get-form.test.ts"
  - "packages/tsir/test/mutation-forms.test.ts"
  - "packages/translate/test/literal-keyed-lookups.test.ts"
  - "packages/translate/test/constant-initialiser-17.test.ts"
  - "packages/translate/test/fixtures/literal-keyed-lookups/**"
  - "spec/components/015-jscollections-semantics.md"
  - "spec/README.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: CCR-EL-389                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-181 — lookups in a collection keyed by a literal type

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by `wf158-impl-T-P6-171`.

## Goal
`s.has(k)`, `m.get(k)` and `new Map(entries)` are modelled when the element or key type is a literal or a union of string literals, as they are for `string`, `number` and `boolean`.

## Why
Since T-P6-171 the emitter names the right `JsKey` constructor for a literal, but the catalogue does not select the form. Extracted at f95f42edb:

```ts
export function has1(s: ReadonlySet<1>): boolean { return s.has(1) }                                  // opaque external
export function hasAB(s: ReadonlySet<"a" | "b">, k: "a" | "b"): boolean { return s.has(k) }           // opaque external
export function getA(m: ReadonlyMap<"a", number>): number { return m.get("a") ?? 0 }                  // opaque external
export function ent(xs: readonly (readonly [1, number])[]): number { return new Map<1, number>(xs).size } // TSL-E205
```

No value is wrong: an opaque external says nothing of its result. `Set.has` compares `call.receiver.elem.k` with `str`, `num` and `bool`; `mapGetRejection` and `entriesOf` test the key's kind with `MAP_KEY_KINDS`.

## Read first
- `Set.has`, `mapGetRejection`, `entriesOf`, `MAP_KEY_KINDS`, `conversionKind` in `packages/tsir/src/builtins/forms.ts`; `setKey` in `packages/translate/src/facade.ts`; spec 015 §2 and §3

## Instructions
1. Judge the element or key type by its carrier (`conversionKind`), and the argument by the same.
2. `forms.ts` is a §8.1 hub: record it in the claim. Run the generators of §7; a corpus or census change is listed in the handoff.

## Acceptance criteria
- [x] `npx vitest run packages/translate/test/literal-keyed-lookups.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [x] Hand-applied mutants of the new branches are killed
- [x] `pnpm check` exits 0 (deferred to the sentinel (§9.2))

## Out of scope
- Element types no `JsKey` constructor holds (`TSL-E113`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-25T04:30Z · wf161-impl-T-P6-181 · in-progress → review
- Did: `Set.has`, `mapGetRejection` and `entriesOf` (`packages/tsir/src/builtins/forms.ts`) judge the element or key type and the argument by `conversionKind`; `MAP_KEY_KINDS` is removed (it was private). The emitter needed no change (`setKey`, T-P6-171). 24 fixture functions, each row run in Node and `#guard`ed. Spec 015 §2 and §3, CCR-EL-389.
- Acceptance:
  - `npx vitest run packages/translate/test/literal-keyed-lookups.test.ts` → exit 0, 3 passed (inside the affected-files run below)
  - `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical
  - `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm check` → deferred to the sentinel (§9.2)
- Cheap gates → exit 0 each: `pnpm typecheck:packages`, `node scripts/check-front-hygiene.mjs`, `node scripts/check-plan.mjs`, `node scripts/check-plan.mjs --touches-diff T-P6-181`, `node --experimental-strip-types scripts/gen-loop-examples.mjs --check`, `node spec/scripts/check-{registries,links,ccr}.mjs`; the ten static steps of §9.2 rule 3 → exit 3, the partial pass.
- Check-steps, one at a time with `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>` → exit 0 each: `53-loop-examples`, `71-census-freshness` (qadi 96/986, unchanged), `71-tsir-determinism`, `72-tsir-goldens`, `73-assumptions`, `74-corpus-lean`, `88-census-generality-fresh`. The first `71-census-freshness` run was killed by this agent's own 280 s `timeout` (exit 124); without it the step took 544 s and passed.
- Affected test files, one run with `--maxWorkers=4` → exit 0, 26 files, 1525 passed: in translate `literal-keyed-lookups`, `literal-keyed-collections`, `set-has`, `map-get-interpreted`, `collection-constructors`, `record-map-reads`, `facade`, `mutation-emit-facade`, `optional-chain-calls`, `local-builder-rebinding`, `model-run-forms`, `tuples`; in tsir `map-get-form`, `mutation-forms`, `builtins-forms`, `form-migration`, `option-receiver-forms`, `builtins-flow-facts`; in front `collection-constructors`, `map-get-ownership`, `receiver-mutation`, `optional-chain-forms`, `ownership-params`, `t-trk-49-map-read`, `internal-error-sweep`; and `tests/vitest-projects.test.ts`. Package suites: not run, the reviewer's (§9.2).
- Tree: b687a1dac029caaee1b8a40be3e9c5eee227376e (before this entry); base commit 0f489ca1e. The runs above were made before the last rebase, which brought only `.plan` and `.tasks` files.
- Baseline-only: not judged, no full check (§9.2)
- Probes: implementer mutations, 14 of 14 killed by `map-get-form`, `mutation-forms` and `builtins-forms`:
  - `get`: key judged by its own `k`; key guard dropped; argument kind ignored → `map-get-form`
  - `has`: element by its own `k`; element guard dropped; argument by its own `k`; argument presence unchecked → `mutation-forms`; argument kind ignored → `builtins-forms`
  - `new Map(entries)`: keys compared by type; unwrapped kind accepted; key by its own `k` → `mutation-forms`; key kind ignored; value ignored; the refusal reason inverted → `builtins-forms`
- hub packages/tsir/src/builtins/forms.ts: clean (no co-holder at the claim, nor now)
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: commits of this branch
- Deviations: 1. the assignment spoke of a review to answer and an existing branch; there was neither, so this is a new claim, as its notes say. 2. `touches` amended on `main` with `map-get-form.test.ts` and `mutation-forms.test.ts` (tsir), whose rows pinned the refusal; those rows now expect the form, and the refusals are pinned with a `bigint` and a record. 3. `vitest.config.ts`: one `SPAWNING_TESTS` entry (§8). 4. by instruction 1 the keys of the entries are compared by kind, so `new Map<number, V>(xs)` over entries keyed by `1` is modelled too; it was `TSL-E205`.
- Open: a map keyed by a union of string literals or by a string enum is still refused by the type mapper (`TSL-E113`; `new Map<"a" | "b", V>(xs)` is `TSL-E205`), so for a map only a single literal gains here; the union case of the goal holds for sets. Filed as T-P6-186; T-P6-EXIT waits on it.
- Next: the reviewer runs the `packages/tsir` and `packages/translate` suites.

### 2026-12-25T05:24Z · wf161-rev-T-P6-181 (reviewer) · review → done, approved (§9.2, merged first)
- Diff: against Deliverables, Out of scope and §7. No tracker edit on the branch; `node scripts/check-plan.mjs --touches-diff T-P6-181` → exit 0. No `axiom`, no Lean library change.
- Deviations 1 to 4 accepted. 4 (entry keys compared by kind) follows instruction 1 and is sound: `JsMap.ofEntries(M)` wraps the key by the constructed map's kind, and the entry's carrier is the same Lean type. The union of string literals for a map is the type mapper's refusal (reproduced: `TSL-E113`), filed as T-P6-186.
- Found by the pre-merge gate, closed by the reviewer (stale test rows, no code defect): `packages/translate/test/constant-initialiser-17.test.ts` pinned `new Set([1, 2]).has(2)`, `.has(0.5)` and `new Set([0.5]).has(0.7)` as unmodelled externals. The first two are now values and the third is refused by the run (two `frac` keys); the test's strict judge proves each against real Lean and Node. `touches` amended on `main` (5a0faf82b).
- Added by the reviewer: a row of `mutation-forms.test.ts` for a string enum as the key of the constructed map, of the entry and of both; and a sentence of spec 015 §2 and of both change histories: a `Map` type keyed by a union of string literals or a string enum is still `TSL-E113`.
- Acceptance:
  - `npx vitest run packages/translate/test/literal-keyed-lookups.test.ts` → exit 0, 3 passed
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 byte-identical
  - mutants: below
  - `pnpm check` → deferred to the sentinel (§9.2)
- Mutations (independent, the three tsir form tests and the task's test): 13 run, 12 killed at once, 1 survivor killed by the added row.
  - `has`: element or argument read without the program's resolver; a boolean literal element refused → killed
  - `get`: key read without the resolver; a number literal key refused → killed
  - `new Map(entries)`: two unwrapped kinds accepted; entry key read without the resolver; key and value swapped; each half of the refusal reason dropped → killed; the constructed map's key read without the resolver → SURVIVED, now killed by the added row
  - `setKey` (T-P6-171): number or boolean literal not wrapped as its kind → killed by the task's test
- Probes (throwaway fixtures, 50 functions, elaborated by real Lean, exit 0): aliases (same module, imported, through a generic) of a kind, a literal and a number union, const enum, optional receivers, narrowed argument, template-literal type, module constants, -0. Unmapped keys stay refused (`bigint`, `null`, mixed union, numeric enum, enum member, type parameter); a write to an array read out of a map is `TSL-E313` for a literal key as for `string`.
- Pre-merge gate, rebased on cf9b755aa + 5a0faf82b: `heavy.mjs --kind suite` packages/tsir → exit 0, 2185 passed (record bed29a30dc7681d0); packages/translate → exit 0, 4006 passed (record 049e6e163b9a5aaa); check-steps 53, 71-tsir-determinism, 71-census-freshness (qadi 96/986), 72, 73, 74, 88 → exit 0 each; `pnpm typecheck:packages`, front hygiene, check-plan, spec registries, links and ccr, loop examples `--check` → exit 0; static steps of §9.2 rule 3 → exit 3 (its pass); every `*guard*` test → exit 0; the 8 extra files of the wave prompt → exit 0; 10 front test files on collections and ownership → exit 0, 2625 passed.
- `main` then moved (T-P6-172, T-P6-174): rebased again, re-run what they can affect → exit 0: 11 test files (104 passed: this task's, `constant-initialiser-17`, `narrowed-constant`, `fresh-container-targets`, `literal-keyed-collections`, `container-reads`, the translate guards, the two tsir form tests, `vitest-projects`), typecheck, the three generators' `--check`, the spec checks, the static steps, 71-tsir-determinism, 73-assumptions.
- R4: the task lists no regenerated artifact; none changed.
- hub packages/tsir/src/builtins/forms.ts: clean (no co-holder)
- Rebase conflicts: `fixtures/README.md`, `spec/README.md` (append-only; both entries kept, revision 1.394)
- Baseline-only: not judged, no full check (§9.2). Flakes: none.
