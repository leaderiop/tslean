---
id: T-CHK-37
title: "A refused or panicked declarator never takes its sibling declarators of the same statement with it (lowering and trust scan)"
phase: CHK
lane: front
status: done
owner: wf4-impl-T-CHK-37
claimed_at: 2026-11-29T17:47:54Z
size: S
priority: normal
depends_on: [T-CHK-35, T-CHK-25, T-CHK-23, T-OUT-09]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/extract.ts"
  - "packages/front/test/sibling-declarators.test.ts"
  - "packages/front/test/fixtures/sibling-declarators/**"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09]
findings: [C09.38]
fulfils: []
relates: [T-CHK-35, T-CHK-20, T-CHK-23]
---

# T-CHK-37 — A sibling declarator is not collateral

> **Filed 2026-10-10 under PROTOCOL §6.5** (`[claude-filer-chk35-gaps]`) from the T-CHK-35 implementer's handoff, "Open" (b), and extended by two reproductions run on main at 73cad51f. **Checked first:** `rg "sibling declarator|collateral" .tasks .plan` finds only the T-CHK-35 handoff; T-CHK-23 owns `refuseUnanswered` but its goal is two mutation survivors, and it does not touch `lower/module.ts`. `depends_on` T-CHK-35 (it adds the per-declarator guard in `lowerModuleConst` and the `trust.ts` change this task generalises; same files), T-CHK-25 (open, lists `lower/module.ts`), T-CHK-23 and T-OUT-09 (both list `extract.ts`; T-CHK-23 also removes or pins the `refuseUnanswered` outcome-holder branch this task edits) so that V8 holds.

## Goal
In `export const a = 1, b = <refused or panicking>, c = 3` the declarators the lowering could handle are extracted, and only the offending declarator is refused, with a diagnostic located at it and naming it. This holds in both places that today decide per statement: the lowering's panic containment (`containFailure` in `packages/front/src/lower/module.ts`) and the trust scan's holder test (`refuseUnanswered` in `packages/front/src/extract.ts`, fed by `scanAnyTypedValues` in `packages/front/src/trust.ts`).

## Why
**Completeness plus a wrong name (sound refusal, wrong declaration).** Both defects are one cause: a statement with several declarators has one span and one contained-failure boundary, so a failure in any declarator is charged to the statement.

(1) **Lowering.** `containFailure` wraps `lowerTopLevel` per STATEMENT. When the lowering of one declarator throws, everything the statement pushed is rolled back and a single refusal is returned for `declarationName(statement)`, the FIRST declarator. Reproduced 2026-10-10 on main at 73cad51f with `extractProgram` (throwaway scripts in the scratchpad, nothing committed), a module holding:

