---
id: T-P2-54
title: "Two emissions that do not elaborate instead of a refusal: a method of a class refused TSL-E107 is extracted against the missing `Record_<Class>`, and a `switch` on a data-class union's `_tag` projects the narrowed field from the union (`e.n` on `Union_X`)"
phase: P2
lane: translate
status: in-progress
owner: wf43-impl-T-P2-54
claimed_at: 2026-12-11T11:59:38Z
size: M
priority: normal
depends_on: [T-P2-50]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/test/refused-owner.test.ts"
  - "packages/front/test/fixtures/refused-owner/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-54 — Lean elaboration errors standing in for refusals (class methods, data-class union narrowing)

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-50 (claude-impl-p250, 2026-09-30), while writing its Node-vs-Lean rows. Both are LOUD (the module does not elaborate), never silent, and independent of property names.

## Goal

Every declaration the pipeline reports `extracted` elaborates in Lean. What it cannot emit is refused with a located, registered code.

## Why (measured, real pipeline, on the T-P2-50 branch)

1. **A method of a refused class.** Types pass 4 (`collectTypeDecls`, `packages/front/src/types.ts`) refuses every class that is not an Effect data or service class (TSL-E107, "classes are outside v0 records"), but `lowerClass` (`packages/front/src/lower/module.ts`) still extracts its methods, and the translator emits them as `def «Named.m» {ε : Type} (self : Record_Named) …` against a `Record_Named` that no module declares:

   ```ts
   export class Named {
     readonly a!: number
     m(): number { return 2 }
   }
   ```

   outcome `Named` `extracted`, `Named.m` `extracted`, diagnostic TSL-E107 on `Named`; the emitted module fails with `unknown identifier 'Record_Named'`. (`lean/TsLeanCorpus/Apps/*.lean` hold `self : Record_PNode` methods of records that DO exist; the gap is the refused-class case.) A method whose `self` type is refused must be refused too (TSL-E217, the dependency code, or the class's own code), located.

2. **A `switch` on a data-class union's tag.** With `Plain`/`Other` two `Data.TaggedError` classes and `type Booms = Plain | Other`:

   ```ts
   export const boomN = (e: Booms): number => {
     switch (e._tag) {
       case "Boom": return e.n
       case "Bam": return -e.n
     }
   }
   ```

   emits `if ((Union_Booms.tsTag e) == …) then return e.n …`: `e` is narrowed to the CLASS record (`t:…#Plain`), not the union's variant record (`t:…#BoomsBoom`), so the translator does not recognize the narrowing and projects `n` from `Union_Booms` (`Invalid field 'n'`). Same with a ternary `e._tag === "Boom" ? e.n : -e.n`, and with two classes of different fields (`{ n }` / `{ m }`). Either map the class-record narrowing onto the variant (the variant record and the class record have the same fields minus `_tag`) or refuse, located.

## Instructions

1. Refuse a method (and any declaration) whose parameter/`self` type is a refused class, located; add the case above as a row.
2. Make a tag-narrowed data-class value read its variant's fields (`match e with | .Boom v => v.n`, as for a plain `_tag` union), or refuse with a located code; rows against Node in real Lean for `switch` and the ternary.
3. Tests red on main; the corpus stays byte-identical unless a corpus declaration changes (then regenerate with the generators and the verify digest).

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-impl-p250 · created
- Found writing the T-P2-50 rows: `classes.ts#Named` (methods extracted, `Record_Named` undeclared) and a data-class union `switch` (`boomN`), both with plain names — neither is a name-from-text bug, so T-P2-50's rows avoid them (TSIR-level class assertions; a tag switch returning constants).

### 2026-09-30 · claude-reviewer-p250 · todo → todo (extended)
- Two more emissions that do not elaborate, found by the T-P2-50 review probes (plain `kind` unions, no data classes, independent of keys), both LOUD: (3) a union's common field read without narrowing, `u.x` (and `u["x"]`) with `type U = { kind: "a"; x: number } | { kind: "b"; x: number }`, emits the projection `u.x` on `Union_U` (`Invalid field 'x'`); (4) an object literal whose tag is a union-typed value, `const t: "a" | "b" = …; const u: U = { kind: t, x: n }`, is built as the synthesized `Shape_kind_x` record and passed where `Union_U` is expected (`Application type mismatch`). Either emit them (a `match` over the variants; a `match` on the tag value) or refuse, located; rows against Node in real Lean. Not in T-P2-EXIT's depends_on (loud, not a divergence class).
