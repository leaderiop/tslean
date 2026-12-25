---
id: T-P6-181
title: "`has` on a set, `get` on a map and `new Map(entries)` keyed by a literal or a literal union have no form"
phase: P6
lane: translate
status: review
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
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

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
- Open: a map keyed by a union of string literals or by a string enum is still refused by the type mapper (`TSL-E113`; `new Map<"a" | "b", V>(xs)` is `TSL-E205`), so for a map only a single literal gains here; the union case of the goal holds for sets. Not filed: the reviewer may ask for a task.
- Next: the reviewer runs the `packages/tsir` and `packages/translate` suites.
