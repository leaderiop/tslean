---
id: T-P6-243
title: "A text cast to the tag of a variant (`{ _tag: t as \"A\", v: 1 }`) builds the variant whatever the text is: a silent wrong value"
phase: P6
lane: translate
status: claimed
owner: wf189-impl-T-P6-243
claimed_at: 2026-12-26T13:17Z
size: M
priority: critical-path
depends_on: [T-P6-232, T-P6-228]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/tsir/src/flows.ts"
  - "packages/translate/test/text-cast-to-a-tag.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/fixtures/text-cast-to-a-tag/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-243 — a text cast to a tag

> **Filed 2026-12-25 under PROTOCOL §6 step 5** by wf182-impl-T-P6-232, from its probes. **Silent: Lean's value is not Node's.**

## Goal
A text or a boolean that a cast or a type predicate takes to a literal type is checked wherever a reader answers with the literal, as the tag of a record is since T-P6-223: a false claim is a model failure in a function and a located refusal in a module constant.

## Why
```ts
type A = { readonly _tag: "A"; readonly v: number }
type Ok = { readonly ok: true; readonly v: number }          // a variant of a union told apart by `ok`
const tagOf = (a: A): string => a._tag
const isTagA = (t: string): t is "A" => t.length === 1
function inPlace(t: string): string { const a: A = { _tag: t as "A", v: 1 }; return a._tag }
function claimed(t: string): string { if (isTagA(t)) { const a: A = { _tag: t, v: 1 }; return tagOf(a) } return "no" }
function named(t: string): string { const k = t as "A"; const a: A = { _tag: k, v: 1 }; return tagOf(a) }
function param(t: "A"): string { return tagOf({ _tag: t, v: 1 }) }                 // param("Q" as string as "A")
function spread(a: A, t: string): string { const b: A = { ...a, _tag: t as "A" }; return b._tag }
function bool(b: boolean): boolean { const r: Ok = { ok: b as true, v: 1 }; return r.ok }
```

With `t = "Q"` and `b = false` Node gives `"Q"` and `false`, and the emitted Lean `"A"` and `true` (measured on `main` at 109c58265, real Lean). The Lean record of a variant has no field for its tag (`unions.ts`), so the literal drops the value of `_tag`, and nothing compares it with the tag its type says. `return t as "A"` alone is Node's value: the text is kept. `claimsTag` (`expr.ts`) compares the tags of records only.

**Added 2026-12-26 (orchestrator):** a cast is not the only way in. A false text reaches the tag through `asserts t is "A"`, a type predicate, and method bivariance (no cast or predicate at all): 12 functions differ from Node (`/home/yopu/Project/Perso/tslean/research_notes/TypeScript full coverage for TSLean/issues/7-unsound-programs.md` W2, samples in `~/.local/state/tslean-drafts/probes/unsound/`). The rule is therefore one of the constructor of the variant, whatever gave the text its type. W2 also saw a result change when other functions were added to the module: find out why.


## Read first
- `packages/translate/src/expr.ts`: `landingClaims`, `checkedClaims`, `claimsTag`, `recordTags`, `tagCheck`, the `object`, `spreadUpdate` and `spreadMerge` branches (the tag a literal gives a variant is dropped there)
- `packages/translate/src/model-run.ts`: `Run.judged`, `Run.holds` (the `lit` case compares the kind only), `Run.spreadTags`
- The handoff log of T-P6-223

## Instructions
1. Red first: the six functions above in Node and in real Lean, with a text that is the tag and one that is not; a module constant over each; an `enum` member, a union of literals (`t as "A" | "B"`) landing at a union; a value of a literal type read from a field, a list or a parameter.
2. Decide where the check goes by one rule for every form, not by a case for each literal: either where a text is taken to a literal type that its own type does not say (the claim, as `claimsTag` does for a record), or where the value of a tag field is dropped. Say in the handoff which places read the literal and not the value, and show that the rule covers each.
3. The reference run judges by the same answer (`checkedClaims`).
4. A true claim stays emitted, and a literal written in place (`_tag: "A"`) gets no check: the text of the corpus does not change without a reason in the handoff.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/text-cast-to-a-tag.test.ts` → exit 0, red before the change, each function run in Node and in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- A record claimed to be a variant (T-P6-223), and what a constant answers of it (T-P6-232).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
