---
id: T-FLOW-37
title: "No translator test builds a DeclarationScope by hand, and D-05's literal deletion gates hold (or are corrected at the decision level)"
phase: FLOW
lane: translate
status: in-progress
owner: wf37-impl-T-FLOW-37
claimed_at: 2026-12-02T20:37:20Z
size: S
priority: normal
depends_on: [T-P6-08, T-P6-14, T-P0-36]
human_gate: null
touches:
  - "packages/translate/test/convert.test.ts"
  - "packages/translate/test/alias-lens.test.ts"
  - "packages/translate/test/adapter-json.test.ts"
  - "packages/translate/test/names.test.ts"
  - "packages/translate/test/mutation-convert.test.ts"
  - "packages/translate/test/declaration-scope.test.ts"
  - "packages/translate/test/support/**"
  - "packages/translate/src/scope.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/lean-names.ts"
  - "scripts/check-regeneration.mjs"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-05]
findings: [C10.24]
fulfils: []
relates: [T-OUT-EXIT, T-FLOW-05, T-VAL-08, T-P5-10, T-OUT-01, T-OUT-06]
---

# T-FLOW-37 — No translator test builds a DeclarationScope by hand, and D-05's literal deletion gates hold (or are corrected at the decision level)

## Goal
D-05 Decision 6 ("No test builds a scope by hand") and the literal deletion-check commands of T-OUT-EXIT (D-05 Verification) hold on `main` with no classified exception: either the code and tests are changed so each pattern returns its expected result, or a clarifying decision records the corrected gate wording, with the evidence, and the gate is re-run in that wording.

## Why
Found by the T-OUT-EXIT review (findings F1 and F2, 2026-12-02, `[wf34-impl-T-OUT-EXIT]`). Measured on `main` @ `f8d623af`:
- **Decision 6 violated.** `packages/translate/test/convert.test.ts:68-75` (written by T-FLOW-05) and `packages/translate/test/alias-lens.test.ts:103-114` (T-VAL-08) build `DeclarationScope` object literals by hand (`errName: "ε"`, `backward: null`, `flows: { sites: [], opaque: [], targetOf: () => undefined }`, ...). Both build every required field from a real `indexProgram` and `leanNames(...).forDeclaration(...)`, so the C10.4/C10.5 defect (a left-out field changes behaviour silently) cannot return through them. But D-05 binds as written, and the decision's Rationale ("internal seams ... may have their own tests") does not say that a test may build the scope itself.
- **D-05 Verification gate fails literally.** `rg -n "fresh: \(" packages/translate/test` → 1 hit: `test/adapter-json.test.ts:29`, the `FacadeLean` stub (`{ type, field, fresh }`) of T-P5-10's JSON adapter tests. It is not a scope, but the gate (stated as "0 hits (no hand-built scope)") is over-broad for it.
- **T-OUT-EXIT deletion pattern hits non-residuals.** `rg -n "moduleFiles|FunsExternal_Template|translateProgram|translateModules|oracleTable|moduleIdentity|withLeanRoot|currentLeanRoot" packages scripts --glob '!**/node_modules/**'` → `packages/translate/src/lean-names.ts:11,125,496` (the internal `moduleIdentity`, the implementation of `LeanNames.module`, not exported from `index.ts`), `packages/translate/test/names.test.ts:17,89,90` (its unit assertions) and `scripts/check-regeneration.mjs:6` (a history comment naming the deleted `FunsExternal_Template.lean`). The transitional export the pattern targets is gone (`rg -n moduleIdentity packages/cli/src scripts packages/translate/src/index.ts` → only the comment). Further `fresh: (` hits in `packages/translate/src` (`facade.ts:46,287`, `adapters/json.ts:56`, `expr.ts:677`, `lean-names.ts:289`) are the `FacadeLean` port and `reservingFresh`'s parameter, not scopes.
- PROTOCOL §11.4: a gate that is over-broad is fixed by a task, with evidence, never ticked as met. T-OUT-EXIT ticks its deletion-check line "met as classified in its report §2" and names this task as the owner of the literal residuals.

## Findings addressed
- C10.24: fully (both halves: the two hand-built scopes, and the three literal gate residuals).

## Decision
- **D-05 Decision 6:** `DeclarationScope` is internal, every field is required, and no test builds one by hand.
- **D-05 Verification, structural gates:** `fresh: (` in `packages/translate/test`: 0 hits. The T-OUT-EXIT deletion pattern (`moduleIdentity|FunsExternal_Template|...`) returns no match.
- If either is wrong as written, PROTOCOL §15 / §10: record the evidence, propose a clarifying `D-NN` (next free: `D-15`), and do not improvise.