| source | outcomes today | wanted |
|---|---|---|
| `export const m = 1, e: [] = [], n = 3` | only `m` is listed, `refused TSL-E241` (the statement's span); `e` and `n` have NO outcome row and no constant | `m` extracted, `e` refused `TSL-E241` located at `e`, `n` extracted |
| `export const e: [] = [], k = 2` | only `e` listed, refused; `k` has no outcome row and no constant | `e` refused, `k` extracted |
| `export const t1: number = 1, bad = [].concat, t2 = 3` (control) | `t1` and `t2` extracted, `bad` refused `TSL-E116` | unchanged (an ordinary refusal of one declarator is already per declarator) |

`[]` is the T-CHK-20 shape (the checker panics on the type of the empty-tuple expression), so this is a real TypeScript input, not a fault injection. Two defects at once: the clean declarator `m` is reported refused with a message about a panic it did not cause, and `e`/`n` vanish from the outcomes with no diagnostic (a consumer that lists outcomes never learns they exist). T-CHK-35 fixed the same shape for the infinite-literal case only, by a per-declarator check before the first checker query; the general case stays.

(2) **Trust scan.** `refuseUnanswered` holds a declaration by an unanswered node when the declaration's span contains the node's span. The extracted constants of a multi-declarator statement all carry the STATEMENT's span (`ok1` and `ok2` of `export const ok1 = 1, ok2 = 2` both have span 0..29), so an unknown in one declarator holds its clean siblings. Reproduced on main with `probeNativeReads` (the test seam of `lower-panic.test.ts`) throwing at one contained read of `trust.ts` over `export const ok1 = 1, ok2 = 2` + `export const z = 9`: for each of the 9 reads that land on a node of the first statement (indices 0-8 of the 16 `trust.ts` reads), both `ok1` and `ok2` are refused `TSL-E241` "the checker could not answer the type of a value at line 1 of …, so ok1 is not trusted as free of `any` values", although at most one declarator holds the unknown (a fault in the initializer `2` refuses `ok1` too), and the message talks about `any` values for a value that is a plain `number`. Once (1) is fixed, the same `[]` input as above reaches this path naturally: `m` and `n` are extracted by the lowering and then refused by the scan because `e`'s `[]` sits inside the shared statement span. Fix (1) alone is therefore not enough, which is why they are one task.

## Findings addressed
- C09.38: closed.

## Decision
- D-09 (a contained checker panic refuses the one declaration, never anything else, and never silently). Decide in step 1 where the per-declarator boundary lives: (a) `lowerModuleConst` contains each declarator separately (the shape T-CHK-35 gave its infinite-literal check), and the scan records the declarator an unknown sits in (a name on the `unknowns` entry) so `refuseUnanswered` compares by declarator for a constant, or (b) the constants carry a per-declarator span. (b) changes every multi-declarator constant's `span` in the TSIR goldens and the corpus; if it is chosen, say why (a) does not do and justify every regenerated byte.

## Read first
- T-CHK-35 handoff, "Did" (the `module.ts` `nonFiniteDeclaration` / per-declarator check, the `trust.ts` change) and "Open" (b).
- `packages/front/src/lower/module.ts` `containFailure`, `lowerModuleDeclarations` (`span(ctx, statement)` on every outcome), `lowerModuleConst`, `declarationName`/`statementKindLabel` (the regex that names only the first declarator).
- `packages/front/src/extract.ts` `refuseUnanswered` and `packages/front/src/trust.ts` `scanAnyTypedValues`; T-CHK-20 and T-CHK-23 for what the unknown path pins today.

## Deliverables
- The per-declarator containment (or an equivalent) in `lowerModuleConst`: a throw while lowering declarator `d` rolls back `d` only, refuses `d` `TSL-E241` located at `d` and naming it, and the other declarators lower; a refused declarator whose siblings were lowered earlier keeps them (the rollback marks are per declarator).
- The trust-scan holder test compares per declarator for a constant: an unknown is held by the declarator whose subtree contains it, and a sibling is not refused. Function and outcome-holder logic unchanged.
- `packages/front/test/sibling-declarators.test.ts` + fixture `fixtures/sibling-declarators/`: the first two rows above, the control, a declarator that is a destructuring pattern between two clean ones, the `ok1`/`ok2` scan case (fault injection through `probeNativeReads`, restricted to `trust.ts` reads, every index), and an innocent declaration AFTER the statement. Each asserts the exact outcome rows (every declarator listed, with its status and code) and that the message names the offending declarator, not the first.

## Instructions
1. Reproduce the rows above (both scripts are described in "Why"); record the outcomes; decide (a) or (b).
2. Fix the lowering side; red first on the first row.
3. Fix the scan side; red first on the `ok1`/`ok2` case and on the natural `[]` case after step 2.
4. Front suite, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Tests replaced (deleted / moved)
- **New at the interface:** `sibling-declarators.test.ts`.
- **Deleted (waste):** none expected; if a T-CHK-20 or T-CHK-35 case pinned the collateral behaviour (a sibling refused with the statement), it is rewritten, not layered.
- **Kept unchanged (regression guards):** the T-CHK-20 `empty-tuple` tests, the T-CHK-35 `numeric-literal-range` tests, goldens and corpus.

## Acceptance criteria
- [x] The three rows of the table produce the wanted outcomes; every declarator of a multi-declarator statement has an outcome row.
- [x] A fault on one declarator's node in the trust scan refuses that declarator only (every `trust.ts` read index of the `ok1`/`ok2` fixture).
- [x] Mutation: containment back to per statement, name the first declarator, hold by statement span, drop the declarator name from the unknown: each fails a named test; report killed/survivors.
- [x] Goldens, corpus and census unchanged, or each change justified (R3); generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The `TSL-E241` wording for a refused `any` scan in general (the message still names `any` values when the node is a real unknown).
- Destructuring declarators (`TSL-E230`, already per declarator).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-11-29T19:40Z · wf4-impl-T-CHK-37 · in-progress → review
- Did: **Decision (step 1): (a)**, no span change, so goldens and corpus are untouched (byte-identical, below). (b) was not needed: the per-declarator identity is only needed by the scan's holder test, and the declarator's name is enough there.
  - Lowering (`lower/module.ts`): `containFailure`'s rollback-and-refuse body is now `contained(ctx, at, declaredName, kind, …)`; `containFailure` (per statement) calls it unchanged. `lowerModuleConst` loops over the declarators and runs each through `contained` with the declarator as `at` and its own name, the body moved to `lowerModuleDeclarator` (one declarator, `return [row]` per branch). A throw while lowering `e` rolls back `e` only and refuses it `TSL-E241` (or `TSL-E218` for an infinite-literal panic) located at the declarator and named by it; the declarators before and after keep their rows and what they lowered. Also fixed: the `"code" in constType` branch `return`ed its own row only, dropping the rows of every earlier declarator (`export const a = 1, sym: unknown = 2, c = 3` listed only `sym`); now one row per declarator.
  - Trust scan (`trust.ts`): an unknown is an `UnknownNode` (a `SourceSpan` plus `declarator?: { name }`), set when the node sits inside a declarator of a top-level variable statement (the walk carries an `Owner`: statement → declaration list → declarator). `extract.ts` `refuseUnanswered`: an unknown with a `declarator` holds only the declarations of that declarator (`ownsDeclaration`: the name, or a monomorphic instance `name__<key>` of a generic arrow); a binding pattern (name undefined) holds none (it is refused `TSL-E230` anyway). A node of the statement outside every declarator (the statement, `export`, the declaration list) has no `declarator` and still holds every declaration of the statement (conservative: it is not one declarator's node). Function and outcome-holder logic otherwise unchanged.
  - Reproduced on the branch base 413e729d before the change: `export const m = 1, e: [] = [], n = 3` → only `m refused TSL-E241` (statement span, message "the lowering of m failed"), no row for `e`/`n`; `export const e: [] = [], k = 2` → only `e`, no `k`; control → `t1`/`t2` extracted, `bad` refused; the scan case refused both `ok1` and `ok2` for reads 3-8.
  - Tests: `packages/front/test/sibling-declarators.test.ts` (24 tests) + fixtures `sibling-declarators/{panic-middle,panic-first,control,pattern,unmapped,scan,generic}`: the two panic rows (exact rows, constants, one `TSL-E241` at the declarator span `[20,30]`/`[13,23]`, message names `e`, not `m`), the control, a destructuring declarator between two clean ones, the unmapped-type row, the read count (16) of the scan fixture, every one of the 16 `trust.ts` read indices (exact rows, constants and the declarator each message names), a generic declarator's instances (`g__lit(1)`) held by a fault on its declarator while `h` is not, and the natural `[]` case reaching the scan after the lowering fix. Every fixture has an innocent declaration AFTER the statement. Red first: 10 failed on the pre-change `src/` (commit 04c34023), then 9 after the lowering fix (the scan side), then 0.
- Acceptance:
  - [x] three rows + every declarator has a row: `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → exit 0, 24 passed (panic-middle `m extracted, e refused TSL-E241 at e, n extracted`; panic-first `e refused, k extracted`; control `t1 extracted, bad refused, t2 extracted`).
  - [x] scan fault per declarator: the same file, `trust scan, fault at read 0..15` (16 tests) → passed: reads 3-5 refuse `ok1` only, 6-8 `ok2` only, 9-14 `z` only, 15 nothing; 0-2 (statement, `export`, list: no declarator's node) refuse both declarators.
  - [x] mutations (scratchpad `mutate.py`, each run against the new test file, source restored after): M1 containment back to per statement KILLED; M2 name the first declarator KILLED; M3 refusal located at the statement KILLED; M4 hold by statement span KILLED; M5 drop the declarator from the unknown KILLED; M6 instances not owned by their declarator KILLED; M7 statement-level unknowns held by none KILLED. **7 killed, 0 survivors.**
  - [x] goldens/corpus/census unchanged: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (49 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (132); `gen-lean-grids.mjs --check` exit 0; `gen-lean-tokens.mjs --check` exit 0; `gen-loop-examples.mjs --check` exit 0. Census: `node scripts/tsl-census.mjs` on the branch and on a clean detached worktree of the base 413e729d, then `cmp .reports/tsl/census/qadi.json`: **identical** (on the second base run; the first base run, at load 86, degraded `Authorized.ts` to `extraction-failed`, a one-declaration generic type alias this change cannot reach; the re-run alone at load 41 matched the branch byte for byte, §11.10). The committed `qadi.json` was restored in both trees (it is stale against the current qadi sha on main too, not this task's). Under `../qadi` the runs wrote only `node_modules/.cache/tsl-census` (73 files, T-TRK-16); `git status` of qadi identical before and after (its pre-existing `.planning/` changes are not ours). `node scripts/check-plan.mjs` exit 0 (only the two branch-stale tracker warnings, §5).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `pnpm exec vitest run packages/front` exit 0 (85 files, 5757 tests; includes `empty-tuple`, `numeric-literal-range`, `lower-panic` unchanged) at load 9; the new test file re-run after the generic test was added, 24/24.
- Full `pnpm check`: not run (§7: the diff touches no `scripts/**`, config, lockfile or `schema.ts`). Baseline-only: n/a (reviewer's run).
- Scope: `git diff --stat main...HEAD` lists only `touches` paths and this task file; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.
- Deviations: (1) The control row's refusal code is `TSL-E214` on main today (`.concat` read as a value), not the `TSL-E116` the "Why" table recorded on 73cad51f; the test pins today's code, the row is otherwise as specified. (2) `trust.ts` exports a new type `UnknownNode`; `AnyScan.unknowns` is `UnknownNode[]` (a `SourceSpan` subtype, so existing readers are unchanged). (3) The `module.ts` diff is large because the declarator body moved one indentation level into `lowerModuleDeclarator` and its `push; continue` pairs became `return [row]`; no branch logic changed except the `constType` row fix above.
- Open: none filed. Note for the reviewer: the scan still names "`any` values" in a TSL-E241 caused by an unknown (out of scope, per the task).
- Tree: branch tsl/T-CHK-37-sibling-declarators, code commits e3a0d864 (lowering), the scan commit after it, 5b3bb9f4 (generic test); base 413e729d.


### 2026-11-29T19:35Z · wf4-rev-T-CHK-37 · review → in-progress (changes requested)
- Reviewed (PROTOCOL §9 steps 1-4) on the branch at bf084140, base = main 413e729d (no rebase needed). Diff stays in `touches`; tracker diff empty; deviations (1) E214, (2) `UnknownNode`, (3) the `module.ts` move, (4) statement/`export`/list reads holding every declarator: each checked against reproduced evidence and accepted ((1): the control test passes on main's `src/`; (4) is sound and the reads are no declarator's node).
- Re-run: `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → 24 passed; the same file against main's `module.ts`/`trust.ts`/`extract.ts` → 11 failed (red confirmed); `pnpm exec vitest run packages/front` → 85 files, 5758 passed (load 29); `pnpm typecheck:packages` 0; `check-front-hygiene` ok; `check-plan.mjs` 0; `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` all 0.
- Reviewer mutations (11 run, against the new test file; R9-R11 also against `lower-panic`, `empty-tuple`, `panic-survivors`, 232 tests): R1 instances not owned KILLED; R2 declarator name lost KILLED; R3 statement-level unknown held by none KILLED; R4 declarator refusal at the statement KILLED; R5 no per-declarator boundary KILLED; R6 per-declarator refusal named by the first declarator KILLED; R7 no list transition KILLED; R8 no variable-statement root owner KILLED; **R9 `ownsDeclaration` by bare prefix (`startsWith(declarator)`) SURVIVED; R10 `contained` skips `constants.length = marks.constants` SURVIVED (pre-existing rollback, equivalent on these inputs: no declarator pushes a constant then throws; recorded, not a finding); R11 `ownerOf` re-derives a declarator for a `VariableDeclaration` under a declarator owner SURVIVED.**
- Findings (checklist):
  - [ ] **F1 (blocking, soundness):** no test pins that an unknown DEEP in a declarator's subtree holds that declarator. Under R11, `export const f = (): number => { const y = 1; return y }, k = 2` + `export const z = 9` with a fault at trust.ts reads 11-13 (the nodes of the nested `const y = 1`) leaves `f` **extracted** (the unknown is attributed to a non-existent declaration `y`, so nothing holds it: an unanswered value trusted). The branch's code is correct (reviewer probe: reads 3-15 refuse `f` only, 16-18 `k` only, 19-24 `z` only), but nothing fails if it regresses (repo DoD). Fix: add a fixture (e.g. `sibling-declarators/nested/input.ts` with the source above) and a test that injects a fault at every trust.ts read of the first statement and asserts the exact rows (`f` refused alone for each read inside `f`'s declarator, including those inside the nested `const y`; `k` alone for its own; both for reads 0-2), plus R11 killed in the handoff.
  - [ ] **F2 (minor):** a sibling whose name extends another's is collateral: `ownsDeclaration("g", "g__x")` is true, so in `export const g = [] as never, g__x = 1` a fault in `g`'s declarator also refuses `g__x` (sound over-refusal, but against the Goal), and R9 (bare prefix, which also makes `ok` hold `ok1`) survives. Either make the instance test exact (e.g. compare against the instance names the lowering produced for that declarator, or require the declarator not to be a sibling's name), or at least add a sibling pair `a`/`ab` (kills R9) and document the `name__` limit in the `ownsDeclaration` comment.
- Full `pnpm check`: not run (§9 step 5 is for an approval). baseline-only: n/a.

### 2026-11-29T18:41Z · wf4-impl-T-CHK-37 · in-progress → review
- Did (the two review findings; base still main 413e729d, no rebase):
  - [x] **F1** fixed: fixture `sibling-declarators/nested/input.ts` (`export const f = (): number => { const y = 1; return y }, k = 2` + `export const z = 9`) and a fault at EVERY one of its 26 `trust.ts` reads, each asserting the exact rows, the extracted declarations (functions and constants) and the declaration each TSL-E241 names: reads 0-2 (statement, `export`, list) refuse `f` and `k`; 3-15 (f's declarator and its whole subtree, the nested `const y = 1` at 11-13 included) refuse `f` alone; 16-18 `k` alone; 19-24 `z` alone; 25 (end of file) nothing. Matches the reviewer's probe. The per-read loop is now one helper `faultEveryRead(fixture, names, expected)`, used by the existing `scan` fixture (same 16 reads, same table, same assertions plus the function list), `nested` and `prefix`.
  - [x] **F2** fixed exactly (the first option): `trust.ts` records, on an unknown's `declarator`, the `names` of every identifier declarator of its statement (new exported type `Declarator { name, names }`; `Owner` carries the names from the declaration list down). `extract.ts` `ownsDeclaration(declarator, declaration)`: the owner of a declaration is the LONGEST declarator name of the statement it equals or extends by `__`, and the declarator holds it only if that owner is itself. So `g__x` is its own declarator, not an instance of `g`, and `g` is not held by `g__x`; `ab` is not held by `a`. Exactness argued in the comment: an instance key starts with a type encoding (`num`, `lit(…)`, `ref(…)`, …) and joins its parts with one `_` (`mono.ts` `encodeTypeInstance`, `key.join("_")`), so an instance of `g` never extends a sibling `g__x` by `__`; an instance spelled exactly like a sibling would already be a duplicate declaration id. Fixture `sibling-declarators/prefix/input.ts` (`export const a = 1, ab = 2, g = 3, g__x = 4` + `export const z = 9`), 22 reads: 0-2 refuse all four, 3-5 `a`, 6-8 `ab`, 9-11 `g`, 12-14 `g__x`, 15-20 `z`, 21 nothing. The `generic` test (instances `g__lit(1)` held by `g`, `h` not) still passes. The two native casts use the adapter's typed `VariableDeclarationList`/`VariableDeclaration` (the front hygiene gate rejects `as unknown as { declarations }`).
  - Red: the new tests against the previous branch `src/` (bf084140's `extract.ts`/`trust.ts`): 3 failed (`prefix` reads 9-11, `g` held `g__x`), 71 passed; `nested` passes there (the code was correct, the test is the regression guard).
- Acceptance / findings:
  - `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → exit 0, 74 passed (was 24: 17 `scan` tests kept as a table, +27 `nested`, +23 `prefix`).
  - Mutations (scratchpad `mutate-fix.py`, each against the new test file, source restored after): **R11** (`ownerOf` re-derives a declarator for a `VariableDeclaration` under a declarator owner) **KILLED** (nested reads 11-13); **R9** (bare `startsWith(declarator)`) **KILLED** (prefix reads 3-5, 9-11); F2a (`name__` prefix without the longest-owner rule, the pre-fix code) KILLED; F2b (shortest owner instead of longest) KILLED; F2c (sibling names not recorded) KILLED. **5 killed, 0 survivors.** R10 (reviewer: equivalent, not a finding) unchanged.
  - `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts packages/front/test/lower-panic.test.ts packages/front/test/empty-tuple.test.ts packages/front/test/panic-survivors.test.ts` → exit 0, 4 files, 282 passed.
  - `pnpm exec vitest run packages/front` → exit 0, 85 files, 5808 passed (load 26).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0 ("front hygiene: ok"); `node scripts/check-plan.mjs` exit 0 (524 tasks valid; only the two branch-stale tracker warnings, §5); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (49 byte-identical), `gen-corpus-lean.mjs --check` exit 0 (132 byte-identical), `gen-lean-grids.mjs --check` exit 0, `gen-lean-tokens.mjs --check` exit 0, `gen-loop-examples.mjs --check` exit 0. Goldens and corpus unchanged (R3: no claims change).
- Full `pnpm check`: not run (§7: no `scripts/**`, config, lockfile or `schema.ts` in the diff). baseline-only: n/a (reviewer's run).
- Scope: new paths are `packages/front/test/fixtures/sibling-declarators/{nested,prefix}/{input.ts,tsconfig.json}` (inside `touches`); otherwise `extract.ts`, `trust.ts`, the test file and this task file. No tracker edit. Like the earlier fixtures of this task, no `fixtures/README.md` row (that file is not in `touches`; front test fixtures under `packages/front/test/fixtures/` have had none so far).
- Deviations: `trust.ts` exports one more type, `Declarator` (`UnknownNode.declarator` is a `Declarator`).
- Open: none.

### 2026-11-29T19:50Z · wf4-rev-T-CHK-37 · review → in-progress (changes requested, round 2)
- Reviewed (PROTOCOL §9 steps 1-4) after rebasing the branch onto main 56449ee2 (clean rebase; main's new commits touch `packages/cli`, `packages/front/src/types.ts` and the T-CHK-30 test, none of this task's files). Diff stays in `touches`; tracker diff empty. F1 and F2 fixes read and accepted: the `Declarator { name, names }` deviation is needed for the longest-owner rule; the `__` exactness argument checks out against `mono.ts` `encodeTypeInstance` and `key.join("_")`; no `fixtures/README.md` row is consistent with the other front test fixtures.
- Re-run: `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → 74 passed; `pnpm typecheck:packages` 0; `check-front-hygiene` ok; `check-plan.mjs` 0; `gen-tsir-goldens --check` 0; `gen-corpus-lean --check` 0 (load 13).
- Reviewer mutations (9, against the new test file, source restored after): V2 shortest owner KILLED; V3 own name only, no instances KILLED; V5 statement-level unknown held by none KILLED; V6 nested `VariableDeclaration` re-derives a declarator (R11) KILLED; V7 `names` only self KILLED; V8 declarator refusal named by the first declarator KILLED; V9 declarator refusal located at the statement KILLED; **V1 `ownsDeclaration` filter by bare prefix (`declaration.startsWith(name)`, keeping the longest-owner rule) SURVIVED; V4 a binding-pattern declarator (`name === undefined`) holds every declaration of its statement SURVIVED.**
- Findings (checklist):
  - [ ] **F3 (blocking, soundness, test gap):** nothing pins the `__` boundary of the owner match. Under V1, the reviewer probe (a throwaway fixture, not committed) `export const g = <T,>(x: T): T => x, g_ = 2` + `export const use = (): number => g(1)` with a fault at trust.ts reads 3-7 (g's declarator) leaves `g__lit(1)` and `use` **extracted**: the instance's owner becomes the sibling `g_` (the longest bare prefix), so an unknown in `g` is charged to nobody and the instance is trusted. The branch code is correct (reads 3-7 refuse `g__lit(1)` and `use`, `g_` extracted). Fix: add a sibling whose name extends a generic's name by a single `_` (e.g. add `g_ = 2` to `sibling-declarators/generic/input.ts`, or a new fixture), fault the generic declarator's reads, and assert that the instance is refused and `g_` is not; report V1 killed.
  - [ ] **F4 (minor, Goal: a sibling is not collateral):** no test faults the `pattern` fixture, so V4 (a pattern declarator's unknown holds `p` and `r`) survives. Fix: run `faultEveryRead("pattern", …)` (or one read inside `{ q } = { q: 2 }`) asserting that `p` and `r` stay extracted for a fault inside the pattern declarator; report V4 killed.
- Full `pnpm check`: not run (§9 step 5 is for an approval). baseline-only: n/a.

### 2026-11-29T18:52Z · wf4-impl-T-CHK-37 · in-progress → review
- Did (review round 2 findings; base main 56449ee2 as rebased by the reviewer; `src/` unchanged, test-only fix):
  - [x] **F3** fixed: new fixture `sibling-declarators/generic-sibling/input.ts` (`export const g = <T,>(x: T): T => x, g_ = 2` + `export const use = (): number => g(1)`, the reviewer's probe; a new fixture so the `generic` test's read index stays put) faulted at EVERY one of its 31 `trust.ts` reads with `faultEveryRead`: 0-2 (statement, `export`, list) refuse `g__lit(1)` and `g_`; 3-15 (g's declarator and its subtree) refuse `g__lit(1)` alone and `use` by TSL-E217 (it calls the refused instance), `g_` extracted; 16-18 `g_` alone; 19-29 `use` alone (TSL-E241); 30 nothing. `faultEveryRead` gained an optional `around` argument: `dependents` (a row refused with a given code exactly when the declaration it calls is refused) and `fixed` rows.
  - [x] **F4** fixed: `faultEveryRead("pattern", ["p", "r", "after"], …, { fixed: { anonymous: "refused:TSL-E230" } })` over all 24 reads: 0-2 refuse `p` and `r`; 3-5 `p`; 6-13 (inside `{ q } = { q: 2 }`) nothing, `p` and `r` stay extracted; 14-16 `r`; 17-22 `after`; 23 nothing.
- Acceptance / findings:
  - `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → exit 0, 131 passed (was 74: +32 `generic-sibling`, +25 `pattern`).
  - Mutations (in the worktree, source restored after, `git diff --stat packages/front/src/extract.ts` empty): **V1** (`ownsDeclaration` filter `declaration.startsWith(name)`, longest-owner kept) **KILLED** (16 failed: generic-sibling reads 3-15 and 16-18); **V4** (`declarator.name === undefined` → `return true`) **KILLED** (8 failed: pattern reads 6-13). 2 run, 0 survivors.
  - `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts packages/front/test/lower-panic.test.ts packages/front/test/empty-tuple.test.ts packages/front/test/panic-survivors.test.ts` → exit 0, 4 files, 339 passed (load 23.72).
- Cheap gates: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` "front hygiene: ok"; `node scripts/check-plan.mjs` exit 0 (524 tasks valid, only the two branch-stale tracker warnings, §5); `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` exit 0 (49 byte-identical); `gen-corpus-lean.mjs --check` exit 0 (132 byte-identical).
- Full `pnpm check`: not run (§7: no `scripts/**`, config, lockfile or `schema.ts` in the diff). baseline-only: n/a (reviewer's run).
- Scope: new paths `packages/front/test/fixtures/sibling-declarators/generic-sibling/{input.ts,tsconfig.json}` (inside `touches`) and the test file; no tracker edit, no `fixtures/README.md` row (as for the other front test fixtures).
- Deviations: none. Open: none.

### 2026-11-29T20:20Z · wf4-rev-T-CHK-37 · review → done (approved)
- Reviewed (PROTOCOL §9 steps 1-5) the round-3 diff (00efa57f: test-only, new fixture `sibling-declarators/generic-sibling`, `faultEveryRead` `around` argument, the `pattern` fixture faulted at every read). Diff stays in `touches`; `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` empty; "Deviations: none" accepted (a new fixture instead of editing `generic/input.ts` keeps the `generic` read index; it is inside the `touches` glob). F3 and F4 checked off.
- Re-run (clean branch): `pnpm exec vitest run packages/front/test/sibling-declarators.test.ts` → 131 passed; `pnpm exec vitest run packages/front` → 86 files, 5887 passed; `pnpm typecheck:packages` 0; `node scripts/check-front-hygiene.mjs` ok; `node scripts/check-plan.mjs` 0 (two branch-stale tracker warnings, §5); `gen-tsir-goldens`, `gen-corpus-lean`, `gen-lean-grids`, `gen-lean-tokens`, `gen-loop-examples` `--check` all 0.
- Reviewer mutations (5, `extract.ts`, against the new test file, source restored after): V1 owner filter by bare prefix KILLED (16 failed); V4 pattern declarator holds everything KILLED (8 failed); N1 owner boundary `name_` instead of `name__` KILLED (16 failed); N2 shortest owner KILLED (6 failed); N3 statement-level unknown inverted KILLED (98 failed). 0 survivors (R10 from round 1 stays an equivalent mutant, not a finding).
- Rebased onto main cfb962b8 (T-BLT-31 touched `packages/front/src/lower/expr.ts`, same package: full gate re-run on the rebased tree). No regenerated artifact in `touches`, so R4 has nothing to regenerate (goldens/corpus `--check` 0 above).
- Full `pnpm check` on cffeb6be (rebased on cfb962b8): exit 0, "run-check: all steps passed"; vitest 313 files, 10760 passed, 3 failed = the 3 KNOWN-FAILURE `evaluate-decision.differential` tests only (load 20-23). **baseline-only: yes.**
- main then moved to 47a5e119 (a plan claim commit of T-BLT-32 touching only its task file and the trackers): rebased again; it cannot affect this diff; `node scripts/check-plan.mjs` 0 re-run.
