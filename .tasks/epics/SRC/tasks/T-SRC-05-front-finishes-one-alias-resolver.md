---
id: T-SRC-05
title: "Finish D-10's one alias resolver in the front: two hand-written alias lookups in lower/expr.ts and the depth-8 alias walk of the spec wrapper go through the declaration lens, and a comment stops naming a deleted helper"
phase: SRC
lane: front
status: in-progress
owner: impl-T-SRC-05
claimed_at: 2026-10-07T17:38Z
size: M
priority: normal
depends_on: [T-SRC-02, T-SRC-03, T-SRC-04]
human_gate: null
touches:
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/specs.ts"
  - "packages/front/src/value-sources.ts"
  - "packages/front/test/alias-chains.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-09, D-10]
findings: [C11.5, C11.6, C11.7]
fulfils: []
relates: [T-SRC-02, T-SRC-03, T-SRC-EXIT]
---

# T-SRC-05 — Finish D-10's one alias resolver in the front: `declaredHolder` and `primitiveDeclaration` read the lens, `renderWrapperType` follows alias chains of any length, and a comment stops naming `valueFlow`

> **Filed 2026-10-07 under PROTOCOL §6.5 / §10** from the T-SRC-EXIT implementer's report (`.tasks/reports/SRC-exit.md` on branch `tsl/T-SRC-EXIT-src-exit` @ 230bd919, section 6, residuals R1, R2 and R4; `[claude-gapfiller]`). **Checked first (§6.5):** `rg -n "declaredHolder|primitiveDeclaration|renderWrapperType" .tasks .plan` finds no task that owns them. **V8 order:** `packages/front/src/lower/expr.ts` is also touched by the open T-BLT-24, T-CHK-13, T-CHK-25 and T-FLOW-17, and `packages/front/src/specs.ts` by the open T-BLT-23 and T-TRK-15. This task runs BEFORE T-FLOW-17 (whose `depends_on` gains `T-SRC-05`; T-BLT-24, T-CHK-13 and T-CHK-25 already depend on T-FLOW-17, so they come after it) and BEFORE T-BLT-23 (whose `depends_on` gains `T-SRC-05`; T-TRK-15 already depends on T-BLT-23). The reverse edges would put the SRC exit behind the whole CHK/OUT column and make a cycle through T-SRC-EXIT, so this task is placed first: it is small and its dependencies (`T-SRC-02..04`) are done. `packages/front/src/value-sources.ts` has no other open writer. **T-SRC-EXIT depends on this task** (§10: the epic's exit may not close with these gaps open; its `depends_on` gained `T-SRC-05` in the filing commit). `.plan` tasks: none claimed touches these files (V10 is clean at filing).

## Goal
D-10's Verification, "one alias resolver (`decls.ts`)", is literally true in `packages/front/src`: no function outside `@ts-lean/tsir`'s `decls.ts` walks alias declarations by hand, and no alias walk has a depth cut-off. The deletion `rg` of T-SRC-EXIT returns no match at all (no comment names a deleted helper). Behaviour is preserved for every input the repository contains: goldens, corpus, census and digest are byte-identical. The one intended change is that a `//@` spec wrapper over an alias chain longer than eight links renders the real type instead of `unknown`.

