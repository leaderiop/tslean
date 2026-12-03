---
id: T-P2-78
title: "A string literal whose text equals a type alias name is typed as that alias: `mapType` looks the alias up by the reference-site text (`propertyNameOf(at)`), and a literal node's text is its value"
phase: P2
lane: front
status: in-progress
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

- [ ] the probes are typed by their literal and `mk` agrees with Node in real Lean — `pnpm vitest run packages/front/test/literal-alias-text.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `scripts/gen-corpus-lean.mjs --check` → 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- The text lookup exists because some schema-wrapped handles hide their relations (T-P1-17); a fix that drops it for every node breaks the Schema path.

## Out of scope

- Synthesized-name collisions (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf30-impl-T-P2-51 · created
- Probe: `.tmp/p2/input.ts` in the T-P2-51 worktree (scratch), extraction on the T-P2-51 branch and on `main`'s `types.ts`: same result.
