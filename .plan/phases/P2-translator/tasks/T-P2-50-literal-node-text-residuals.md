---
id: T-P2-50
title: "An object-literal computed key `[k]` is read as the identifier's TEXT `k` (SILENT: `{ [p]: 1, [q]: 2 }` with `p = \"q\"`, `q = \"p\"` swaps the fields in Lean), string-literal NODE texts still read over the BOM-dropping API wire (object-literal and destructuring keys, Effect tags/keys), and declaration names reach docstrings raw"
phase: P2
lane: front
status: in-progress
owner: claude-impl-p250
claimed_at: 2026-09-30T10:48:02Z
size: M
priority: critical-path
depends_on: [T-P2-47, T-P2-46, T-P2-48]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/types.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/front/test/fixtures/literal-node-text/**"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/stmt.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-53-refused-owner-lean-errors.md"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-50 — Literal node texts and checker property names: the T-P2-47 residuals

> **Status:** `in-progress` · **Size:** M · **Lane:** front · **Priority:** critical-path (a silent wrong-meaning bug, step 0)
> **Found by:** the T-P2-47/T-P2-46 review (omp-reviewer-3, 2026-09-30), reviewer probe on the T-P2-46 stack (extract → emit → real Lean vs fresh Node). Step 0 found by T-P2-48 (claude-impl-48) and shown silent by its review (claude-reviewer-48, 2026-09-30).

## Goal

Every object-literal key is the key JavaScript uses (a computed key is its expression's VALUE, never its text), every string-literal node the front-end reads takes its value from `exactLiteralText` (never the API's `node.text`), and every property name the checker reports with U+FFFD is recovered or refused with a located code (T-P2-48). No Lean elaboration error stands in for a refusal.

## Why (measured)

**SILENT (step 0).** `propertyNameText` (`packages/front/src/lower/expr.ts`) reads a `ComputedPropertyName` as its expression's `text`. For `[p]` that is the identifier's NAME `p`, not its value. The same function names shorthand, destructuring and parameter bindings. Reviewer probe on the T-P2-48 branch (extract → emit → real Lean vs fresh Node):

```ts
const p = "q"
const q = "p"
interface PQ { readonly p: number; readonly q: number }
export const swapP = (n: number): number => {
  const o: PQ = { [p]: n, [q]: n + 1 }
  return o.p
}
```

The emitted `let o := ({ p := n, q := add_1 } : Record_PQ); return o.p` elaborates. `swapP 0` is `0` in Lean and `1` in Node (6/6 rows disagree, no error, no refusal). When the key texts do not happen to cover the literal's fields, the result is LOUD instead: `{ [KEY]: n }` with `KEY = "a"` fails with `Fields missing: a`, and a computed key into an index signature is refused TSL-E214. A key whose expression is not an identifier (`[o.k]`) becomes the raw source text `[o.k]`.

T-P2-47 cooks string-literal EXPRESSIONS and template parts from source, because the TS 7 API decodes node `text` per segment with a `TextDecoder` that drops a leading U+FEFF. Other readers of the same node kind still use `node.text`:

- `propertyNameText` (`packages/front/src/lower/expr.ts`): object-literal keys, destructuring keys, parameter binding names. Probe: `const o: { readonly "﻿a": number; readonly a: number } = { a: 2, "﻿a": 1 }; return o.a` — Node 2; emitted Lean fails with `Fields missing: «﻿a»` (both keys became `a`). LOUD today, but only because the record constructor checks field coverage.
- `stringLiteral` in `packages/front/src/adapters/effect.ts`: service keys, `Data.TaggedError(...)`/`catchTag(...)` tags (not probed: a leading-BOM tag would drop the BOM, while an expression literal `e._tag === "﻿…"` compares the exact units).

Plain record property names (`{ readonly "\uD800": number }`) arrive from the checker as U+FFFD (three per lone surrogate). **Superseded by T-P2-48:** such names are now recovered from the declarations of the property (`exactPropertyName`) on the record, interface, intersection and union paths, and refused TSL-E100, located, only when no declaration spells them (a mapped type's property).

`emit.ts` writes `decl.name` raw into docstrings (`/-- \`Record\uD800\`: the canonical shape …`), so a lone surrogate in a synthesized name reaches the file as U+FFFD — inside a comment only, but the only place emitted text is not exact; `docCommentText` exists for this.

## Instructions

0. (SILENT, first.) An object-literal key is its JavaScript key. A computed key takes the value of its expression's string (or number) literal TYPE, through `exactStringLiteralOf` (T-P2-48) for strings, so `[p]` with `const p = "q"` is `q`. A computed key whose type is not a single literal is refused with a located code, never its text. Apply the same to destructuring and parameter binding names read through `propertyNameText`. Add the probe above (and the swapped variant `swapQ`) as Node-vs-Lean rows.
1. Replace every `node.text` read of a `StringLiteral`/`NoSubstitutionTemplateLiteral` node in the front-end with `exactLiteralText` (grep `SyntaxKind.StringLiteral` and the `text` reads in `lower/expr.ts`, `adapters/effect.ts`).
2. ~~Refuse (TSL-E100) a record whose checker property name is not `checkerTextIsExact`, in the plain record mapping.~~ Superseded by T-P2-48 (recovered, or refused TSL-E100 located when no declaration spells the name). Nothing to do.
3. Route every `decl.name` in emitted docstrings through `docCommentText`. Since T-P2-48 this matters more: recovered names reach docstrings. `packages/translate/test/checker-string-fidelity.test.ts` pins 18 such comment lines and must be updated to 0.
4. Tests: the probes above (step 0 included), each against Node in real Lean or refused with a located code, and red on main. The corpus stays byte-identical.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer-3 · created
- Probe: reviewer fixture (`objBomA`/`objBomB`, `LoneKey`/`loneKeyLit`, `destructLone`/`twoLone` — the destructuring ones are refused TSL-E230) on the T-P2-46 branch after T-P2-47's merge; the emitted text's docstrings hold `Record\uD800`-style names.

### 2026-09-30 · claude-reviewer-48 · todo → todo (extended)
- Step 0 added: an object-literal computed key read as its identifier's text is a SILENT wrong-meaning bug (reviewer probe `swapP`/`swapQ` on the T-P2-48 branch: the Lean elaborates and disagrees with Node on 6/6 rows). Priority raised to critical-path, and T-P2-EXIT now depends on this task. `depends_on` gains T-P2-48 (`exactStringLiteralOf`, `exactPropertyName`).
- Step 2 superseded by T-P2-48 (names recovered, or refused TSL-E100 located).