## Read first
- `.tasks/decisions/D-05-translator-linking.md` Decision 6, Rationale ("Seam placement"), Verification.
- `.tasks/reports/OUT-exit.md` §2 (the deletion-check output and the classification of each hit) and §5.
- `packages/translate/src/scope.ts` (the `DeclarationScope` type) and the two production construction sites: `packages/translate/src/funs.ts:125` (functions) and `:556` (constants).
- `packages/translate/test/support/translate-one.ts` (the one test helper that goes through `translate()`).

## Deliverables
Route A (preferred: the literal gates hold):
- **One internal scope constructor** in `packages/translate/src/scope.ts` (not exported from `index.ts`), with every field a required parameter or derived from the program index and the declaration id. `funs.ts` builds both of its scopes through it (byte-identical corpus). `convert.test.ts` and `alias-lens.test.ts` get their probe scope from it, so no test spells a `DeclarationScope` literal.
- **`adapter-json.test.ts`:** the `FacadeLean` stub no longer spells `fresh: (`; preferably reuse a production stub (`adapters/json.ts` `NO_NAMES`, exported only to the package's tests if needed) or build the stub through a named helper, not a rename for the grep's sake.
- **`moduleIdentity`:** rename the internal function (`lean-names.ts`, its two `names.test.ts` assertions) so the T-OUT-EXIT pattern no longer matches, keeping the assertions; reword the `scripts/check-regeneration.mjs:6` history comment so it does not name the deleted template file. (Touching `scripts/**` makes this a PROTOCOL §7 exception (a) task: the implementer runs the full check once.)

Route B (only for a hit where route A would add a seam D-05 forbids, with the evidence):
- A clarifying decision `.tasks/decisions/D-15-*.md` (amend `touches` per PROTOCOL §6.3) that states the corrected gate wording (for example "no `DeclarationScope` object literal in `packages/translate/test`": `rg -n ": DeclarationScope = \{|errName:" packages/translate/test` → 0 hits) and why. A `D-NN` is binding once it is decided per its own process; until then this task is `needs-human` or `blocked` per PROTOCOL §10, not `done`.

## Instructions
1. Re-run the three commands under **Why** on `main` and record the hits (they may have moved).
2. Apply route A for each hit; use route B only for a hit where route A is impossible without a new exported seam, and say which.
3. Keep the corpus byte-identical: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
4. Keep the assertion count: `rg -c "expect\(" packages/translate/test | awk -F: '{s+=$2} END {print s}'` ≥ the count before this task (record both).

## Tests replaced (deleted / moved)
- **New at the interface:** none required; if the scope constructor is added, one unit test that it fills every field from the index (a left-out field is a type error, not a test).
- **Deleted:** none. The `convert.test.ts`, `alias-lens.test.ts`, `adapter-json.test.ts` and `names.test.ts` assertions are kept; only how the scope, the stub or the function name is obtained changes.
- **Kept unchanged (regression guards):** `packages/translate/test/**` other than the four files above.

## Acceptance criteria
- [ ] No hand-built scope: `rg -n "errName:|flows: \{ sites:" packages/translate/test` → no match (both literals today carry these fields; or the D-15 wording, if route B).
- [ ] D-05 gate: `rg -n "fresh: \(" packages/translate/test` → no match (or the D-15 wording).
- [ ] T-OUT-EXIT pattern: `rg -n "moduleFiles|FunsExternal_Template|translateProgram|translateModules|oracleTable|moduleIdentity|withLeanRoot|currentLeanRoot" packages scripts --glob '!**/node_modules/**'` → no match (or the D-15 wording).
- [ ] Byte-identical corpus: `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0.
- [ ] `expect(` total in `packages/translate/test` ≥ the count before this task.
- [ ] `npx vitest run packages/translate` → exit 0.
- [ ] `pnpm check` exits 0 (§7 exception (a) if `scripts/**` changes; reviewer §9 step 5 or the merge train §9.1).
- [ ] `node scripts/check-plan.mjs` exits 0.

## Pitfalls
- **Do not game the grep.** Renaming `fresh:` to a method shorthand only to dodge the pattern meets the letter and not the intent; the intent is "no hand-built scope". If the honest fix for a hit is a corrected gate, take route B.
- **Do not export the scope.** `DeclarationScope` and its constructor stay internal (D-05: the only real seam is the package interface).
- **Byte identity.** Routing `funs.ts` through a constructor must not change the fresh-name order (D-05 Open risks).

## Out of scope
- The FLOW exit gate itself (T-FLOW-EXIT). Other `fresh: (` hits in `packages/translate/src` (the `FacadeLean` port is a real interface).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-02T05:00Z · wf34-impl-T-OUT-EXIT · filed (todo)
- Filed under PROTOCOL §6 step 5 from the T-OUT-EXIT review (findings F1, F2): finding C10.24, epic FLOW (the FLOW epic is open and owns `convert.test.ts` through T-FLOW-05), added to T-FLOW-EXIT `depends_on`. V10: depends on the in-flight `.plan` T-P6-08 (claimed, touches `packages/translate/src/**`); no open `.tasks` task shares its touches (V8).
