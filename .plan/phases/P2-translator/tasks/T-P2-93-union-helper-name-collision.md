---
id: T-P2-93
title: "A union variant tagged like one of the union's own helper declarations (`tsTag`, `tsAs_<other tag>`, or a name Lean derives for the inductive) collides with that declaration and the module does not elaborate"
phase: P2
lane: translate
status: in-progress
owner: wf37-impl-T-P2-93
claimed_at: 2026-12-02T20:37:42Z
size: S
priority: normal
depends_on: [T-P2-79]
human_gate: null
touches:
  - "packages/translate/src/unions.ts"
  - "packages/translate/test/union-helper-names.test.ts"
  - "packages/translate/test/fixtures/union-helper-names/**"
  - "packages/translate/src/codec.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
---

# T-P2-93 — A variant tag that spells a helper of its union collides with it

## Goal

Every string tag a discriminated union may carry emits a union whose constructors, `tsTag` and `tsAs_<tag>` helpers are distinct declarations that elaborate; a tag that would spell a helper or a Lean-derived name of the inductive is either spelled apart or refused with a TSL-E5xx diagnostic (never a Lean error).

## Why

Found by T-P2-79 (wf36-impl-T-P2-79, 2026-12-02) while probing every name the union helpers mention: a union `{ kind: "Option"; … } | … | { kind: "tsTag"; t: number }` emits the constructor `Union_X.tsTag` and then `def Union_X.tsTag : … → TsLean.JsString`, and Lean rejects it: `` `…Union_Probe.tsTag` has already been declared ``. The same shape follows by construction for a tag `tsAs_x` next to a tag `x` (constructor `Union_X.tsAs_x` and the narrowing `def Union_X.tsAs_x`), and is to be checked for the names Lean declares with every inductive (`rec`, `recOn`, `casesOn`, `noConfusion`, `noConfusionType`, `below`, `brecOn`, `ctorIdx`, `sizeOf_spec`, `mk.injEq`-style lemmas). LOUD (the module does not elaborate), never silent. T-P2-79 fixed the other half of the class (a tag shadowing a one-component name the helpers *mention*: the narrowing binder, `Option`, `some`, `none`) and left declaration collisions here.

## Read first

- `packages/translate/src/unions.ts`: `tsTagSuffix`, `asSuffix`, `ctorIdent`, `helperScope` (T-P2-79).
- T-P2-51 (synthesized declaration names: how a reserved name is refused or released).

## Deliverables

- `packages/translate/src/unions.ts`: helper names that no constructor can spell, or a refusal for a union whose tag spells one, chosen so the corpus text stays byte-identical when no tag collides.
- A test: unions tagged `tsTag`, `tsAs_x` + `x`, and each Lean-derived name that collides, elaborate (or are refused with the documented code) and agree with Node in real Lean.

## Instructions

1. Test first (red on `main`): the `tsTag`-tagged union above.
2. Probe the Lean-derived names in real Lean and list which collide.
3. Fix; `gen-corpus-lean --check` must stay byte-identical unless the fix changes the corpus text (then list the corpus files in `touches`, §8 R1, and regenerate).

## Acceptance criteria

- [ ] the `tsTag` and `tsAs_x` + `x` unions elaborate (or are refused with a TSL-E5xx) and agree with Node — `pnpm vitest run packages/translate/test/union-helper-names.test.ts`
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → 0, or the regenerated corpus is justified
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Pitfalls

- Renaming `tsTag`/`tsAs_*` for every union changes every emitted union and every reader (`expr.ts`, `convert.ts`, the codec, the oracle) and the corpus text.

## Out of scope

- Names the helpers mention (T-P2-79); synthesized declaration names (T-P2-51).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02 · wf36-impl-T-P2-79 · created
- Probe: the T-P2-79 fixture `packages/translate/test/fixtures/union-tag-binder/input.ts` with a fourth variant `{ readonly kind: "tsTag"; readonly t: number }` on the `Shadow` union (the committed fixture omits it).
