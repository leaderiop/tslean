---
id: T-P2-49
title: "A string-keyed element access on a record (`k[\"with space\"]`) is emitted as `TsLean.Array.atIndex` over the record: Lean that does not elaborate"
phase: P2
lane: translate
status: done
owner: null
claimed_at: null
size: S
priority: normal
depends_on: [T-P2-46]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/record-string-key.test.ts"
  - "packages/translate/test/fixtures/record-string-key/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-49 — String-keyed element access on a record

> **Status:** `done` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P2-46 (omp-translate-47, 2026-09-30), quoted-field probes.

## Goal

`r["name"]` on a record whose type has the property `name` (a quoted name such as `"with space"` or `"a»b"`, or any name) is emitted as the field projection `r.«…»` (spelled by `mangleIdent`), exactly like `r.name`; any other element access on a record is refused with a located code.

## Why (measured, real pipeline)

```ts
export type Knobs = { readonly "with space": number }
export const read = (k: Knobs): number => k["with space"]
```

emits `TsLean.Array.atIndex k (TsLean.JsString.ofUtf16 "with space")` followed by `getDM (failModel …)`: `atIndex` takes an array, so the module does not elaborate. LOUD (the declaration's module fails), never silent; but a record field whose name is not an identifier can only be read this way.

## Instructions

1. In `expr.ts` (element access), when the object's type is a record (or a union variant narrowed to one) and the index is a string literal naming one of its fields, emit the projection; otherwise refuse (TSL-E5xx, located).
2. Tests: reads of `"with space"`, `"a»b"`, `"mut"`, a lone-surrogate key against Node in real Lean; a non-literal key refused.

## Acceptance criteria

- [x] every row agrees with Node in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-translate-47 · created
- Probe: `packages/translate/test/fixtures/lean-reserved-names/input.ts` with `k["with space"]` read in `sumKnobs` (removed from the fixture; the record's construction with those fields is covered there).

### 2026-09-30T15:30Z · claude-reviewer-p250 · todo → done
- Done by **T-P2-50** (merged with it): an element access on a record or a tagged union reads the field its key denotes (`recordElementKey`, `packages/front/src/lower/expr.ts`; also for assignment targets, `o[p] = v` being `o.q = v`), the key being the value its constants compute; a key the record does not declare, a key the constants do not fix, or an enum value is refused TSL-E214, located (a front-end code rather than a TSL-E5xx: the refusal happens at lowering). Rows in `packages/translate/test/literal-node-text.test.ts`: `knobs` (`"with space"`, `"a»b"`, `mut`, a lone-surrogate key, against Node in real Lean), `elemLit`/`elemComputed`/`elemOptional`, `elemUnion` (a non-literal key, refused located). `gen-corpus-lean --check` → 0; `pnpm check` → 0.