## Why
- **R1 (finding C11.5). Two hand-written alias lookups survive in `packages/front/src/lower/expr.ts`.** `declaredHolder` (~349-358) loops `while (current.k === "ref" && !seen.has(current.decl))` to the first non-alias declaration: `resolveDecl` of the lens in everything but name (it reports no cycle). `primitiveDeclaration` (~597-603) walks alias targets with its own `seen` set and recursion, for R-Identity (`checkIdentityEquality`, `isPrimitiveIdentityType`'s `isEnumDecl` callback). T-SRC-02 migrated only `effects.ts`, `ownership/*` and `lower/call-flows.ts`. The T-SRC-EXIT `rg` patterns name neither function, so its measurement passes while the claim "one alias resolver" is false in the front.
- **R2 (finding C11.6). An alias walk with a depth cut-off survives.** `renderWrapperType` (`packages/front/src/specs.ts`, ~405-436) returns `undefined` at `depth > 8`, and its `ref` case recurses with `depth + 1` over `module.types.find(...)`. So a chain of nine aliases (`type A1 = number; type A2 = A1; ... type A9 = A8`), or nine levels of nesting, renders the wrapper parameter or result type as `unknown` (`specs.ts` ~551-552). Effect: a looser type in a generated spec wrapper (an `//@ ensures result > 0` over an `A9` result is a type error in the wrapper where it should check); not an unsound translation. The T-SRC-EXIT pattern is `depth > 16`, so it did not see this `> 8`.
- **R4 (finding C11.7). A comment names a deleted helper.** `packages/front/src/value-sources.ts:118` (the doc of `sourceValues`) ends "as the old shared-contents predicate and `valueFlow` did"; the deletion `rg` of T-SRC-EXIT (`valueFlow|contentsOf|...`) over `packages/front/src` hits it, so the gate needs a comment edit to be literally clean.

## Findings addressed
- C11.5 (R1): closed in full. `declaredHolder` and `primitiveDeclaration` read the lens.
- C11.6 (R2): closed in full. `renderWrapperType` follows aliases through the lens, and only structural nesting is bounded.
- C11.7 (R4): closed in full. The comment is reworded and the deletion `rg` over `packages/front/src packages/front/test` returns no match.

## Decision
D-09 "SRC: Option X + Option T1" and D-10 §1–§2 stand: `decls.ts` is the one alias resolver for every package. Choices this filing makes so the implementer does not re-litigate them:
1. **`declaredHolder` becomes a lens call.** It returns the record, union or enum declaration a type names through any alias chain, `undefined` for anything else (structural type, unknown id, alias cycle): `typeTable(declarations(ctx.types)).resolve(type)` with `k: "decl"` giving `decl`, or `resolveDecl` of the lens narrowed (it is typed `TsirTypeDecl`; the narrowing to "not an alias" is a one-line guard or a cast-free predicate, never a second walker). Cycles stay `undefined`: same outcome as today.
2. **`primitiveDeclaration` becomes one lens resolution.** A declaration id is "primitive for R-Identity" when it resolves, through the lens, to an enum declaration, or to a structural type for which `isPrimitiveIdentityType` holds (with `isEnumDecl` answering through the same resolution, so `option` of an alias of an enum still passes). A record, a union, an unknown id and an alias cycle stay "not primitive". The recursive `new Set([...seen, id])` and the `seen` parameter disappear.
3. **`renderWrapperType` resolves aliases with the lens and bounds only structure.** A `ref` is resolved with `unaliased`/`typeTable` over `module.types` (built once per module, not once per type); the result is rendered if it is structural, and is `undefined` (the wrapper falls back to `unknown`, as today) if it is a non-alias declaration, an unknown id or an alias cycle. Alias follows cost no depth. The depth counter counts only structural descents (`array`, `tuple`, `option`) and its bound becomes a named constant, **64**, matching the structural bounds `packages/drt` already uses (a recursive alias such as `type L = L[]` still terminates: the structure never bottoms out, the bound is hit, and the whole wrapper type is `unknown` exactly as `undefined` propagates today). Nesting up to 64 now renders; today anything over 8 does not (the same class of defect as the alias cut-off, so it is fixed here too, never deferred).
4. **R4 is a comment edit** at `value-sources.ts:118`: drop the name `valueFlow` and keep the sentence true ("as the old shared-contents predicate did", or equivalent). No code change in `value-sources.ts`.
5. **Residual decisions that have no task and are acceptable** (recorded here so the SRC exit does not reopen them; both are recorded limits of D-09, `.tasks/reports/SRC-exit.md` section 6, R5 and R6):
   - **TSL-E300/E301 admissions have no Lean-vs-Node row.** Only the TSL-E313 shapes (and the `Map#set`/`Set#add` structure rows) have one, because production lowering refuses a mutation of a local or a parameter (TSL-E313/E314: the Lean value semantics has no in-place update, T-P0-47), so a TSL-E300 or TSL-E301 shape has no Lean to compare. The front fixture run in Node (the "Node claim" tests) and the DRT run stand as their evidence. Revisit only if a task lets a local or a parameter be mutated in the Lean semantics.
   - **`isUniquelyOwned` is conservative on primitive-element copies** (`touch(xs.slice())`, `touch(Object.keys(o))` stay refused: the copy holds its source's elements as `part`). This is the sound direction; a later widening needs one probe per shape (D-09 Open risks: "SRC-03 widening is unsound somewhere").
6. **Other alias folds are not this task** (the exit report's R3, a decision with no task, acceptable). `tsir/src/value.ts` `buildRef` (re-walks a chain that the lens already resolved, only to collect the chain ids for its alias-recursion refusal) and the `translate/{convert,shapes,expr,type-decls,oracle}.ts`, `drt/arbitrary.ts`, `front/types.ts` and `tsir/groups.ts` folds treat `alias` as one case of a structural fold with their own `seen` or `stack` sets and no depth cut-off: type folds, not lookups, examined by the T-SRC-EXIT implementer. The implementer of this task re-runs `rg -n '"alias"' packages/*/src` and lists each site not named here with a one-line verdict (lens, structural fold by design, or a genuine hand-written resolver); a genuine resolver is filed as a finding, not fixed here.

## Read first
- `packages/tsir/src/decls.ts`: `typeTable`, `TypeTable.resolve` / `.decl`, `resolveDecl`, `unaliased`, `Resolved` (the `unresolved` reasons `unknown-id` and `alias-cycle`), `PRIMITIVE_KINDS`.
- `packages/front/src/lower/expr.ts`: `declaredHolder` and its caller (~336, the element-access key check), `primitiveDeclaration` and its callers (`checkIdentityEquality` at ~678); the `decls.get(resolved.decl)` at ~381 (already after `unaliased`; confirm it needs no change).
- `packages/front/src/ownership/identity.ts`: `isPrimitiveIdentityType`, `checkIdentityEquality`, `IdentityOptions.isEnumDecl`.
- `packages/front/src/specs.ts`: `renderWrapperType` and its two call sites (~551-552); `packages/front/test/specs.test.ts` and `packages/front/test/specs-wiring.test.ts` for how a spec annotation is driven through `extractProgram`.
- `packages/front/src/value-sources.ts:112-122` (the comment).
- `.tasks/reports/SRC-exit.md` on `tsl/T-SRC-EXIT-src-exit` (sections 1.2, 3, 6: the measurements and R1 to R6), `.tasks/epics/SRC/tasks/T-SRC-02-front-reads-lens.md` (the behaviour-preserving procedure and its baseline commands).

## Deliverables
- **`packages/front/src/lower/expr.ts`:** `declaredHolder` and `primitiveDeclaration` read the lens (Decisions 1 and 2); no `seen` set and no `while (… .k === "ref" …)` loop remains in the file.
- **`packages/front/src/specs.ts`:** `renderWrapperType` per Decision 3; the structural bound is a named constant; the alias `depth > 8` is gone.
- **`packages/front/src/value-sources.ts`:** the comment of Decision 4 only.
- **`packages/front/test/alias-chains.test.ts`** (new; `renderWrapperType` may be exported from `specs.ts` for it, not re-exported from the package index), with these NAMED tests:
  - `spec wrapper: an alias chain of any length renders its target type`: chains of 1, 8, 9, 16 and 40 aliases ending at `number`, at `number[]` and at `string | undefined` render `number`, `(number)[]` and the option text, as a parameter and as a result; an `//@ ensures` over each (`result > 0`, `result.length > 0`) extracts with no diagnostic (on `main` the 9 and 40 chains yield the wrapper type error: record that output first).
  - `spec wrapper: only structural nesting is bounded`: 20 nested arrays render in full; nesting beyond the bound, `type L = L[]` and a two-alias cycle terminate and render `unknown` (no throw, no hang, under a second).
  - `spec wrapper: a chain ending at a record, union, enum or unknown id stays unknown`: the same fallback as today.
  - `front lowering: declaredHolder follows alias chains of any length`: a record behind a chain of 1, 9 and 40 aliases refuses an undeclared string key with the same TSL-E214 text as the record itself; a chain that ends at a non-record gives no holder.
  - `front lowering: primitiveDeclaration follows alias chains of any length`: `a === b` over a chain of 1, 9 and 40 aliases of `string`, of an enum, and of an `option` of an alias of an enum lowers; over a chain ending at a record it is refused TSL-E303; a chain of 40 aliases of `number[]` is refused.
  - `lens parity: the front's alias reads agree with the lens`: for every declaration of every fixture module under `packages/front/test/fixtures`, the holder and the primitive verdict equal `resolveDecl` / `isPrimitiveIdentityType` computed directly from `@ts-lean/tsir` (not through the code under test).
- **Evidence in the handoff** (not committed): a throwaway parity probe of the old `declaredHolder` and `primitiveDeclaration` (copied out of `main`) against the new ones over every type declaration of every golden, fixture and corpus module, plus synthetic chains of 1 to 40 links ending at each declaration kind and the alias cycles; 0 divergences. For R2, the Node/behaviour evidence: the same 9- and 40-chain fixtures run in Node (`node --experimental-strip-types`) return values for which the `//@ ensures` text evaluates true, and the generated wrapper source for the 9- and 40-chain functions type-checks (no diagnostic) after the change where it did not before.

## Interface
```ts
// packages/front/src/specs.ts
// renderWrapperType(type: TsirType, module: TsirModule): string | undefined   (may be exported for the test; the depth parameter becomes internal)
// packages/front/src/lower/expr.ts: declaredHolder and primitiveDeclaration keep their signatures (module-private).
// No change to any package export.
```

## Instructions
1. **Record the baseline** from the claim point, in a baseline worktree of `main` (the T-SRC-02 procedure): `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check`, `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check`, a census run saved to `$TMPDIR`, and the output of the three `rg` lines of the Acceptance section. Capture the pre-change wrapper diagnostic for the 9- and 40-chain fixtures.
2. Write the named tests first; confirm the R2 tests are red on `main` for the right reason (the `depth > 8` cut-off) and that the R1 and parity tests are green (they pin behaviour the migration must keep).
3. Migrate `declaredHolder` and `primitiveDeclaration` (Decisions 1, 2); delete the `seen` plumbing. Run the parity probe.
4. Rewrite `renderWrapperType` (Decision 3); build the type table once per module at the two call sites.
5. Reword the comment (Decision 4).
6. Re-run the generators with `--check`, the census `cmp` against the baseline (restore `.reports/tsl/census/qadi.json` with `git checkout --`), the digest check and the Acceptance `rg` lines. Any difference is a declaration with an alias chain the old code did not follow: find it, explain it in the handoff, and update only the backed goldens.
7. Mutation-test the final state (below), then one full `pnpm check`.

## Tests replaced (deleted / moved)
- **New:** the named tests above.
- **Kept unchanged:** `specs.test.ts`, `specs-wiring.test.ts`, `lower-expr.test.ts`, `ownership-identity.test.ts`, `identity-wiring.test.ts`, `record-identity.test.ts` (none weakened).
- **Deleted:** none.

## Acceptance criteria
- [ ] One primitive-kind set: `rg -lU 'new Set(<[^>]*>)?\(\[\s*"num",\s*"bigint",\s*"str",\s*"bool"' packages/*/src` lists exactly `packages/tsir/src/decls.ts`.
- [ ] One alias resolver, definitions: `rg -nE '^(export )?(function|const) (unaliased|recordOf|recordsOf|resolveDecl|resolveAlias|resolveType)\b' packages/*/src` hits only `packages/tsir/src/decls.ts`.
- [ ] No hand-written alias walk in the front: `rg -n -U 'while \([^)]*\.k === "ref"' packages/*/src` returns no match, and `rg -n 'seen' packages/front/src/lower/expr.ts` returns no alias-walk `seen`.
- [ ] No alias lookup with a depth cut-off: `rg -n 'depth\s*(>|>=)\s*[0-9]+' packages/*/src` is listed hit by hit in the handoff, each with its function and its kind. Every remaining hit is a type-relation, mapper or structural bound (on `main`: `exact.ts` `keysWithin`, `missingOnWidening`, `nonRecordFlow`; `types.ts` `mapSchemaTypeText` for TSL-E118; the `drt` 64 bounds; `local.ts`; and the new structural bound of `renderWrapperType`), never an alias lookup.
- [ ] Deletion check: `rg -n "\b(valueFlow|contentsOf|liveViewRoot|resultSharesReceiverSlots|isAllocation|isFreshTemporary|isFreshAllocation|holdsSharedValue|chainsFresh|PRIMITIVE_RESULT|PRIMITIVE_TYPES|PRIMITIVE_TYPE_KINDS)\b" packages/front/src packages/front/test` returns no match.
- [ ] Behaviour preserved: `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` pass (goldens and corpus byte-identical), the census `cmp` against the claim-point baseline exits 0, the corpus report digest check (`packages/cli/test/verify.test.ts`) is unchanged, and `git diff --stat` shows no file outside `touches`.
- [ ] `pnpm vitest run packages/front/test/alias-chains.test.ts packages/front/test/specs.test.ts packages/front/test/specs-wiring.test.ts packages/front/test/lower-expr.test.ts packages/front/test/ownership-identity.test.ts` exits 0, the six named tests among them.
- [ ] R2 evidence: the wrapper diagnostic of the 9- and 40-chain fixtures on `main` is recorded, and gone after the change; the Node run of the same fixtures satisfies the `//@ ensures`.
- [ ] Mutation of the final state, at least 10 probes, each KILLED by a named test or justified as equivalent. Cover at least: the alias `depth > 8` restored; alias follows counted against the structural bound; the structural bound removed (`type L = L[]` must not hang); the bound set to 8; the cycle result of `declaredHolder` returning the alias declaration; `declaredHolder` returning a holder for a structural target; `primitiveDeclaration` treating a record as primitive, an enum as not primitive, or an alias cycle as primitive; the `option` case of the `isEnumDecl` resolution dropped; the type table rebuilt per type (equivalent in output, justify) ; a chain-end non-alias declaration rendered instead of `unknown`.
- [ ] `node scripts/check-plan.mjs` exits 0; `node scripts/check-plan.mjs --check-trackers` exits 0 on `main` after the merge.
- [ ] `pnpm check` exits 0 (one full run at implementation).

## Pitfalls
- `unaliased` returns an unresolved ref unchanged (unknown id, cycle). In `renderWrapperType` that must still end as `unknown`, not as a thrown error or an empty string; branch on the resolved kind, not on "is it a ref".
- `type L = L[]` is legal TypeScript and has a structural recursion that goes through a ref: once alias follows are free, only the structural bound stops it. Keep a test for it.
- The type table is cheap to build once and wasteful per type; `renderWrapperType` is called per parameter, so build it per module.
- `primitiveDeclaration` is the `isEnumDecl` callback of `isPrimitiveIdentityType`, which calls it with a declaration id, not a type; keep that contract and resolve `{ k: "ref", decl: id }`.
- Do not change a golden to make the check pass. A difference means an alias chain the old code handled differently; explain it.

## Out of scope
- Alias folds in `translate`, `drt` and `tsir` (Decision 6): listed, not changed.
- Any change to `decls.ts` or to a `@ts-lean/tsir` export.
- The TSL-E300/E301 Lean-vs-Node rows and the primitive-element copy widening (Decision 5): recorded limits, no task.
- The T-SRC-EXIT report and glossary rows: T-SRC-EXIT.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
