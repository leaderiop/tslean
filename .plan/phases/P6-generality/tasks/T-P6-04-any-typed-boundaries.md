---
id: T-P6-04
title: "Split TSL-E100 by origin (explicit `any` vs an untyped JavaScript binding) and verify JavaScript sources only under `checkJs`"
phase: P6
lane: front
status: done
owner: wf25-impl-T-P6-04
claimed_at: 2026-12-01T11:38:58Z
size: M
priority: normal
depends_on: [T-P6-02, T-P6-25, T-P6-26]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/project.ts"
  - "packages/front/src/diagnostics.ts"
  - "packages/front/test/any-typed-boundaries.test.ts"
  - "packages/front/test/fixtures/any-typed-boundaries/**"
  - "packages/front/test/types.test.ts"
  - "packages/front/test/project.test.ts"
  - "packages/front/test/diagnostics.test.ts"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/subset/002-supported-subset-v1.md"
  - "spec/README.md"
  - ".reports/tsl/census/generality/**"
kpis: [TSL-C3]
adrs: [ADR-EL-001, ADR-EL-006]
evidence: []
ccr: CCR-EL-273
---

# T-P6-04 — Split TSL-E100 by origin (explicit `any` vs an untyped JavaScript binding) and verify JavaScript sources only under `checkJs`

> **Status:** `done` · **Size:** M · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P6-02](T-P6-02-generality-census.md), [T-P6-25](T-P6-25-adr-006-types-are-an-input.md) (ADR-EL-006 clauses (b) and (d)), [T-P6-26](T-P6-26-per-flag-strict-gate.md) (the per-flag gate; both edit `project.ts`)
> **Filed by:** T-P6-02, generality census construct gap **#1** — `TSL-E100` *`any`*: 162 declarations in 2 libraries (luxon 146, zod 16) (`.reports/tsl/census/generality/report.md`, `census.json` `gaps[]`).

## Goal

Every TSL-E100 refusal says whether the `any` is written in the source (an annotation, a `JSDoc {*}`, a library `.d.ts`) or is the implicit type of an untyped JavaScript binding, and a project with JavaScript sources is verified only when the checker type-checks them (`checkJs`), so the JSDoc-typed part of a JavaScript library can extract.

## Why

The largest construct gap of the generality census, 162 declarations. 146 of them are luxon's: an `allowJs` project whose JavaScript parameters carry no type the checker can use, so every one is `any`. luxon's gate config (`tsconfig.ts-lean.json`, T-P6-01) sets `checkJs: false`, under which the checker reports no error in a JavaScript file at all: ADR-EL-006 (only type-valid input is verified) is then vacuous for those files, and the 13 luxon declarations the census counts as extracted were never type-checked. zod's 16 are written `any` annotations. The two have different fixes, so the census must be able to tell them apart before anything is admitted.

Census rows (first example per library, `census.json` → `gaps[].examples`):

- `luxon@4262a38` `v:src/datetime.js#adjustTime`: A value typed `any` cannot be verified: `any`
- `zod@ca42965` `t:src/ZodError.ts#ErrorMapCtx`: A value typed `any` cannot be verified: `any`

## Read first

- [the generality census report](../../../../.reports/tsl/census/generality/report.md) and `census.json` (T-P6-02), the group's rows
- [ADR-EL-006](../../../../spec/decisions/006-type-valid-input-only.md) (type-valid input only)
- `packages/front/src/types.ts` (the TSL-E100 mapping), the project loader's option checks (`packages/front/src/project.ts` or where the strict-mode check lives)
- [ADR-EL-001](../../../../spec/decisions/001-grow-by-constructs-not-idioms.md): the fix is the construct, for every program; no library-shaped recognizer (the `check-front-hygiene` idiom-name ban applies)

## Deliverables

- the TSL-E100 message carries the origin (`explicit any` / `implicit any of an untyped JavaScript binding`), with tests
- the project loader treats `allowJs` without `checkJs` as it treats a missing strict flag (ADR-EL-006), with a registered code and a test
- the regenerated census

## Instructions

