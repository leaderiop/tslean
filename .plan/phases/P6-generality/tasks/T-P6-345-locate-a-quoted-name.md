---
id: T-P6-345
title: "A failed proof that names a generic instance is reported with no TypeScript declaration"
phase: P6
lane: evidence
status: in-progress
owner: obj-O9
claimed_at: 2026-12-29T00:42Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/cli/src/pipeline/locate.ts"
  - "packages/cli/src/pipeline/lean-names.ts"
  - "vitest.config.ts"
  - "packages/cli/src/lean/source-scan.ts"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/test/locate-quoted-name.test.ts"
kpis: []
adrs: []
evidence: []
---

# T-P6-345 — A failed proof that names a generic instance is reported with no TypeScript declaration

> **Filed 2026-12-26 by wf194-impl-T-P6-309**, found while the reader of `name-capture.test.ts` was fixed.

## Goal
`locateLean` lists every declaration the enclosing Lean declaration names, also one with a quoted name, and none that only a string or a comment holds.

## Why
`packages/cli/src/pipeline/locate.ts` reads the text of a proof with `/--.*$/` removed and then the pattern `[A-Za-z_][A-Za-z0-9_'.]*`. The pattern has no `«…»`, so a quoted name is never found; the comment pattern also cuts a line at a `--` in a string or in a quoted name. Measured with `locateLean` on two proof files:
- `theorem t : TsLeanCorpus.A.«lit__lit("a")» = 1` → `ts: []`, expected the declaration;
- `theorem t : TsLeanCorpus.A.plain "a -- b" = TsLeanCorpus.A.after` → only `plain`, expected `plain` and `after`.

The verdict is right, only the location is missing: no false claim.

## Read first
- `packages/cli/src/pipeline/locate.ts`, `locateLean`
- `packages/translate/test/name-capture.test.ts`, `codeOf` and `COMPONENT`: the one-pass reader of emitted Lean

## Deliverables
- `packages/cli/src/pipeline/locate.ts`: the text is read in one pass
- `packages/cli/test/locate-quoted-name.test.ts`

## Instructions
1. Read the text in one pass in which a quoted name, a string, a line comment and a block comment are each one token; a name is components, quoted or plain (every letter Lean allows, not only ASCII), joined by dots.
2. Read the name of the theorem (`DECL_START`) by the same rule: a quoted one may hold a space or a bracket.

## Acceptance criteria
- [ ] the two examples above give the expected declarations, as do a quoted name with `--`, a name in a string and a name in a block comment (not listed) — `npx vitest run packages/cli/test/locate-quoted-name.test.ts` → exit 0, red before the change
- [ ] each alternative of the reader, removed by hand, is killed by a row
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Pitfalls
- A test that spawns no process needs no entry in `SPAWNING_TESTS`.

## Out of scope
- The readers of the translator's tests.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
