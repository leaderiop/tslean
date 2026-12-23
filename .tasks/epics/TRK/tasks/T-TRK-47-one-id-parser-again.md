---
id: T-TRK-47
title: "No source outside `ids.ts` parses a TSIR id by hand, and a guard test keeps it so"
phase: TRK
lane: front
status: done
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
- [x] `rg -n -e "indexOf\(['\"]#" -e "split\(['\"]#" -e "\[\^#\]" packages/*/src scripts --glob '!packages/tsir/src/ids.ts' --glob '!packages/tsir/src/schema.ts'` → only lines that parse no TSIR id, each named in the handoff (today: `scripts/check-harness.mjs:56`, a link target, and `scripts/mutation-policy.mjs:387`, a heading)
- [x] `rg -n "moduleOfId|moduleOfKey" packages/*/src` → no match
- [x] `npx vitest run tests/id-grammar-guard.test.ts packages/tsir/test/ids.test.ts` → exit 0; each guard pattern is killed by a planted violation
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [x] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- `lean-names.ts` `localName` is not `idName`: it keeps `x#2` on purpose (its comment says why). Do not migrate it.

## Out of scope
- `x:`/`lib:` built-in ids (`builtins/ref.ts`, check-step 83).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-23T13:24Z · wf134-impl-T-TRK-47 · in-progress → review
- Did: every site of the table, plus one that appeared since the filing (`packages/tsir/src/clock.ts:105`, T-P6-60), reads `idModule` / `idName`; `moduleOfId` and `moduleOfKey` are deleted. `tests/id-grammar-guard.test.ts` scans `packages/*/src` and `scripts` for the acceptance's three patterns and four more (a strip of the kind by regular expression, by its length, after a kind test, or as `id.slice(2)`), with a planted red line for each and a named, reasoned exemption list whose entries must still match.
- Outcomes on ids `idModule` has no module for:
  - `claims.ts`: an id with no `#` keeps its outcome (the text after the kind), stated in the code and tested. An id with two `#` used to give the text up to the first `#`; it now gives all of the text after the kind.
  - `drt/src/run.ts`: such a key is unpinned, tested. A key with no kind (`a.ts#f`) was compared before; the DRT's keys are `v:` ids.
  - `census-generality.mjs`: it names nothing. An `x:pkg#ext` or two-`#` id used to give a name.
  - `front/src/lower/expr.ts`: only a source path that itself holds a `#` is affected (`isPathId` in `schema.ts` rejects its ids). Probed with a file `a#b.ts`: a method reading `this.<accessor>` was extracted with malformed ids and is now refused TSL-E217; `new C(…)` is TSL-E205 before and after.
