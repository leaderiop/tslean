---
id: T-P2-48
title: "Strings the TS 7 checker API returns (literal type values, property names) drop a leading U+FEFF and turn lone surrogates into U+FFFD: recover them from source or refuse"
phase: P2
lane: front
status: todo
owner: null
claimed_at: null
size: M
priority: critical-path
depends_on: [T-P2-47]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/lower/literal-text.ts"
  - "packages/front/test/checker-string-fidelity.test.ts"
  - "packages/front/test/fixtures/checker-string-fidelity/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-48 — Checker string fidelity

> **Status:** `todo` · **Size:** M · **Lane:** front · **Priority:** critical-path
> **Found by:** T-P2-47 (omp-translate-47, 2026-09-30), lone-surrogate and BOM probes.

## Goal

Every string the front-end takes from the checker API (a string literal type's `value`, a property symbol's `name`, a discriminant tag) is the exact UTF-16 code-unit sequence of the source, or the declaration is refused with a located code.

## Why (measured, typescript@7.0.2, real pipeline)

The API decodes every string with `Wtf8Decoder` (`dist/api/node/wtf8.js`), a `TextDecoder` built without `ignoreBOM`: a U+FEFF at the start of each decoded segment is **dropped** (`dist/api/node/msgpack.js:40`, `node.js:285`). Checker strings also arrive with a lone surrogate replaced by U+FFFD (`"\uD801"` as three U+FFFD).

T-P2-47 fixed the AST side (literal text is cooked from the source, `lower/literal-text.ts`) and the literal type typed at its own node, and refuses a checker string holding U+FFFD (`checkerTextIsExact`: TSL-E100 / TSL-E103). Still open:

1. **SILENT:** a literal-union member or a discriminant tag whose value starts with U+FEFF (`{ kind: "﻿a" } | { kind: "b" }`) reaches TSIR as `"a"`: `tsTag` returns `"a"` while `x.kind === "﻿a"` compares against the exact expression literal — false in Lean, true in Node. Same for a property name starting with U+FEFF.
2. **LOUD but over-broad:** a literal-union member or tag holding a genuine U+FFFD is refused (the checker's image of it is indistinguishable from a lone surrogate's).

## Instructions

1. Recover the exact value from the declaring node: a union member's `LiteralType` node (`memberNodes` of `mapDiscriminatedUnion`/the literal-union path), a tag property's declaration type node, a property's name node (`exactLiteralText` for a quoted name). Where no node exists (a type computed across modules), refuse when the value could be inexact (empty-after-BOM cannot be detected, so refuse every checker-only string literal type unless a node confirms it), or make the adapter decode BOM-preserving (`tsapi.ts` is the only place allowed to touch `typescript/unstable/*`).
2. Tests: `"﻿a"` / `"\uD800"` / `"�"` as literal-union members, tags and property names, each through extract→emit→`lake env lean` against Node; the corpus byte-identical.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler, or is refused with a located code
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-translate-47 · created
- Probe: `packages/translate/test/fixtures/lone-surrogate-literals/input.ts` (`Mark`, `Shape`: refused TSL-E103 on T-P2-47); the BOM drop reproduced on `"﻿"` expression literals before T-P2-47's source cooking.
