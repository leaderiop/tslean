---
id: T-P2-46
title: "A TypeScript name spelled like a Lean token (`mut`, `unless`, `Type`, `local`, `using`, `sorry`, `λ`…) or holding a letter Lean does not accept (Cyrillic, fullwidth) emits Lean that does not parse"
phase: P2
lane: translate
status: done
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

- [x] every row agrees with Node in the real Lean compiler
- [x] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` (byte-identical, or each change explained)
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · omp-reviewer · created
- Probe: 65 spellings × {local, parameter} + 18 module functions through `extractProgram` → `emitFunctions` → `lake env lean` with `#guard` rows against Node, on the T-P2-40 review worktree; the token dump by `Lean.Parser.getTokenTable` under `open TsLean`.

### 2026-09-30T16:45Z · omp-translate-47 · in-progress → review
- Branch stacked on `tsl/T-P2-47-lone-surrogate-literals` (both touch `print.ts`/`expr.ts`; merge T-P2-47 first, then this rebases cleanly); `depends_on` gains T-P2-47.
- Did: `scripts/gen-lean-tokens.mjs` dumps `Lean.Parser.getTokenTable` (`findPrefix ""`) in a file importing `TsLean`, `TsLean.Value`, `TsLeanCorpus.External`, `TsLeanCorpus.Shapes` with `open TsLean`, keeps the tokens spelled only with Lean identifier characters (223), sorts them by code unit, writes `packages/translate/src/lean-tokens.ts` (`--check` compares). `names.ts`: ONE escaping function `mangleIdent` over `isPlainLeanIdent` (Lean's `isIdFirst`/`isIdRest` incl. `isLetterLike` without λ Π Σ and the subscripts; `_`; every token), the hand-written keyword lists of `names.ts` and `print.ts` deleted; `print.ts` `escapeIdent` calls it (an already-quoted segment stays). Quoting is injective: `«`, `»`, `⟪`, C0/DEL and lone surrogates inside a quoted name are spelled `⟪XXXX⟫` (before, a field named `«from»` was emitted as itself and met the quoted keyword `from`; names.test.ts's collision row now asserts they are apart). Bigint concatenation: `toString` → `Int.repr` (`Int` is already emitter vocabulary; same digits as `ToString Int`).
- Acceptance: `pnpm vitest run packages/translate/test/lean-reserved-names.test.ts` → 4 passed: (1) `gen-lean-tokens.mjs --check` agrees with the toolchain; (2) every identifier-like token that is a legal JS binding name plus a 25-name Unicode sample (λ Σ Π α ε Ω ℕ 𝒳 nоne ｎｏｎｅ café 日本 ª ǅ Ⅷ $ $x a$b _ __ _x x_ ÿ ʰ ⅽ) — 211 names after deduplication (`_` is both), incl. the reviewer's 31 — each as a module function, a parameter, a local and a callee: 844 `#guard` rows agree with fresh Node in real Lean; (3) a record with fields `mut Type λ nоne ｎｏｎｅ "with space" "a»b"` built and summed, `bigConcat` at 0/42/-7, a function `unless(sorry)` with locals `nomatch`, `Σ`: 8 rows agree; (4) unit rows (every token quoted, plain names kept, injectivity). Failing-first (T-P2-47's names/print/expr, same guards): tests (2) and (3) fail with 116 Lean errors. Name-capture validator covers the new fixture (bigint concatenation included) → pass.
- Gates: `pnpm check` → exit 0 (first run: the `termination_by`/`decreasing_by` source grep of funs.test.ts hit the generated table — it now exempts `lean-tokens.ts` only while a structural check proves it pure data (one `export const` of string entries); and `smt/check-isolation` timed out at 120 s under load, passed on re-run at load 3); `pnpm tsc -p packages/tsconfig.json` → 0; `gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids,lean-tokens}.mjs --check` twice → 0; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 0; `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples → 0; `pnpm ts-lean verify --gate --report <scratchpad> --digest packages/cli/test/golden/corpus.report.digest.json` → 0, digest unchanged; `check-plan` → 0.
- Lean output change (corpus regenerated with the generator): `lean/TsLeanCorpus/Apps/TaggedDataUnion.lean` `missingAttribute`: `return self.attribute` → `return self.«attribute»` (`attribute` is a token; same field, the shape already declared it `«attribute»`). No merged TsLeanProofs statement mentions it (the legacy `proof/Proof/TaggedDataUnion.lean` is a different pipeline); proofs build unchanged.
- Dropped from the old lists (no longer quoted, since Lean reads them as identifiers): `main init constant funext simp omega decide rcases split cases intro intros exact apply refine obtain assume begin universe_variables class_inductive mixfix …` — no corpus name changed by it.
- Open: T-P2-49 (filed): `r["with space"]` on a record emits `Array.atIndex` (loud). Dotted tokens (`TsLean.Record.update`) cannot be a single TS name and are not in the table.

### 2026-09-30 · omp-reviewer-3 · review → done
- Rebased on main 8014b46a (after T-P2-47's merge; the stacked T-P2-47 commits and the claim merge dropped as already applied; clean).
- Gate edit (funs.test.ts): the exemption covers the file `lean-tokens.ts` only, every other translator source is still grepped for `termination_by`/`decreasing_by`, and `gen-lean-tokens.mjs --check` (lean-reserved-names.test.ts, in `pnpm check`) pins the file's bytes to the toolchain's table. But the structural check itself skipped every line starting with `/**` or ` *`: a line `/** x */ export const EVIL = (): string => "termination_by"` appended to the table PASSED it (measured). Reviewer fix (f6338ab3): a line is comment only when all of it is — `//` lines, or `/** … */` block lines (continuations inside an open block, `*/` only at the end); the same injected line now fails (`nothing follows */`), the committed table passes, funs.test.ts 14/14. As before, the grep is a marker grep: it cannot see a marker built at run time (from the table or by concatenation), in any file — the emitted-text gates are the real guard.
- Injectivity (own property test, seed 0x5eed2466): 3000 distinct names — all 223 tokens, fixed edge cases (`""`, `_`, `«x»`, `«from»`, `a.b`, `.`, `⟪00AB⟫x⟪00BB⟫`, lone and paired surrogates) and random strings over ASCII, `«`, `»`, `⟪`, `⟫`, escape look-alikes, C0/DEL/newline, lone high/low surrogates, astral, λ Π Σ, Greek/Coptic/letter-like/subscripts, Cyrillic/fullwidth/CJK, BOM, U+FFFD, LS, `/-`, `-/`, `--` — 3000 distinct spellings, none with a control character or lone surrogate, no quoted body equal to another name's plain spelling; all 3000 as `def`s in one Lean namespace plus a `#guard` each → elaborates (no "already declared", every guard holds).
- `self.«attribute»` (TaggedDataUnion): `set_option pp.all true` prints the new `missingAttribute` and the old body (`self.attribute`) identically (`Shape_tag_attribute_27b1cec6.attribute self`), `rfl` proves them equal, and `TsLeanProofs.EffectDataGuards.missingAttribute_eq` builds unchanged.
- Probe on this stack (the T-P2-47 reviewer fixture + 4 rows): the 34 literal rows agree with Node; the BOM-tagged union constructors now parse and its 4 rows agree; plain records whose keys hold a lone surrogate or a leading BOM stay LOUD (`Field «���» has already been declared`, `Fields missing: «﻿a»`), destructuring such keys is refused TSL-E230 → filed T-P2-50 (front: literal node texts over the BOM-dropping wire, record property names with U+FFFD, raw names in docstrings).
- Gates on the rebased branch with the reviewer fix: `pnpm check` → exit 0 (10 min 03 s, load 19 → 5; 152 files / 4142 tests); tsc → 0; `gen-{corpus-lean,tsir-goldens,loop-examples,lean-grids,lean-tokens}.mjs --check` twice → byte-identical / 223 tokens match; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → ok; main's `check-lean-axioms` TsLean/TsLeanCorpus/TsLeanProofs/TsLean.Examples/TsLeanCorpus.Oracle → clean; `verify --gate --digest …` → pass, digest unchanged; check-registries/links/ccr/dod-table → 0; check-plan → 0.
- Decision: approved (with the reviewer fix), merged.