1. Classify each `any` at the mapping site: an explicit `any` type node, a `JSDoc` `*`/`any`, a declaration-file `any`, or an implicit `any` (a JavaScript binding with no annotation). Put the class in the message so `constructOf` (T-P6-02) separates the groups.
2. Make `allowJs` without `checkJs` a project-configuration refusal (ADR-EL-006: the checker must have checked what is verified), or, if the owner prefers to keep such projects, a per-declaration refusal of every JavaScript declaration; either way never an extracted declaration the checker did not check. If this needs a decision beyond ADR-EL-006, follow PROTOCOL §10 and propose it in DECISIONS-NEEDED.
3. Measure luxon with `checkJs: true` in a scratch copy of its config (never edit `fixtures/generality/**`, T-P6-01's) and record the error count; report in the handoff whether the human should change the gate config (H-4 owns the corpus).
4. Leave explicit `any` refused: admitting it is not sound; the zod rows stay TSL-E100 with the explicit origin.

## Acceptance criteria

- [x] each origin has a test whose message names it — `pnpm vitest run packages/front/test/<the new test>` → exit 0
- [x] an `allowJs` project without `checkJs` never yields an extracted JavaScript declaration (a test)
- [x] the census is regenerated: `node scripts/tsl-census.mjs --corpus generality` then `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; the handoff lists the group's declaration count before and after, per library, and every other group that moved
- [x] `pnpm check` exits 0 on the branch, and PROTOCOL §7 Definition of Done is satisfied
- [x] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 (check-step 88)

## Pitfalls

- Do not treat the implicit `any` as `unknown` or as an opaque value to get extraction: that is a soundness change, not a construct (ADR-EL-006).
- The census's luxon numbers move when this lands; TSL-C3 may go DOWN (the unchecked JavaScript declarations stop counting). That is the point; say so in the handoff.

## Out of scope

- Changing the generality corpus or its gate configs (H-4, T-P6-01)
- Inferring types for untyped JavaScript

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-12-01T12:00Z · wf17-plan-H14 · todo → todo (plan amendment, PROTOCOL §6.3: H-14 settles instruction 2 and moves instruction 3 to the controls)
- Scope kept. H-14 (owner, 2026-12-01) amends ADR-EL-006 ("Types are an input", T-P6-25) and settles this task's open choices:
  - Instruction 2: take the **project-level** branch: `allowJs` without `checkJs` refuses the project configuration (ADR-EL-006 clause (b)). The per-declaration alternative is withdrawn; no DECISIONS-NEEDED entry is needed.
  - Implicit `any` is unreachable in an admitted project: it is TS7006 (an error-category diagnostic) under the per-flag gate (`noImplicitAny`, T-P6-26), so the project is refused before lowering. Keep the `implicit` origin in the classification for completeness, and state in the handoff that no admitted project can produce it.
  - Instruction 4 stands and is now clause (d): `any` of every origin (written, JSDoc, `.d.ts`, implicit) is never verified, and the checker's error type (`types.ts:1260`) is refused with it; `TSL-E100` names the origin.
  - Instruction 3 (luxon with `checkJs: true`): luxon@4262a38 is now a census **control** (D-13 §7), not a corpus member. The measurement exists (713 errors, 365 TS7006; panel evidence `.tmp/p6dec/lux-checkjs.txt`); record it in the handoff as controls evidence for T-P6-29 instead of re-deciding the gate config. "Changing the generality corpus" stays out of scope (D-13, T-P6-01b).
- `depends_on`: += T-P6-25 (the amended clauses), T-P6-26 (shares `project.ts`).
- The census acceptance stands; T-P6-29 depends on this task (the controls' "0 declarations extracted from unchecked input" rests on the `allowJs` refusal).

### 2026-12-01T04:42Z · wf-plan-touches · todo (plan amendment, PROTOCOL §6.3)
- touches narrowed (plan, wf-plan-touches): `packages/front/test/**` → `packages/front/test/any-typed-boundaries.test.ts`, `packages/front/test/fixtures/any-typed-boundaries/**`, `packages/front/test/types.test.ts`, `packages/front/test/project.test.ts`, `packages/front/test/diagnostics.test.ts`

### 2026-12-01T12:20Z · wf25-impl-T-P6-04 · in-progress → review
- Did: ADR-EL-006 clause (b): `allowJs` on without `checkJs` on refuses the project configuration with the new loader code **`TSL-E007`** (`packages/front/src/project.ts` `javaScriptCheckErrors`, after the `TSL-E002` refusals; registered in `diagnostics.ts` `CODES` and EL-COMP-008 1.58; EL-SUBSET-002 1.5 fills rule TYPE-IN-2's code). Clause (d): the `TSL-E100` detail names the origin (`types.ts` `anyOrigin`, `ANY_ORIGIN_TEXT`): `explicit \`any\``, `` `any` written in JSDoc `` (JSDoc `*`/`any`, reparsed into the site's annotation), `` `any` from a declaration file `` (the value read or called is declared only in `.d.ts` files: `JSON.parse`, `new Map()`), `implicit \`any\` of an untyped JavaScript binding` (unannotated JS parameter), `implicit \`any\` of a variable declared without a type or an initializer` (`let y`), `` `any` reached through another declaration `` (nothing written at the site), `the checker's error type`. The refusal is unchanged for every origin (Instruction 4); the text is the census construct key (no ` (`/`: `/`; `/` — ` inside, checked with `constructOf`). CCR-EL-273 (spec/README 1.271, EL-COMP-008 1.58, EL-SUBSET-002 1.5).
- Deviations (for the reviewer):
  - Instruction 2 took the project-level branch (H-14). A new code `TSL-E007` (reserved slot of the loader block) instead of reusing `TSL-E002`: the deliverable asks for "a registered code", TYPE-IN-2 said "the `allowJs` refusal code T-P6-04 registers", and a distinct code lets the CLI/census tell "JavaScript unchecked" from "strict flag off".
  - §6.3 scope amendment: touches += `spec/subset/002-supported-subset-v1.md` (TYPE-IN-2's code cell named this task as its owner) and `spec/README.md` (the CCR register entry, append-only Change History; §1 already allows it). No active task touches either except T-P3-10's append-only README cell (warning only).
  - Origins beyond the four listed: `indirect` (no `any` written at the site; e.g. 6 zod rows `t:src/types.ts#AnyZodTuple` reach `ZodTypeAny = ZodType<any, any, any>` through an alias) and `implicitVariable`. So the zod rows are 10 `explicit` + 6 `indirect`, not 16 `explicit`: the 6 do not write `any` at the refused declaration. Both stay TSL-E100.
  - Finding (H-14 note "implicit any is unreachable in an admitted project"): true for parameters (TS7006), NOT for an evolving `let y` with no initializer: `noImplicitAny` admits it when every use is typed, in TypeScript and in checked JavaScript (fixture `jsdoc/input.js#untypedLocal`, no project error). It is still refused TSL-E100 (`implicitVariable`), so no soundness gap; recorded so T-P6-29/controls text does not over-claim.
  - Not done, noted: a JavaScript (or TypeScript) file carrying `// @ts-nocheck` is not checked even under `checkJs`; the loader does not refuse it. Out of this task's clause (b) (a configuration rule); a candidate follow-up for the owner/planner.
- Acceptance:
  - each origin has a test whose message names it: `npx vitest run packages/front/test/any-typed-boundaries.test.ts` → exit 0, 14 passed (explicit, JSDoc, declaration file, implicit parameter, implicit variable, indirect ×4 shapes; error type in `types.test.ts` "a type carrying the checker's Any bit…" now pins `the checker's error type`)
  - `allowJs` without `checkJs` never yields an extracted JavaScript declaration: same file, "never yields an extracted JavaScript declaration: the type-valid door refuses before lowering" (`extractTypeValid` throws `ProjectErrors` `[TSL-E007]`), plus "the unchecked file is the hazard…" (through the untyped door the fixture's `/** @type {number} */ ("not a number")` extracts; under `checkJs` it is TS2352, verified); `project.test.ts` 5-row table (allowJs on/unset/off × checkJs) and the E002-then-E007 order
  - census: `node scripts/tsl-census.mjs --corpus generality` → exit 0, then `--check` → exit 0; re-run twice byte-identical (`cmp` of census.json and report.md). TSL-C3 4.16 % (40/962, 5 of 5 libraries) → 3.96 % (26/657, 4 of 5): luxon@4262a38 (`allowJs`, `checkJs: false`) is now "project refused" (TSL-E007); its 14 "extracted" declarations were never type-checked (the Pitfall: TSL-C3 goes down, which is the point).
    - TSL-E100 group, before: `` `any` `` 165 decls (luxon 147, tempo 2, zod 16). After: `explicit \`any\`` 10 (zod 10); `` `any` reached through another declaration `` 6 (zod 6); `` `any` from a declaration file `` 2 (tempo 2: `v:src/common.ts#dayPeriodMap`, `new Map()`); luxon 0 (project refused). Code table: TSL-E100 177 → 15.
    - Every other group that moved is luxon leaving (zod/tempo/std-semver/compare-versions unchanged): TSL-E107 class 66→41, TSL-E121 heritage 50→38, TSL-E244 module state 48→4, TSL-E213 identifier 36→35, TSL-E208 regex 31→20, TSL-E121 member 13→1, TSL-E230 default param 10→9, TSL-E231 `let` 9→2, TSL-E205 new RegExp 7→6, TSL-E104 mixed index 7→6, TSL-E213 callee 7→5; gone: TSL-E213 RegExp/Intl ambient, TSL-E230 no simple name, TSL-E305, TSL-E205 Intl.DateTimeFormat, TSL-E242, TSL-E313 `Map#clear`, TSL-E502, TSL-E507.
  - `node scripts/tsl-census.mjs --corpus generality --check` → exit 0; `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 88-census-generality-fresh` → exit 0
  - `pnpm check` exits 0: deferred to §9 step 5 (§7 amended 2026-12-01; no exception (a)/(b): the diff touches no `scripts/**`, `package.json`, lockfile, lakefile, toolchain, `schema.ts` or `vitest.config.*`)
- Controls evidence for T-P6-29 (Instruction 3, D-13 §7): luxon@4262a38 with `checkJs: true` (scratch config `.tmp/luxcheckjs/tsconfig.json` extending the gate config; `fixtures/generality/**` untouched) through `withProject` → 713 `TSL-E001` (365 TS7006, 68 TS2339, 67 TS2322, 54 TS7053, 19 TS2345), matching the panel's `.tmp/p6dec/lux-checkjs.txt` (713, 365 TS7006); under its committed gate config → exactly one error, `TSL-E007`. So the controls' "0 declarations extracted from unchecked input" holds for luxon now. The gate config is H-4/D-13's (luxon is a control), not changed here.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (585 tasks valid; warnings: append-only overlaps on 008/README with T-P2-36/T-P3-10, stale tracker by design on the branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (267 registered, 267 cited); `npx vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 219 passed (new test file needs no SPAWNING_TESTS entry: rule (d) green).
- Pre-review gate: `npx vitest run packages/front` → 103 files, 7296 passed (first run caught `lower-panic.test.ts` "every contained read and certain wrap … is reached": a `certain(() => adapter.declarationPaths(...))` no sweep fixture reaches; fixed by reading `declarationPaths` bare as its other callers do, since it is not a contained query; re-run green). Check-steps, one per command (`TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <name>`): 71-census-freshness, 88-census-generality-fresh, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean, 70-front-hygiene → each exit 0 (no TSIR golden or Lean corpus mentions TSL-E100 or allowJs).
- Implementer mutations (each run against any-typed-boundaries + project + types tests; scratch runner, restored with `git checkout`):
  - TSL-E007 guard → `return []` → killed by "never yields an extracted JavaScript declaration"
  - `checkJs === true` → `checkJs !== false` → killed by project.test "allowJs on, checkJs unset"
  - drop `allowJs !== true ||` → killed by "admits allowJs with checkJs on, and a project without allowJs"
  - `...javaScriptErrors` removed from `errors` → killed by "refuses the configuration at the tsconfig"
  - `if (!facts.has("any")) return "error"` removed → killed by types.test "a type carrying the checker's Any bit…"
  - `javaScript = false` → killed by "a JSDoc `*` or `any`…"
  - binding name not lifted to its declaration → killed by the JSDoc test and the implicit-variable test
  - annotation always `written` → killed by "an `any` no annotation at the site writes…" and the imported `.d.ts` test
  - JS parameter `implicit` branch off → killed by "an untyped JavaScript parameter is implicit"
  - `javaScript &&` dropped from it → killed by "an unannotated TypeScript parameter the lib types `any` by context…"
  - `initializer === undefined` dropped → killed by "an `any` no annotation at the site writes…" (`localParse`)
  - value-expression branch off → killed by "an `any` the value takes from a declaration file"; callee not unwrapped → same test
  - `paths.every` → `paths.some` → killed by "a member declared in the lib and augmented in the module…"
  - final branch always `indirect` → killed by the explicit test; always `written` → killed by the imported `.d.ts` test (`FromDeclFile`)
  - `writesAny` ignores `JSDocAllType` → killed by the JSDoc test; `writesAny` does not descend → killed by the explicit test and types.test
  - JS written read as `explicit` → killed by the JSDoc test; detail back to `` `any` `` → killed by every origin test
  - SURVIVOR: dropping `paths.length > 0 &&` (a symbol with no declaration at a call or name would read "from a declaration file"). No fixture produces a TSL-E100 at a call or name whose symbol has no declaration (attempts: an inline callee is TSL-E213 first; a mapped-type member read is refused at its `const` binding); message-only, never a refusal change. Kept as a defensive guard.
  - An earlier redundant branch (type declarations before the binding test) survived its removal as equivalent; it was removed (folded into the final type-node branch).
- Deterministic outputs: census regenerated twice, byte-identical.
- No tracker edits on the branch; `git diff --stat main...HEAD` lists only touches (with the §6.3 amendment above).
- Open: the `@ts-nocheck` gap above; T-P6-29 can cite the controls evidence. Next: reviewer (§9); train or solo at the reviewer's choice (not exception (a)/(b)).


### 2026-12-01T13:50Z · wf25-rev-T-P6-04 · review → review (approved (train))
- Did: independent review per PROTOCOL §9 steps 1–5 (train variant, §9.1; not a solo exception: no §7 (a)/(b) path in the diff, not an exit task, priority normal). Rebased onto main ffbccd7f (T-P0-69 merged meanwhile): conflicts only in the generality census (resolved by regenerating it) and the spec/README Change History cell (kept both entries in merge order: T-P0-69's CCR-EL-261 stays 1.271, this task's CCR-EL-273 is now 1.272, Revision 1.272). The CCR-EL-273 entry's TSL-C3 figures restated for the rebased main: 4.26 % (41/962) → 4.11 % (27/657) (T-P0-69 kept tempo `fixedLength`, +1 on both sides; luxon still 14 extracted before, refused after).
- Step 1 (diff vs Deliverables/Out of scope/Pitfalls/H-14/D-13): clause (b) project-level refusal (`javaScriptCheckErrors`, after the TSL-E002 refusals, located at the tsconfig, category error) and clause (d) origin in the TSL-E100 detail (`anyOrigin`, `ANY_ORIGIN_TEXT`), refusal unchanged for every origin; `fixtures/generality/**` untouched; no type inference for JS; `git diff --stat main...HEAD` inside touches (with the §6.3 amendment); `git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → empty.
- Acceptance (re-run, never from the implementer's log):
  - `npx vitest run packages/front/test/any-typed-boundaries.test.ts packages/front/test/project.test.ts packages/front/test/types.test.ts packages/front/test/diagnostics.test.ts` → exit 0, 79 passed (each origin's message; TSL-E007 table; extractTypeValid throws ProjectErrors [TSL-E007]).
  - census: `node scripts/tsl-census.mjs --corpus generality` twice → byte-identical (sha1 census.json/report.md equal), then `--check` → exit 0, on the pre-rebase head and again on the rebased tree. Pre-rebase vs base 8c73d453: the four non-luxon libraries' rows identical (jq hash), only gap change outside luxon is TSL-E100 `any` {tempo 2, zod 16} → `any` from a declaration file {tempo 2}, `any` reached through another declaration {zod 6}, explicit `any` {zod 10}; the same holds against rebased main ffbccd7f. The implementer's before/after per library is reproduced.
  - luxon under its committed gate config: `ts-lean extract --project fixtures/generality/luxon@4262a38/tsconfig.ts-lean.json` → exit 2, exactly one diagnostic `TSL-E007`. Controls evidence reproduced with a scratch `.tmp/revlux/tsconfig.json` (extends the gate config, `checkJs: true`): 713 TSL-E001, 365 of them TS7006 (plus one TSL-E005 from the scratch location only).
  - `pnpm check` exits 0: left to the merge train (§9.1 step 3/4 ticks it).
- Probes (§9 step 3, independent; scratch runner, every file restored with `git checkout`):
  - E007 pushed before E002 → killed (project.test "reports TSL-E007 after the strict-family refusals").
  - E007 category error → warning → killed (any-typed-boundaries "refuses the configuration at the tsconfig").
  - VariableDeclaration dropped from the annotated bindings → killed (implicit-variable and implicit-parameter tests).
  - an annotation that writes no `any` read as written → killed (indirect tests), and the census `--check` turns stale too (zod's 6 indirect rows).
  - JavaScript-file regex never matching .js → killed (JSDoc, implicit, explicit tests).
  - SURVIVORS (message-only; each also leaves the census `--check` green and a throwaway probe of an aliased `any` return, a lib `PropertyDescriptor.value` read and `JSON.parse` unchanged): FunctionDeclaration dropped from the function-likes; the `name === at` test of an identifier's parent binding dropped; Identifier, resp. PropertyAccessExpression, dropped from the value expressions; `sourceFileOf(at)` replaced by the context file. None changes a refusal (the TSL-E100 is emitted before `anyOrigin` is asked), so ADR-EL-006 is unaffected; they only weaken the origin wording on shapes no fixture reaches (an identifier declared only in a `.d.ts` is TSL-E213 first). Accepted as non-blocking; noted for whoever next touches `anyOrigin`.
- Pre-merge gate on the rebased tree (§9 step 5, train): `npx vitest run packages/front` → exit 0, 103 files, 7297 passed (load 42); `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step <s>` one per command for 70-front-hygiene, 71-census-freshness, 88-census-generality-fresh, 71-tsir-determinism, 72-tsir-goldens, 73-assumptions, 74-corpus-lean → each exit 0.
- Cheap gates (rebased tree): `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → "front hygiene: ok"; `node scripts/check-plan.mjs` → exit 0 (585 valid, 4 warnings: append-only overlap with T-P3-10, stale trackers by design on a branch); `node spec/scripts/check-registries.mjs && node spec/scripts/check-links.mjs && node spec/scripts/check-ccr.mjs` → exit 0 (268 registered, 268 cited); `npx vitest run tests/census-generality.test.ts tests/vitest-projects.test.ts tests/check-plan.test.ts` → 219 passed.
- Regenerated artifacts: `.reports/tsl/census/generality/**` regenerated on the rebased inputs (in the rebased census commit); a second regeneration on the final tree is byte-identical, `--check` exit 0. No TSIR golden, Lean corpus or digest is listed or changed (steps 72/74 green).
- Baseline-only: not applicable yet (no full run; the train's gate decides).
- Flakes: none.
- Deviations: 1 (new code TSL-E007 in a reserved loader slot) accepted: TYPE-IN-2 named "the allowJs refusal code T-P6-04 registers" and a distinct code separates "JavaScript unchecked" from a strict flag. 2 (§6.3 touches += spec/subset/002, spec/README.md) accepted: both are this task's spec registers; only the append-only README cell overlaps T-P3-10. 3 (seven origins) accepted: finer than the four listed, all still TSL-E100; reproduced in the census (zod 10 explicit + 6 indirect). 4 (implicit `let y` reachable in an admitted project) confirmed by the jsdoc fixture (no project error, refused TSL-E100 `implicitVariable`): T-P6-29/controls text must not claim "implicit any is unreachable" without that qualifier. 5 (`// @ts-nocheck` not refused) confirmed real and pre-existing (no code under packages/front/src mentions nocheck; it applies to TypeScript files too, not only JavaScript): out of clause (b)'s configuration rule, but it is missing work that §6 step 5 says to file; NOT filed by this task — the orchestrator/planner should file it (an unchecked file under `@ts-nocheck` must not be verified, ADR-EL-006). 6 (implementer survivor `paths.length > 0 &&`) accepted as message-only.
- Open: file the `@ts-nocheck` follow-up (deviation 5).
- Next: merge train (§9.1). Not a solo exception.
train: ready

### 2026-12-01T13:25Z · wf25-train-2 · review → done
- Train wf25-train-2 (PROTOCOL §9.1), carrying T-P6-04 alone. Boarded 12:57Z on main c0b6b2f2 (after wf26-train-1 released the board; T-P2-63 merged meanwhile); I am not this task's reviewer.
- Stack: rebased the branch's 10 commits (ffbccd7f..6c902ea2) onto main c0b6b2f2 with no conflict (main's new commits touch only packages/tsir tests and the mutation-catalogue golden). Top of the stack: 44415907.
- R4: the task lists no TSIR golden, Lean corpus or digest, so there was nothing to run; its listed generality census is fresh on the stack (`node scripts/tsl-census.mjs --corpus generality --check` → exit 0), so no regeneration commit.
- full gate: train wf25-train-2, `pnpm check` on 44415907 (detached worktree, load at start 23.63) → exit 0, "run-check: all steps passed"; vitest 357 of 358 files passed, 12597 passed, 3 failed. The 3 failures are the known KNOWN-FAILURE `evaluate-decision.differential` tests. baseline-only: yes.
- Main did not move during the gate (c0b6b2f2..main is empty).
- Ticked the acceptance line "`pnpm check` exits 0" from this run. Status: done.
