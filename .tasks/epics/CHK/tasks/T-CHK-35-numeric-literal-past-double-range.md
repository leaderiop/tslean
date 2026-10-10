---
id: T-CHK-35
title: "A numeric literal past the double range (`1e999`) is lowered or refused by name, not a checker panic (TSL-E241)"
phase: CHK
lane: front
status: done
owner: claude-chk35-implementer
claimed_at: 2026-10-08T13:41:05Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/test/numeric-literal-range.test.ts"
  - "packages/front/test/fixtures/numeric-literal-range/**"
  - "packages/front/src/literal-range.ts"
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/types.ts"
  - "packages/front/src/tsapi.ts"
  - "packages/front/src/trust.ts"
  - "packages/front/src/diagnostics.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-227
decision: [D-09]
findings: [C09.35]
fulfils: []
relates: [T-CHK-33]
---

# T-CHK-35 — A numeric literal past the double range does not panic the checker query

> **Filed 2026-10-08 under PROTOCOL §6.5** (`[claude-chk33-implementer]`), found while probing which numeric labels the front end admits for T-CHK-33. **Checked first:** `rg "1e999|out-of-range|Infinity literal" .tasks .plan` finds no task. `depends_on` T-CHK-33 only orders the fixture probes (no shared file); drop it if T-CHK-33 has merged.

## Goal
A numeric literal whose value is not a finite double (`1e999`, `2e308`, `-1e999`) is either lowered to the number it denotes (`Infinity`, which the model has as `JsNum.posInf`/`negInf`) or refused with a located code that names the literal, instead of failing the whole declaration with `TSL-E241` "the checker panicked on a query whose answer the lowering needs".

## Why
**Completeness (sound refusal, wrong cause).** Probed 2026-10-08 on main at fcd33bfd with `extractProgram`:

| source | outcome |
|---|---|
| `export const b = (): number => 1e308` | extracted |
| `export const a = (): number => 1e999` | refused `TSL-E241` (checker panic, `tsapi.ts` line 283) |
| `export const d = (): number => 2e308` | refused `TSL-E241` |
| `(x: number): boolean => x === 1e999` | refused `TSL-E241` |
| `case 1e999:` / `case -1e999:` in a `switch` | refused `TSL-E241` |

`TSL-E241` reads as an internal lowering failure, and the refusal is silent about the literal. `1e999` is legal JavaScript (it is `Infinity`) and `Infinity` the identifier is already supported, so the shape is rare but not wrong.

## Findings addressed
- C09.35: closed.

## Decision
- D-09 (the checker adapter answers or refuses a query by name; a contained panic is not an answer). Decide in step 1 which of the two outcomes holds, and say why.

## Read first
- `packages/front/src/tsapi.ts` around the panic counter (the `throw new Error("the checker panicked on a query whose answer the lowering needs …")`), the query the literal triggers, and `packages/front/src/lower/expr.ts` `lowerExpr` `NumericLiteral` (`Number(text)`).

