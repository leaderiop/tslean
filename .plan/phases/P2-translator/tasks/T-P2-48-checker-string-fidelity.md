---
id: T-P2-48
title: "Literal-union members, tags and property names the checker reports with U+FFFD are refused (T-P2-47): recover their exact units from the declaring nodes"
phase: P2
lane: front
status: in-progress
owner: claude-impl-48
claimed_at: "2026-09-30T18:00:00Z"
size: M
priority: normal
depends_on: [T-P2-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/src/mono.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/checker-string-fidelity/**"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/checker-string-fidelity.test.ts"
  - "packages/translate/test/lone-surrogate-literals.test.ts"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-48 — Checker string fidelity

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** normal
> **Found by:** T-P2-47 (omp-translate-47, 2026-09-30), lone-surrogate and BOM probes.

## Goal

Every string the front-end takes from the checker API (a string literal type's `value`, a property symbol's `name`, a discriminant tag) is the exact UTF-16 code-unit sequence of the source, or the declaration is refused with a located code.

## Why (measured, typescript@7.0.2, real pipeline)

Checker strings (a literal type's `value`, a property name) arrive with a lone surrogate replaced by U+FFFD (`"\uD801"` as three U+FFFD); a leading U+FEFF survives there (probed: a `{ kind: "\uFEFFa" }` tag keeps it). The AST side is different: node `text` is decoded per segment by `Wtf8Decoder` (`dist/api/node/wtf8.js`, a `TextDecoder` without `ignoreBOM`, `node.js:285`), which drops a leading U+FEFF — T-P2-47 fixed that by cooking literal text from the source (`lower/literal-text.ts`).

T-P2-47 refuses (LOUD) every checker string holding U+FFFD that is not typed at its own literal node (`checkerTextIsExact`: TSL-E100 / TSL-E103). That refusal is over-broad: a literal union `"\uD800" | "ok"`, a tag `kind: "\uD801"`, a property named `"\uD800"`, and any of these holding a genuine U+FFFD, are refused where the source determines them exactly.

## Instructions

1. Recover the exact value from the declaring node: a union member's `LiteralType` node (`memberNodes` of the literal-union / `mapDiscriminatedUnion` paths; members are a set, so an order-free match of the inexact checker values against the cooked node texts suffices), a tag property's declaration type node, a quoted property name node (`exactLiteralText`). Refuse only where no node determines the value.
2. Tests: `"\uD800"`, `"\uFFFD"`, `"\uFEFFa"` as literal-union members, tags and property names, each through extract→emit→`lake env lean` against Node; the corpus byte-identical.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-translate-47 · created
- Probe: `packages/translate/test/fixtures/lone-surrogate-literals/input.ts` (`Mark`, `Shape`: refused TSL-E103 on T-P2-47); the BOM drop reproduced on `"﻿"` expression literals before T-P2-47's source cooking.
