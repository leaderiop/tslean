---
id: T-P2-50
title: "String-literal NODE texts still read over the BOM-dropping API wire (object-literal and destructuring keys, Effect tags/keys), plain-record property names reported with U+FFFD are not refused with a located code, and declaration names reach docstrings raw"
phase: P2
lane: front
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-47, T-P2-46]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/adapters/effect.ts"
  - "packages/front/src/types.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/test/literal-node-text.test.ts"
  - "packages/translate/test/fixtures/literal-node-text/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-50 — Literal node texts and checker property names: the T-P2-47 residuals

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** the T-P2-47/T-P2-46 review (omp-reviewer-3, 2026-09-30), reviewer probe on the T-P2-46 stack (extract → emit → real Lean vs fresh Node).

## Goal

Every string-literal node the front-end reads takes its value from `exactLiteralText` (never the API's `node.text`), and every property name the checker reports with U+FFFD is refused with a located code (or recovered, T-P2-48) — no Lean elaboration error stands in for a refusal.

## Why (measured)

T-P2-47 cooks string-literal EXPRESSIONS and template parts from source, because the TS 7 API decodes node `text` per segment with a `TextDecoder` that drops a leading U+FEFF. Other readers of the same node kind still use `node.text`:

- `propertyNameText` (`packages/front/src/lower/expr.ts`): object-literal keys, destructuring keys, parameter binding names. Probe: `const o: { readonly "﻿a": number; readonly a: number } = { a: 2, "﻿a": 1 }; return o.a` — Node 2; emitted Lean fails with `Fields missing: «﻿a»` (both keys became `a`). LOUD today, but only because the record constructor checks field coverage.
- `stringLiteral` in `packages/front/src/adapters/effect.ts`: service keys, `Data.TaggedError(...)`/`catchTag(...)` tags (not probed: a leading-BOM tag would drop the BOM, while an expression literal `e._tag === "﻿…"` compares the exact units).

Plain record property names (`{ readonly "\uD800": number }`) arrive from the checker as U+FFFD (three per lone surrogate). T-P2-47 refuses such names on the union and intersection paths only; on the record path the field is emitted as `«���»`: two such fields fail with `Field … has already been declared`, an object literal with the exact key fails with `Fields missing` — LOUD, but not a located refusal. (T-P2-48 plans to recover these names; until then they should be refused TSL-E100 like the other paths.)

`emit.ts` writes `decl.name` raw into docstrings (`/-- \`Record\uD800\`: the canonical shape …`), so a lone surrogate in a synthesized name reaches the file as U+FFFD — inside a comment only, but the only place emitted text is not exact; `docCommentText` exists for this.

## Instructions

1. Replace every `node.text` read of a `StringLiteral`/`NoSubstitutionTemplateLiteral` node in the front-end with `exactLiteralText` (grep `SyntaxKind.StringLiteral` and the `text` reads in `lower/expr.ts`, `adapters/effect.ts`).
2. Refuse (TSL-E100, message as on the union path) a record whose checker property name is not `checkerTextIsExact`, in the plain record mapping.
3. Route every `decl.name` in emitted docstrings through `docCommentText`.
4. Tests: the probes above, each against Node in real Lean or refused with a located code; the corpus byte-identical.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer-3 · created
- Probe: reviewer fixture (`objBomA`/`objBomB`, `LoneKey`/`loneKeyLit`, `destructLone`/`twoLone` — the destructuring ones are refused TSL-E230) on the T-P2-46 branch after T-P2-47's merge; the emitted text's docstrings hold `Record\uD800`-style names.
