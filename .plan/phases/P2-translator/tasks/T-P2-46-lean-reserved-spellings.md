---
id: T-P2-46
title: "A TypeScript name spelled like a Lean token (`mut`, `unless`, `Type`, `local`, `using`, `sorry`, `λ`…) or holding a letter Lean does not accept (Cyrillic, fullwidth) emits Lean that does not parse"
phase: P2
lane: translate
status: in-progress
owner: omp-translate-47
claimed_at: "2026-09-30T15:10:00Z"
size: S
priority: normal
depends_on: [T-P2-40, T-P2-47]
human_gate: null
touches:
  - "packages/translate/src/names.ts"
  - "packages/translate/src/print.ts"
  - "packages/translate/src/lean-tokens.ts"
  - "scripts/gen-lean-tokens.mjs"
  - "packages/translate/src/expr.ts"
  - "packages/translate/test/names.test.ts"
  - "packages/translate/test/funs.test.ts"
  - ".plan/phases/P2-translator/tasks/T-P2-49-record-string-key-access.md"
  - "lean/TsLeanCorpus/Apps/TaggedDataUnion.lean"
  - "packages/translate/test/lean-reserved-names.test.ts"
  - "packages/translate/test/fixtures/lean-reserved-names/**"
kpis: [TSL-S1]
adrs: []
evidence: []
ccr: null
---

# T-P2-46 — Escape every Lean token and every non-Lean letter in emitted names

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** the T-P2-40 review (omp-reviewer, 2026-09-30), keyword probes.

## Goal

Every TypeScript identifier (local, parameter, module function or constant, field) is emitted as a Lean identifier that parses and names the same binding: guillemet-escaped exactly when Lean's tokenizer (with the corpus header, `open TsLean`, active) would not read it as one identifier.

## Why (measured on the T-P2-40 review worktree, real pipeline, real Lean)

`names.ts` `needsEscaping` escapes a hand-written keyword list and treats every character `\u0080-￿` as an identifier character. 65 spellings as a local and a parameter, 18 as a module function (148 rows): 34 agree with Node; 31 produce Lean that does not parse — `mut unless Type Prop Sort nomatch nofun λ Σ Π termination_by decreasing_by partial_fixpoint local opaque noncomputable using sorry omit include scoped initialize builtin_initialize meta nat_lit show_term dbg_trace haveI letI` and `nоne` (Cyrillic о), `ｎｏｎｅ` (fullwidth). The token table of the pinned toolchain with `open TsLean` holds many more identifier-like tokens (`throwError`, `matches`, `until`, `while`, `repeat`, `invariant`, `hiding`, `renaming`, `seal`, `unseal`, `bif`, `nonrec`, `exists`, `forall`, `StateRefT`, `TsLean.Record.update`…). LOUD, never silent (every such name has a binding site that fails), but one such name fails the whole emitted module. `print.ts` `escapeIdent` keeps a second, different list.

## Instructions

1. Generate the reserved set from the pinned toolchain: a Lean metaprogram dumps `Lean.Parser.getTokenTable` (`findPrefix ""`) in an environment importing `TsLean`, `TsLean.Value`, `TsLeanCorpus.External`, `TsLeanCorpus.Shapes` with `open TsLean`; a generator writes `packages/translate/src/lean-tokens.ts` (`--check` mode, deterministic). One escaping function for `names.ts` and `print.ts`.
2. Escape a name whose characters are not all Lean identifier characters (ASCII letters, digits, `_`, `'`, and Lean's `isLetterLike`/subscript ranges), `_` alone, and every token.
3. The emitter's unqualified vocabulary: the bigint concatenation of T-P2-41 writes `toString` unqualified (outside `EMITTER_VOCABULARY`); qualify it (`ToString.toString`) or add it, and extend the name-capture validator to a fixture that exercises it.
4. Tests: the 148 rows above against Node in real Lean (each agrees), and a check that the committed table equals the toolchain's.

## Acceptance criteria

- [ ] every row agrees with Node in the real Lean compiler
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (byte-identical, or each change explained)
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: 65 spellings × {local, parameter} + 18 module functions through `extractProgram` → `emitFunctions` → `lake env lean` with `#guard` rows against Node, on the T-P2-40 review worktree; the token dump by `Lean.Parser.getTokenTable` under `open TsLean`.