## Deliverables
- The cause named (which adapter query panics on a non-finite literal type), and the fix: lower the literal as `Infinity` (a `num` literal with the infinite value, if the TSIR schema and the translator's `leanNumLiteral` already carry it: they do for `Infinity` the identifier) or a located refusal with a code from the front block and a message naming the literal.
- `packages/front/test/numeric-literal-range.test.ts` + fixture: `1e308` (extracted, control), `1e999`, `-1e999`, `2e308` in a return, a comparison and a `case` label (a label stays refused: an infinite label has no exact integer value, T-CHK-33), with Node-vs-Lean rows if the literal is lowered (reuse an existing spawning translate test with a free touches slot; check V8).

## Instructions
1. Reproduce the five rows; find the panicking query; record it.
2. Fix at the query (a guard for a non-finite literal type), not by catching the panic. The fix lands in `packages/front/src/tsapi.ts` or `packages/front/src/lower/expr.ts`, which other open tasks list (`rg tsapi.ts .tasks`): the claimant adds the path to `touches` as a PROTOCOL §6.3 amendment and orders it against those tasks with a plan commit (V8) before editing it.
3. Front and translate suites, five generators `--check`, census `cmp` (report `../qadi` writes, T-TRK-16).

## Acceptance criteria
- [x] The five rows no longer end in `TSL-E241`; each is extracted with the right value or refused with a located code naming the literal.
- [x] Mutation: remove the guard, drop the label refusal, lower `1e999` as `0`: each fails a named test; report killed/survivors.
- [x] Corpus, goldens and census unchanged, or each change justified (R3); generators `--check` exit 0; `node scripts/check-plan.mjs` exits 0.

## Out of scope
- The `switch` label rules (T-CHK-33). Numeric separators, bigint literals.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-08T14:19Z · claude-chk35-implementer · claimed → review
- Did: **Decision (step 1): refused by name, not lowered.** Cause: the native checker (typescript-go) cannot answer ANY query that returns the type of a numeric literal whose value is infinite: its JSON response cannot carry `+Inf` (`json: cannot marshal from Go float64 within "/0/value": unsupported value: +Inf`), so `typeAt` of the literal (and of a `const`, alias, parameter, member or call result typed by it) panics. The panicking query is `typeAt` (`lower/expr.ts` `lit`, `trust.ts` walk), not a lowering defect. The Lean side WOULD model the value (`JsNum.posInf`/`negInf`; probed, below), so accept-as-Infinity was weighed, but it needs the type of the literal everywhere it flows (`const k = 1e999; k`, `type T = 1e999`, `x: 1e999`, a union holding it), and the checker cannot supply any of them; accepting only the direct operand would still lose every flow, so the declaration is refused. Probing also found the failure is WORSE than the task row: a literal in `type T = 1e999`, `interface I { a: 1e999 }`, `enum E { A = 1e999 }` (or a type naming one: `type U = T | string`) threw out of `collectTypeDecls` and ended `extractProgram` for the WHOLE project (all declarations of all modules lost), not one `TSL-E241`.
  - New code **TSL-E218** (expr block, CCR-EL-227; `diagnostics.ts`, spec 008 rev 1.38, `spec/README.md` rev 1.225). `packages/front/src/literal-range.ts` (new): `firstNonFiniteLiteral`, a syntactic walk (no checker query) for a `NumericLiteral` with `!Number.isFinite(Number(text))`, exempting a literal that is a property NAME (`{ 1e999: 3 }`, `interface I { 1e999: number }`: a key, extracted today and still extracted; Lean row passed). `lower/module.ts`: `nonFiniteDeclaration` (function, interface, alias, enum, class statements) and a per-declarator check in `lowerModuleConst`, both before the first checker query, refuse `TSL-E218` located AT THE LITERAL with its text and the hint `Infinity`/`-Infinity`; a sibling declarator (`const a = 1e999, b = 2`) is not collateral. `tsapi.ts`: `contain` classifies the native `+Inf`/`-Inf` marshalling panic; `certain` throws the new `InfiniteLiteralTypeError` for it (other panics unchanged). `containFailure` turns that error into `TSL-E218` at the declaration (a reader of a refused constant, a parameter/return/member typed by it) instead of `TSL-E241`. `types.ts`: `collectTypeDecls` skips a statement that spells the literal and, for a type that only NAMES one, rolls back the pass, sets the offending declaration aside and re-runs (`CollectProgress` names it; one more declaration per retry), then refuses it `TSL-E218` once the pass succeeds, so the project survives. `trust.ts`: the unreadable type is a number literal type, never `any`, so the scan reads it as answered (it made the sibling declarator `TSL-E241 not trusted`).
  - Tests: `packages/front/test/numeric-literal-range.test.ts` (11 tests) + fixture `fixtures/numeric-literal-range/{input,other,tsconfig}` (12+ controls incl. the largest double, `1.797693134862315807e308` (just under the round-up tie) and `1e-999`; 34 direct refusals in every position incl. `1e999`/`2e308`/`-1e999` in a return, a comparison and `case` labels, hex/binary/exponent/separator spellings; 11 dependents; another module importing them; innocents declared AFTER the refused ones). Red first: on the pre-change `src/` the file fails to load (the uncaught panic of the whole extraction).
- Acceptance: `pnpm typecheck:packages` exit 0; `node scripts/check-front-hygiene.mjs` exit 0; `node scripts/check-plan.mjs` exit 0 (only the branch-stale tracker warning, PROTOCOL §5); `node scripts/gen-tsir-goldens.mjs --check` exit 0 (48 byte-identical); `gen-corpus-lean --check` exit 0 (129); `gen-lean-grids --check` exit 0; `gen-lean-tokens --check` exit 0; `gen-loop-examples --check` exit 0; `node spec/scripts/check-registries.mjs && check-links.mjs && check-ccr.mjs` exit 0 (221 CCRs registered and cited); `pnpm exec vitest run packages/front` exit 0 (73 files, 4681 tests, before the second fixture file was added; the new file alone 11/11); **one full `pnpm check` exit 0** on tree 97ddc907 (9030 passed, exactly 3 KNOWN-FAILURE lines, the evaluate-decision differential, no load timeouts, load 7-9 throughout). Census: clean worktree of 11e4415e vs this branch, `node scripts/tsl-census.mjs` then `cmp .reports/tsl/census/qadi.json`: identical (no TSL-E218 in the qadi core); the committed qadi.json was restored. Under `../qadi` the two census runs wrote only the 70 files of `node_modules/.cache/tsl-census` (known, T-TRK-16).
- Tree: 97ddc907fb22f0d713c6c70a818a388cfa12e2ba (code commit 5fb5c7c7); base 11e4415e.
- Baseline-only: yes (only the 3 evaluate-decision differential KNOWN-FAILUREs).
- Probes: 17 mutations on the new tests: M1 declarator guard removed, M2 statement guard removed, M3 collection skip removed, M4 no retry in `collectTypeDecls` (project lost), M5 panic classification never matches, M6 `certain` throws the generic error, M7 `containFailure` classification removed, M9 property names treated as values, M10 trust scan reads the infinite type as unanswered, M11 culprit not tracked in the alias pass (an innocent declaration is set aside), M12 set-aside declaration gets no/E241 diagnostic, M14 message does not name the literal, M15 located at the statement not the literal, M16 hint drops the spelling, M17 guard that never fires (the task's "lower 1e999 as 0" has no analogue: nothing is lowered; this is its equivalent), M18 classes not guarded: **16 killed, 1 survivor**. Survivor M8 (`parseFloat(text)` for `Number(text)`): equivalent, the checker's `.text` of a numeric literal is the normalised decimal string, on which the two agree (the hex row is covered). The task's "drop the label refusal" is M1/M2: `case 1e999:` / `case -1e999:` are refused by the same declaration guard (T-CHK-33's `refusedInfinity` labels, written `Infinity`, are unchanged). An earlier run left M11 and a redundant name registration (`aliases.set` of the set-aside name, unobservable: every reference asks the checker for the same unreadable type) alive; the fixture gained trailing innocents and the dead registration was deleted.
- Regenerated artifacts: unchanged (goldens 48, corpus 129, grids, tokens, loop examples all byte-identical; the corpus digest has no input change: no claims-part diff).
- Flakes: none.
- Evidence: Node-vs-real-Lean probe, run once as a throwaway translate test (not committed: no literal is lowered, and a new spawning row would need `vitest.config.ts` or `loops.test.ts`, which `T-PIPE-07`/`T-P0-61` own): in the real Lean compiler, `1e308`, `1.7976931348623157e308`, `1.797693134862315807e308` (all `JsNum.int` of the exact double), `1e-999` (0), `Infinity`, `-Infinity`, `x === Infinity` over `-Infinity, Infinity, 0, 1e308, NaN`, `x + 1` over `±Infinity, 5` and `({ 1e999: 3 }).Infinity` agree with Node; `1e308 + 1e308` is Node `Infinity` but Lean `failModel .unsafeNumber` (the documented loud model failure past 2^53, `Num.lean` `add`), never a silent value. So the Lean side models the VALUE soundly; the blocker is the type. Node facts are also pinned in the test (`1e999`, `2e308`, `0.1e1000`, `1E999`, hex past 2^1024, `1.797693134862315808e308` are `Infinity`; `...807e308` is `Number.MAX_VALUE`). Commit 5fb5c7c7.
- Deviations: (1) New code `TSL-E218`, CCR-EL-227 (the task said "a code from the front block"; no existing row fits: `TSL-E214` is an unsupported expression FORM and the literal also sits in types). (2) Touches grew by a plan commit on main (a15b6379: `module.ts`, `types.ts`, `tsapi.ts`, `diagnostics.ts`, `literal-range.ts`, spec 008/README; `T-CHK-13` depends on `T-CHK-35`, which orders `T-CHK-14/15/22/25/26/29/30` through their existing edges to `T-CHK-13`) and on this branch by `trust.ts` (no open task lists it) and the path of `literal-range.ts` (`src/`, not `src/lower/`, because `types.ts` imports it). `depends_on: [T-CHK-33]` dropped (merged). (3) No Node-vs-Lean rows are committed (nothing is lowered; probe above). (4) The `lower/expr.ts` path the task anticipated was not needed: the guard is per declaration in `module.ts`, so the label refusal lives with the rest.
- Open: no follow-up filed (a separate filer files on main). Needing filing: (a) `collectTypeDecls` contains only `InfiniteLiteralTypeError`: any OTHER contained panic reaching one of its `certain` reads still throws out of `extractProgram` and loses every module; the retry/set-aside here generalises (refuse the offending declaration `TSL-E241`, keep the rest) and belongs with `T-CHK-13` (it edits `types.ts` and the panic sweep, and now depends on this task). (b) `refuseUnanswered` (extract.ts) and the trust scan treat an unanswered node as "not trusted" with a message about `any` values; a sibling declarator of a refused statement shares its statement span, so it is held by the statement's unknowns (fixed here for the infinite case by answering the number type; the general sibling-declarator over-refusal stays, rare).
- Next: the reviewer should re-run `pnpm check` only if the rebase brings `T-CHK-34`'s spec 008 edit into conflict (the code table and Change History are append-only, keep both, renumber nothing: CCR-EL-227 is reserved). `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` prints nothing.

### 2026-10-10T08:30Z · claude-chk35-reviewer · review → done
- Reviewed independently; rebased onto main 6e9cfe8d (spec 008 1.38 -> 1.39, README 1.225 -> 1.226, CCR-EL-227 kept; CCR-EL-225 of T-FLOW-16 kept below it).
- Checker limitation verified directly: the native server panics `json: cannot marshal from Go float64 within "/0/value": unsupported value: +Inf` on every query returning the type of `1e999`. Refusal vs lowering: also not liftable because TSIR `lit` is JSON (`Infinity` is a `libConst`, never a `lit`) and the type of a holder (`const k = 1e999`, `type T = 1e999`) cannot be read. Accepted.
- Differential vs clean main (about 150 snippets, one project each): boundary (`1.7976931348623157e308`, `...158e308`, tie `...807e308` and tie-1 decimal, `...159e308`, 2^1024-2^970 decimal, `1e-999`, `5e-324`, hex/binary/octal/separators/`.5e3`/`5.`, JSDoc `@type {1e999}`) differ only where the literal really is infinite; no finite literal is newly refused. Every literal-in-expression context (Effect.gen, try, loops, Map/Set, templates, defaults, closures, class methods) gives E218, never THROW; control (1e308) IR identical.
- Mutations: 15 run on the new tests (literal test never fires, property-name exemption off/over-wide, threshold, statement guard, declarator guard, gather skip, retry, panic classification, certain, containFailure, trust, set-aside refusal, message, rollback): 15 killed, 0 survivors. Control: new test file on clean main sources fails to load (whole-project throw).
- Census: clean main vs branch `.reports/tsl/census/qadi.json` byte-identical. Cheap gates, five generators `--check`, check-registries/links/ccr: exit 0.
- Unfiled gaps (see report): service-port type arguments (`Context.Service<1e999>`, `<typeof K>`, class form) still abort the project from `serviceTable` (stale `progress.current`); syntactic over-approximation refuses a transparent alias that used a literal as a key type (`I[1e999]`, `Record<1e999,X>`, `Pick/Omit`, mapped `[k in 1e999]`; users still extract); an already-refused declaration now reports E218 ahead of its older cause.