- Message change: two translator messages name a numbered local by its source name (`x`, not `x#2`), as T-OUT-09 did for TSL-E313: the overlapping write-back places (TSL-E500, `backward-mode.ts`) and the reference run's read of an absent value (`model-run.ts`). No existing expectation was edited.
- Acceptance:
  - the first `rg` command → 2 lines, neither parses an id: `scripts/mutation-policy.mjs:387` (a heading), `scripts/check-harness.mjs:56` (a link target)
  - `rg -n "moduleOfId|moduleOfKey" packages/*/src` → no match (exit 1)
  - `npx vitest run tests/id-grammar-guard.test.ts packages/tsir/test/ids.test.ts` → exit 0, 24 passed; each pattern is red on its planted line
  - `gen-tsir-goldens.mjs --check` → exit 0, 53 goldens byte-identical; `gen-corpus-lean.mjs --check` → exit 0, 158 files byte-identical
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-plan.mjs` → exit 0
  - `pnpm check` exits 0: left unticked, deferred to §9 step 5
- Other gates: `check-front-hygiene.mjs` → exit 0; `gen-loop-examples.mjs --check` → exit 0; `check-plan.mjs --touches-diff T-TRK-47` → exit 0, 16 paths inside.
- Full check (§7 exceptions (a) `scripts/**` and (c) rewired call sites), once, on `d0ade0f5a`: `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; 18155 tests passed, 3 failed, all `evaluate-decision.differential`. baseline-only: yes. It ran the whole vitest suite of each touched package.
- Mutations (mutation → killing test), 19 killed of 19:
  - `clock.ts` `idName(use.target)` → the id → `front/test/clock-reads.test.ts`
  - `throws.ts` `idName(type.decl)` → the id → `front/test/mutation-specs-effects-throws.test.ts`
  - `funs.ts`, both `local` → the id → `translate/test/constant-calls-function.test.ts`
  - `model-run.ts` constant being evaluated, and constant read → the id → `translate/test/mutation-model-run-exprs.test.ts`; local read → `ref.slice(2)` → `translate/test/id-grammar-names.test.ts`
  - `translation.ts` `idName(m)` → the id → `translate/test/constant-calls-function.test.ts` or `constant-names-function.test.ts` (run together)
  - `backward-mode.ts` → `path[0]!.slice(2)` → `translate/test/id-grammar-names.test.ts`
  - `verify.ts` `idName(d.decl)` → the id: survived `schema-domain-report.test.ts`, so a test was added → `tests/id-grammar-callers.test.ts`
  - `drt/src/run.ts` → always `"a.ts"`, and → always `""` → `tests/id-grammar-callers.test.ts`
  - `claims.ts` fallback → `""`, and `idModule` removed → `tests/id-grammar-callers.test.ts`
  - `census-generality.mjs` guard removed → `tests/id-grammar-callers.test.ts`; `.split(".")[0]` removed → `tests/census-generality.test.ts`
  - `lower/expr.ts` accessor callee without the name, without the module, and `rel` undefined → `front/test/class-member-kinds.test.ts`
- Hub `packages/front/src/lower/expr.ts`: held shared 1/2, no co-holder, so no merge-tree run.
- Touches amended on `main` before the edits (§6 step 3): `packages/tsir/src/clock.ts`; `tests/id-grammar-callers.test.ts` and `packages/translate/test/id-grammar-names.test.ts`. `vitest.config.ts` gains one `SPAWNING_TESTS` entry only (§8).
- Deviations: the guard is a line scan. It does not see a parse split over two lines, or `slice(2)` of a variable named otherwise than `id`, `ref`, `decl`, `target`, `callee` or `key`.
- Open: none. / Next: review; the diff matches §7 exception (a), which §9 step 5 lists as a solo merge.
- After the full check, rebased onto `main` 5cde4757b (T-P6-93, T-P6-99 and plan commits; no conflict). The full check was not repeated: it ran on `d0ade0f5a`, the pre-rebase head. Re-run on the rebased tree: `pnpm typecheck:packages`, both generators' `--check` and `--touches-diff` → exit 0; `vitest run` of the three id-grammar files, `ids`, `census-generality`, `vitest-projects`, `class-member-kinds`, `overload-implementations`, `string-trim` → 159 passed.

### 2026-12-23T14:05Z · wf134-rev-T-TRK-47 · review → done
- Verdict: approved. train: solo (§7 exception (a): the diff touches `scripts/lib/census-generality.mjs`).
- Diff: every site of the table plus `clock.ts` is migrated; both tracker files untouched; 16 paths, all inside `touches` on `main`. A separate search for other spellings (`slice(1|2)`, `replace`/`match`/`exec` on a kind, `split`/`lastIndexOf` on `:`) found no further hand parse of an id.
- Acceptance re-run: first `rg` → the 2 named lines; second `rg` → no match (exit 1); guard, `ids`, callers and names tests → exit 0, 32 passed; both generators' `--check` → exit 0 (53 goldens, 158 files); `pnpm typecheck:packages`, `check-plan.mjs`, `--touches-diff T-TRK-47`, `check-front-hygiene.mjs` → exit 0.
- Independent mutations: 21 run, 21 killed. 4 hand parses planted in real sources (smt, nested front, `scripts/lib`, an unlisted line of an exempt file); 4 of the guard itself (no recursion, exemption without its file, owners scanned, `lastIndexOf` unmatched); 13 of the migrated sites (claims, DRT pin, census ×2, verify, backward-mode, model-run, lower/expr ×2, clock, throws, funs ×2).
- Deviations accepted: the guard's line-scan limits are stated; the malformed-id outcomes fail closed. Note, no change needed: for a source path holding a `#`, `lowerAccessorRead` spells the callee `v:undefined#…`, which resolves to nothing and is refused.
- R4: no regenerated artifact listed.
- Full check, once, on `a33b09b9c` (rebased onto `main` d97f8085f): `TSL_CHECK_PROFILE=ci pnpm check` → exit 0, "all steps passed"; 18185 passed, 3 failed, all `evaluate-decision.differential`. baseline-only: yes.
- `main` then moved by plan commits only (`.plan`/`.tasks`): rebased, and typecheck, hygiene, both `--check`, and the guard, callers, ids, vitest-projects and check-plan tests → exit 0.
