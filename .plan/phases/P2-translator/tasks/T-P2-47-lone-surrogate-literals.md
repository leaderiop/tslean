---
id: T-P2-47
title: "A string literal holding a lone surrogate is emitted as a Lean string literal, where the surrogate becomes U+FFFD: a silent miscompilation"
phase: P2
lane: translate
status: in-progress
owner: omp-translate-47
claimed_at: "2026-09-30T12:00:00Z"
size: S
priority: critical-path
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/unions.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/tsir/src/value.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-48-checker-string-fidelity.md"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
  - "packages/translate/test/fixtures/lone-surrogate-literals/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-47 — Lone surrogates in string literals

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path
> **Found by:** the T-P2-39 review (omp-reviewer, 2026-09-30), thrown-value probes.

## Goal

A string literal of the source is emitted as the exact sequence of UTF-16 code units JavaScript gives it, lone surrogates included, everywhere a literal is emitted (expressions, `switch` cases, enum/literal-union members, oracle decoders), or the declaration is refused with a located code.

## Why (measured, real pipeline, real Lean)

`expr.ts` emits a string literal as `TsLean.JsString.ofUtf16 "<lit>"`. A Lean string literal cannot hold a lone surrogate; the emitted file carries U+FFFD instead:

```ts
export function surrogateEq(s: string): boolean {
  return s === "\uD800"
}
```

`surrogateEq("\uD800")`: Node `true`, Lean `false` — SILENT (extracted, elaborates). `throw "\uD800x"` is thrown as `"�x"` (Node's DRT capture: `{"utf16":[55296,120]}`). The model's `JsString` holds the units exactly (a parameter carrying the same string agrees), so only the literal emission is wrong.

## Instructions

1. When a literal has a lone surrogate (`hasLoneSurrogate`, `@ts-lean/tsir`), emit `(TsLean.JsString.ofUnits #[…])` (or a `{ units := #[…] }` term) with the exact units; audit every literal emission site (`lit(...)`, `JSON.stringify` into Lean text, enum members, oracle key decoders).
2. Tests: the probe above, a `switch` on a lone-surrogate case, a thrown literal compared with the DRT encoder's JSON, a literal-union member, each against Node in real Lean.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: reviewer harness (extract → emit → `lake env lean` `#guard` vs Node) on the T-P2-39/41 review stack; the literal emission is unchanged from main (`expr.ts` `case "str"`).
