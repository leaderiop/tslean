---
id: T-P6-181
title: "`has` on a set, `get` on a map and `new Map(entries)` keyed by a literal or a literal union have no form"
phase: P6
lane: translate
status: in-progress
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
- [ ] `npx vitest run packages/translate/test/literal-keyed-lookups.test.ts` → exit 0, each row run in Node and `#guard`ed on the emitted Lean
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0
- [ ] Hand-applied mutants of the new branches are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, §9.2)

## Out of scope
- Element types no `JsKey` constructor holds (`TSL-E113`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
