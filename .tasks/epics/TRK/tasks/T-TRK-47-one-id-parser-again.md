---
id: T-TRK-47
title: "No source outside `ids.ts` parses a TSIR id by hand, and a guard test keeps it so"
phase: TRK
lane: front
status: in-progress
owner: wf134-impl-T-TRK-47
claimed_at: 2026-12-23T12:34Z
size: S
priority: normal
depends_on: [T-P6-60, T-P6-84, T-P6-91, T-P6-101]
human_gate: null
touches:
  - "packages/translate/src/translation.ts"
  - "packages/translate/src/model-run.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/backward-mode.ts"
  - "packages/drt/src/run.ts"
  - "packages/cli/src/commands/verify.ts"
  - "packages/cli/src/claims.ts"
  - "packages/front/src/throws.ts"
  - "packages/front/src/lower/expr.ts"
  - "scripts/lib/census-generality.mjs"
  - "packages/tsir/src/clock.ts"
  - "tests/id-grammar-guard.test.ts"
  - "tests/id-grammar-callers.test.ts"
  - "packages/translate/test/id-grammar-names.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05, D-10]
findings: [C05.3]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-47 — No source outside `ids.ts` parses a TSIR id by hand, and a guard test keeps it so

> **Filed 2026-12-22 under PROTOCOL §6 step 5** by `wf130-impl-T-TRK-EXIT` on `main`, from T-TRK-EXIT's re-check of every finding on `main` `d0e3fd07f` (D-01 §6, FINAL.md §6(a)). It is filed in TRK because the finding's own epic exit is `done` and a `done` task cannot depend on an open one (V3); T-TRK-EXIT depends on it.

## Goal
`packages/tsir/src/ids.ts` is the only parser of `v:`, `t:` and `l:` ids again, as its header says. A guard test fails when a new hand parse appears.

## Why
C05.3 ("About six places re-parse `v:` id strings") was closed by T-NAME-01, T-OUT-02, T-OUT-05, T-OUT-09 and T-OUT-10. T-OUT-05's acceptance command now prints matches again on `main` `d0e3fd07f`, because nothing in `pnpm check` runs it:

| Site | Parse | Added by |
|---|---|---|
| `packages/translate/src/translation.ts:161` | `m.slice(m.indexOf("#") + 1)` | T-OUT-13 |
| `packages/translate/src/funs.ts:324`, `:449` | `target.slice(target.indexOf("#") + 1)` | T-OUT-18, T-OUT-15 |
| `packages/translate/src/model-run.ts:700`, `:937` | `id.slice(id.indexOf("#") + 1)`; `:930` `ref.slice(2)` | T-OUT-17 |
| `packages/translate/src/backward-mode.ts:152` | `.replace(/^l:/, "")` | T-OUT-03 |
| `packages/cli/src/claims.ts:1052` | `moduleOfId`, a second `idModule` | T-CLAIM-05 |
| `packages/cli/src/commands/verify.ts:456` | `d.decl.slice(d.decl.indexOf("#") + 1)` | T-P5-12 |
| `packages/drt/src/run.ts:1567` | `moduleOfKey`, a second `idModule` | T-P4-13 |
| `packages/front/src/throws.ts:207` | `type.decl.slice(type.decl.indexOf("#") + 1)` | T-P6-17 |
| `packages/front/src/lower/expr.ts:1286` (and `:1249`) | `.slice("v:".length).split("#")[0]`; `slice("t:".length)` | T-P6-09 |
| `scripts/lib/census-generality.mjs:242` | `indexOf("#")` on a declaration id | T-P6-02 |

No wrong output is known. The copies differ from `idModule`/`idName` on malformed ids, which is how the numbered-local message defect of T-OUT-09 arose.

## Findings addressed
- C05.3: closed again, in full.

## Decision
- D-05 and D-10 §2: `ids.ts` is the only parser of `v:`/`t:`/`l:` ids. Not re-decided here.

## Read first
- `packages/tsir/src/ids.ts` (header, `idModule`, `idName`); T-OUT-05 and T-OUT-09 (the same migration, its acceptance commands and its message pins).

## Deliverables
- Every site above reads `idModule` / `idName` (re-run the commands of the acceptance after T-P6-60 merges: it edits `funs.ts`, `lower/expr.ts` and `drt/src/run.ts`, so lines move and a new site may appear). `moduleOfId` and `moduleOfKey` are deleted.
- `tests/id-grammar-guard.test.ts`: scans `packages/*/src` and `scripts` for the patterns of the acceptance, allows `packages/tsir/src/ids.ts` and `packages/tsir/src/schema.ts` (the id validator) by name, and shows each pattern red on a planted line.

## Instructions
1. Migrate one site at a time. Where the old code accepts an id with no `#` (`moduleOfId`), keep the outcome for that input explicitly and test it.
2. The register id `s:${d.decl.slice(2)}.<param>` (`verify.ts:462`) changes a prefix and parses nothing: leave it, or list it in the guard with the reason. Its text is in the committed digest, so it must not change.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/id-grammar-guard.test.ts`.
- **Deleted:** none.
- **Kept unchanged (regression guards):** every message and digest expectation.

## Acceptance criteria
- [ ] `rg -n -e "indexOf\(['\"]#" -e "split\(['\"]#" -e "\[\^#\]" packages/*/src scripts --glob '!packages/tsir/src/ids.ts' --glob '!packages/tsir/src/schema.ts'` → only lines that parse no TSIR id, each named in the handoff (today: `scripts/check-harness.mjs:56`, a link target, and `scripts/mutation-policy.mjs:387`, a heading)
- [ ] `rg -n "moduleOfId|moduleOfKey" packages/*/src` → no match
- [ ] `npx vitest run tests/id-grammar-guard.test.ts packages/tsir/test/ids.test.ts` → exit 0; each guard pattern is killed by a planted violation
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `lean-names.ts` `localName` is not `idName`: it keeps `x#2` on purpose (its comment says why). Do not migrate it.

## Out of scope
- `x:`/`lib:` built-in ids (`builtins/ref.ts`, check-step 83).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
