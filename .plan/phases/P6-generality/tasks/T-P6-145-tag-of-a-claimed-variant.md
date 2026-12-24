---
id: T-P6-145
title: "The tag of a value a type predicate narrowed wrongly (`claims(s) ? s._tag : …`) is emitted as the claimed variant's literal, a wrong value"
phase: P6
lane: translate
status: in-progress
owner: wf149-impl-T-P6-145
claimed_at: 2026-12-24T22:06Z
size: S
priority: critical-path
depends_on: [T-P6-140]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/tag-of-a-claimed-variant.test.ts"
  - "packages/translate/test/fixtures/tag-of-a-claimed-variant/**"
  - "packages/translate/test/mutation-expr-s03.test.ts"
  - "packages/translate/test/predicate-intersection-narrowing.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "lean/TsLeanCorpus/**"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-145 — the tag of a value narrowed by a predicate that lies

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by `wf143-rev-T-P6-113`, the reviewer of T-P6-113, who met it in a probe.

## Goal
The tag read of a tagged-union value that a user type predicate narrowed to a variant it is not is a model failure, as every other read of that value is, or is Node's tag; never the claimed variant's literal.

## Why
Extracted with no diagnostic, emitted with no refusal, accepted by Lean, and wrong. Measured on T-P6-113's branch against Node with `{ _tag: "B", b: 3 }` (Node answers `"B"`, the model `"A"`):

```ts
type S = { readonly _tag: "A"; readonly a: string } | { readonly _tag: "B"; readonly b: number }
type A = Extract<S, { readonly _tag: "A" }>
interface Extra { readonly more: string }
function claims(x: S | undefined): x is A { return x !== undefined }
function isMore(x: S | undefined): x is A & Extra { return x !== undefined }
export function local(s: S): string { return claims(s) ? s._tag : "n" }
export function member(t: readonly [number, S]): string { return claims(t[1]) ? t[1]._tag : "n" }
export function elem(xs: readonly S[]): string { return claims(xs[0]) ? xs[0]._tag : "n" }
export function merged(s: S): string { return isMore(s) ? s._tag : "n" }
```

`main` had the first three before T-P6-113, and `merged` for a local and a field (T-P6-42 chose the literal). T-P6-113 gives an index read narrowed to an intersection the same literal; before it, that read did not compile. The `field` case of `emitExpr` (`narrowedTag`) and `memberFieldReceiver` (`tag`) return the literal without reading the receiver. The reads of a data field go through `tsAs_<tag>` and fail in the model.

## Read first
- the `field` case of `emitExpr` (`narrowedTag`), `memberFieldReceiver`, `narrowedVariant`, `classNarrowing` (it writes the tag literal after `tsAs_<tag>` has succeeded, which is right) in `packages/translate/src/expr.ts`; T-P2-80, T-P6-42, T-P6-113

## Instructions
1. Record the wrong values red through the real compiler, for a local, a field, a tuple member, an array element and a merged record.
2. Read the tag from the declared union's value where the receiver is stored at a union, or keep the literal after the receiver was taken through `tsAs_<tag>`. The literal stays where the receiver is declared at the variant itself.
3. A tag read of a checked narrowing (`s._tag === "A" ? s._tag : …`) may keep the literal if the emitter can tell it from a predicate's. Explain each corpus file that changes.
4. The `touches` list is a first guess: list the exact files in the claim commit.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/tag-of-a-claimed-variant.test.ts` → exit 0: Node-vs-Lean rows for a predicate that tells the truth, and a model failure or Node's tag for one that lies, for each of the five receivers
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the new rule are killed
- [ ] `npx vitest run packages/translate` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or deferred to the sentinel, §9.2)

## Out of scope
- An option of a union narrowed to one variant (T-P6-140).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
