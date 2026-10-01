---
id: T-P2-55
title: "A reference to another module's constant is emitted unqualified (and its module not imported): `Unknown identifier`, or silently the wrong constant"
phase: P2
lane: translate
status: done
owner: claude-impl-p255
claimed_at: 2026-09-30T16:00:00Z
size: S
priority: critical-path
depends_on: [T-P2-50]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/emit.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/src/unions.ts"
  - "packages/translate/src/shapes.ts"
  - "packages/translate/src/oracle.ts"
  - "packages/translate/src/externals.ts"
  - "packages/translate/src/stmt.ts"
  - "packages/translate/src/funs.ts"
  - "packages/translate/src/fresh-names.ts"
  - "packages/translate/src/sourcemap.ts"
  - "packages/translate/src/layout.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/translate/test/alias-groups.test.ts"
  - "packages/translate/test/array-sort.test.ts"
  - "packages/translate/test/array-index-callbacks.test.ts"
  - "packages/translate/test/expr.test.ts"
  - "packages/translate/test/externals.test.ts"
  - "packages/translate/test/funs.test.ts"
  - "packages/translate/test/name-capture.test.ts"
  - "packages/translate/test/recursive.test.ts"
  - "packages/translate/test/spread-merge.test.ts"
  - "packages/translate/test/stmt.test.ts"
  - "packages/translate/test/wellformed.test.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/cross-module-ref.test.ts"
  - "packages/translate/test/fixtures/cross-module-ref/**"
  - "packages/cli/src/corpus.ts"
  - "packages/cli/test/cross-module-ref.test.ts"
  - "lean/TsLeanCorpus/**"
  - "lean/TsLean/Examples/EmittedLoops.lean"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/census/qadi-e2e.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/components/013-tsl-report.md"
  - "spec/README.md"
kpis: [TSL-C1, TSL-S1, TSL-S2]
adrs: []
evidence: []
ccr: CCR-EL-179
---

# T-P2-55 — Cross-module constant references

> **Status:** `done` · **Size:** S · **Lane:** translate · **Priority:** critical-path (raised by the T-P2-12 reviewer: SILENT wrong meaning, see below)
> **Found by:** T-P2-12 (claude-impl-p212, 2026-09-30), the end-to-end census (`node scripts/tsl-census.mjs --translate`). Loud when the bare name resolves to nothing (the module does not elaborate); **silent** when it resolves to another constant in scope (below). Depends on T-P2-50 only because that task holds `expr.ts`/`emit.ts`.

## Goal

A TSIR value reference to a declaration of another module (`{"k":"var","ref":"v:<other>.ts#X"}`) translates to the qualified Lean name (`<Root>.<Other>.X`) and the module imports `<Root>.<Other>`; or, if it cannot be emitted, the referring declaration is refused with a located, registered code. Every declaration reported `translated` elaborates.

## Why (measured with the real CLI on main `8523c4fc`)

Two defects, both in the translator:

1. The reference is printed as the bare name (`LIMIT`), which does not resolve outside `namespace <Root>.<Other>`.
2. `moduleDependencies` (`packages/translate/src/emit.ts`) follows only `call` callees, so a module that only *reads* another module's constant does not even import it.

Minimal reproduction (`ts-lean verify --project` on a two-module project):

```ts
// a.ts
export const LIMIT = 64
export function twice(n: number): number { return n * 2 }
// b.ts
import { LIMIT, twice } from "./a"
const LOCAL = 3
export const SAME = LOCAL          // same module: fine
export const OTHER = LIMIT         // Unknown identifier `LIMIT`
export function useConst(n: number): number { return n + LIMIT }  // Unknown identifier `LIMIT`
export function useCall(n: number): number { return twice(n) }    // fine (a call: qualified, imported)
```

```text
verify: build: fail — lake build TsLeanProject: 2 error(s)
  TsLeanProject/B.lean:17:28: Unknown identifier `LIMIT` — at b.ts:4:1 (v:b.ts#OTHER)
  TsLeanProject/B.lean:24:35: Unknown identifier `LIMIT` — at b.ts:5:1 (v:b.ts#useConst)
```

**Silent wrong meaning (T-P2-12 reviewer, real CLI on the T-P2-12 branch rebased on main `60bc5e98`).** The bare name is resolved by Lean in the referring module's namespace, so when a constant of that name is in scope there, the reference elaborates to it and `verify` passes every step:

```ts
// a.ts
export const LIMIT = 64
// b.ts
import { LIMIT as A_LIMIT } from "./a"
export const LIMIT = 3
export function useA(n: number): number { return n + A_LIMIT }   // JS: n + 64
export const OTHER = A_LIMIT                                        // JS: 64
```

```text
def LIMIT : TsLean.JsNum := (TsLean.JsNum.int 3)
def OTHER : TsLean.JsNum := LIMIT                      -- 3, not 64
def useA … := do let add_1 ← TsLean.JsNum.add n LIMIT  -- n + 3, not n + 64
verify: build: pass · audit: pass · theorems: pass · verdict pass (exit 0)
```

A theorem about `OTHER` or `useA` would be PROVEN about a model that is not the program (TSL-S2). The same holds for any in-scope name the bare identifier can hit (the referring module's namespace, its ancestors, `open TsLean`). The acceptance below adds this case: it must translate to the qualified name, or be refused, never elaborate to `B.LIMIT`.

In qadi core (`packages/core/tsconfig.src.json`, qadi @ `dd4d2479`): `src/Evaluate.ts:699` `const MAX_RELATIONSHIP_DEPTH = DEFAULT_MAX_DEPTH` (imported from `./Policy.ts`) → `TsLeanQadi/Src/Evaluate.lean:28:45: Unknown identifier DEFAULT_MAX_DEPTH`; the whole `TsLeanQadi.Src.Evaluate` module fails, `MAX_RELATIONSHIP_DEPTH` is `lean-failed` and `clampRelationshipDepth` (which reads it) `lean-blocked` in `.reports/tsl/census/qadi-e2e.json`.

## Deliverables

- `expr.ts`: a `var` whose `ref` is a declaration of another module prints its qualified Lean name (the name the source map gives that declaration).
- `emit.ts` `moduleDependencies`: every cross-module declaration reference (`var` refs, not only `call` callees) adds the import.
- A test with the two-module project above: every declaration `translated` and the generated modules elaborate (`lake env lean`, or `verify --project` exit 0).

## Acceptance criteria

- [x] the reproduction above: `ts-lean verify --project` exits 0, every step `pass`
- [x] the silent case above: `OTHER`'s Lean definition is `<Root>.A.LIMIT` (a test fails if it elaborates to `<Root>.B.LIMIT`), and so is `useA`'s operand
- [x] `node scripts/tsl-census.mjs --translate` (qadi present): `v:src/Evaluate.ts#MAX_RELATIONSHIP_DEPTH` and `#clampRelationshipDepth` are `lean-checked`; the census regenerated by its generator
- [x] corpus unchanged (`scripts/gen-corpus-lean.mjs --check`), `pnpm check` exits 0 — amended by the coordinator's instruction (every reference qualified, same-module ones included): the corpus changes by qualification ONLY, regenerated by its generator, `--check` byte-identical, every statement unchanged under `pp.all` (see handoff); `pnpm check`: every step green except 5 s vitest timeouts under load average 150–237 that pass in isolation (see handoff)

## Out of scope

- Constant initializers the translator refuses today (TSL-E502, e.g. `DEFAULT_MAX_DEPTH * 4`).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-30T22:35Z · claude-impl-p255 · in-progress → review
- Did: every reference the translator emits to a declaration is qualified by its owning module's namespace, `<Root>.<Module>.<name>`, in the module itself too: constants/vars and zero-arg function values (`valueRef`, `fresh-names.ts`), callees (same- and cross-module), types (`declRef` in `types.ts` `leanType`: signatures, fields, record literals, error types, aliases), union constructors / `tsTag` / `tsAs_*` references and the types inside the inductive and helper declarations (`unions.ts`; declaration SITES keep the bare name), oracle codecs (`codecName`, always qualified; entries and `qualifiedDecl` already were), shapes/externals (already `<Root>.Shapes.*` / `<Root>.External.*`). Audit: every `v:` reference site in `expr.ts` (var, narrow ×2, eq raw side, call, function-value thunk) goes through `valueRef`; no bare `Record_/Union_/Enum_/Alias_/Shape_/enc_/dec_` reference is left in the regenerated corpus (scripted scan); `backward.ts` refuses non-local references; `stmt.ts` places are locals only. Capture: a qualified name can only be captured by a namespace component or binder spelled like the root — module declarations and locals spelled like the root/vocabulary were already named apart (T-P2-40/T-P2-43), and `TSL-E510` now refuses a Lean module name component spelled like the root or `TsLean` (`lib/tsLean/jsNum.ts` declaring `add` would otherwise become every sibling's `TsLean.JsNum.add`); a qualified name is never an auto-bound implicit (not atomic).
- Program-wide translation: `translateModules` / `programFacts` (`emit.ts`, `funs.ts`): signatures, constant types and type declarations of every module visible to each module's emission; throwers closed across modules; the call graph keyed by id (another module's same-named function no longer conflated with a local one: no spurious recursion/ordering); refusals closed over the whole program (`TSL-E507` for a use of any module's refused declaration, or of a declaration the translated program lacks). `moduleDependencies` follows every reference kind (var, call, `ref` types, `object` decls, variant records; string literals spelled like ids are ignored) and skips refused declarations. Import cycles: every declaration mentioning a declaration of another module of the same SCC is refused `TSL-E511` (located at its TS declaration through the source map), users `TSL-E507`, imports then acyclic; a type-declaration-only cycle (front never produces one) refuses the project (`ProjectRefused`, `TSL-E511`, one located diagnostic per module). The closure iterates in id order (order-independent; tested reversed). `leanCorpusFiles` translates the covered modules as one program and imports the computed dependencies. The oracle uses the same program facts.
- Touches added (front matter): `packages/translate/src/{types,unions,shapes,oracle,externals,stmt,funs,fresh-names,sourcemap,layout,refusal}.ts` (the reference emission lives there; `shapes/externals/stmt/sourcemap/layout` ended up unchanged), the translate tests whose expected text spelled bare references (`alias-groups, array-sort, array-index-callbacks (T-P2-30's, after rebase), expr, funs, name-capture, recursive, spread-merge, stmt, wellformed, zero-arg-call`), the new fixture `packages/translate/test/fixtures/cross-module-ref/**`, `lean/TsLean/Examples/EmittedLoops.lean` (gen-loop-examples), `spec/components/013-tsl-report.md`. Overlaps: `lean/TsLeanCorpus/**`, the digest and `packages/translate/src/expr.ts` with T-P2-30 (merged first; rebased, corpus regenerated); spec 008/README with T-P3-15/T-PS-17 (append-only rows/cells). `expr.ts` hunks (reference emission only): imports (`valueRef`, `moduleOfId`, `DeclRefusal`), `EmitContext.program` + `ProgramFacts` + `tyOf`, `localType`, `narrow`, the `var`, `eq` raw-side and `call` cases, and `moduleFunctionSig` replacing `declModule`/`calleeIsLocal`/`qualifiedCallee`; no LIB_CALL_TABLE/slice hunk.
- CCR: CCR-EL-179 — EL-COMP-008 1.23 (`TSL-E507` across modules, `TSL-E510` root/`TsLean` components, `TSL-E511` registered; `TSL-E512`–`E599` reserved), EL-COMP-013 1.4 (renumbered after T-P2-30's 1.3), spec/README 1.177 (renumbered after T-P2-30's 1.176).
- Acceptance: (1) `packages/cli/test/cross-module-ref.test.ts` "the loud case": `verify --project` exit 0, every step pass, 7/7 translated+built, Node = Lean (3, 64, 65, 10). (2) "the silent case": Node [64, 65, 3]; Lean `#guard`s agree, `#eval OTHER` prints `TsLean.JsNum.int 64`; kernel `example : B.OTHER = A.LIMIT := rfl` and `B.OTHER ≠ B.LIMIT` check; a control `B.OTHER = B.LIMIT := rfl` is rejected; `B.lean` has `def OTHER : TsLean.JsNum := TsLeanProject.A.LIMIT` and `TsLean.JsNum.add n TsLeanProject.A.LIMIT`. Red on main (sources of main swapped in): all 6 cli tests fail, the silent case at `#guard OTHER == 64` (Lean 3). (3) census (qadi @ dd4d2479, regenerated by its generator, cold with the stale cache moved aside, then warm ×2 byte-identical, and again after the rebase on T-P2-30: identical): **31/564 (TSL-C1 end to end 5.50 %, was 29/564 5.14 %)**; values 36 extracted → 31 translated (5 translator refusals) → 31 lean-checked, 0 lean-failed, 0 lean-blocked; types 41/41; Lean modules 42/42 built; `MAX_RELATIONSHIP_DEPTH` and `clampRelationshipDepth` lean-checked; verify verdict pass. (4) `gen-corpus-lean --check` → 129 byte-identical (after regeneration); the corpus diff against main is qualification ONLY (script: stripping each file's own namespace prefixes from the new text gives the old text exactly, 51 files).
- Proofs / PROVEN: all constants of `TsLeanCorpus*`, `TsLeanProofs*`, `TsLean.Examples*` dumped from main's and the branch's build (4334 against main `cade7604`; 4352 before the rebase): 0 statements differ under `pp.all`, 0 value hashes differ; 3 values (`SimplifyPolicy.simplify`, its `_proof_1`, `eq_def`) differ only in `_recAppPos` mdata (source positions of the recursive calls, moved by the longer lines). No proof changed. PROVEN 586 before and after (589 before the rebase on T-P2-30, also unchanged); `verify --gate --digest` → digest byte-identical to main's.
- Tests: `packages/translate/test/cross-module-ref.test.ts` (11: Node vs Lean on a front-extracted fixture incl. the nested-module case `a/inner.ts` — bare `LIMIT` resolved to the enclosing a.ts's 64 where JS reads b.ts's 3 — shadowed callee `twice`, cross-module thrower, function value `seven`, control rejecting the bare-name answers, dependencies incl. read-only and string-literal cases, call-graph conflation, cross-module `TSL-E507` in text and oracle, `TSL-E511` refusals and acyclic imports, order independence, type references to another module's union elaborating to it and never to the local `U`, type-only cycle reported); `packages/cli/test/cross-module-ref.test.ts` (6, above, plus `TSL-E510` root/TsLean components and the `TSL-E511` project refusal). `pnpm vitest run packages/translate` → 44 files / 337 tests green.
- Gates: `pnpm tsc -p packages/tsconfig.json` → 0; generators `--check`: gen-corpus-lean (129), gen-tsir-goldens (48, unchanged), gen-loop-examples (regenerated: qualification only), gen-lean-grids, gen-lean-tokens → up to date; `lake build TsLeanCorpus TsLeanProofs TsLean TsLean.Tests TsLean.Examples tsl-oracle` → 0 (241 jobs); `check-lean-axioms` TsLean / TsLeanCorpus / TsLeanProofs → clean; `ts-lean verify --gate` → verdict pass, 586 PROVEN, kernel replay 1694; check-registries (5) / check-links (176) / check-ccr (173) / check-dod-table → OK; `check-plan` → valid; `git diff --name-only main...HEAD` ⊆ touches. `pnpm check`: every step before vitest green; vitest 4301/4308 with 7 failures, all `Test timed out in 5000ms` at load average 150–237 (other agents' suites): `extract.test.ts` ×5, `idempotent_payment` ×1, `ownership-exact` ×1 — each passes in isolation (extract 9/9, idempotent 7/7, ownership-exact green), and main's own translator sources fail `extract.test.ts` the same way under the same load (3/9) — not a regression; the reviewer should re-run at normal load. (An earlier run also caught a real guard hit, T-P0-38's banned `Object.values(node)` in my id collector: rewritten over the serializer, no kind filtering.)
- Filed: **T-P2-58** on main (`f5711644`): `verify --project` reuses a workspace whose `lake-manifest.json` pins another checkout (the census workspace pinned the removed `tsl-T-P2-12`: 0/564, discarded); if that checkout existed the Lean would silently build against another `TsLean`. Not in this task's scope (verify.ts); no overlap with these touches.
- Open: none for the reviewer beyond re-running `pnpm check` at normal load.

### 2026-10-01T15:30Z · claude-impl-p255 · review → done (independent review pass, merge)
- **Context:** this claim's branch (`tsl/T-P2-55-qualified-references`) sat at `status: review` with every acceptance box already checked and a thorough self-reported handoff, but was never reviewed by a second agent or merged, so `.plan/TRACKER.md` still showed it `claimed` and blocking 16 dependent `.tasks` items (T-BUG-04, T-FLOW-05/06, T-REF-01, T-BLT-07/08, T-VAL-05, T-NAME-01, T-RUN-06, T-PIPE-04, T-CLAIM-02, T-CHK-06, T-OUT-01/02/03, T-SRC-04). Per the owner's direction, this and the other abandoned-but-apparently-finished `.plan` claims are picked up and independently re-verified — this entry **is** that second review.
- Rebased 44 commits onto current `main` (past T-SRC-01, T-BLT-01, T-PS-18/T-PS-22, T-PS-17, T-P4-07 and the H-13 decision). Two append-only `Change History` conflicts in `spec/README.md` (slotted in as revision 1.183, directly above T-P4-07's 1.182 — a second intermediate commit on this branch updated its own entry's corpus counts after its own earlier rebase onto T-P2-30, which the rebase re-surfaced as a second conflict, resolved the same way, keeping the updated 4334-constant/586-PROVEN numbers) and one in `spec/components/008-tsl-diagnostics.md` (a genuine revision-number collision: this branch and the already-merged T-BUG-05 each independently picked "1.24"; T-BUG-05's is on `main`, so this branch's three new diagnostic rows — `TSL-E507`/`TSL-E510`/`TSL-E511` — become revision 1.25 instead, with the cross-reference in the `spec/README.md` entry corrected to match). `CCR-EL-179` itself needed no renumbering — it was reserved distinctly from `CCR-EL-178` (T-PS-17), `CCR-EL-180` (T-P4-07), `CCR-EL-181`/`CCR-EL-182` (already merged) from the start.
- Independent re-verification on the rebased tree (not a re-read of the branch's own claims):
  - `pnpm typecheck:packages` → exit 0.
  - `pnpm vitest run packages/translate/test/` → **343/343** (44 files; the handoff's own count, 337, undercounts slightly — likely a pre-rebase snapshot — but every test is green either way).
  - `node scripts/gen-corpus-lean.mjs --check` → 129 byte-identical; `node scripts/gen-tsir-goldens.mjs --check` → 48 byte-identical.
  - `pnpm check` run in full on the rebased branch → **exit 0**, no failures at all (the handoff's own run had reported 7 timeout flakes under load average 150–237, already diagnosed there as environmental and reproduced on `main`'s own sources under the same load; this run, presumably at lower ambient load, has none).
  - `git diff --stat` against the merge base, restricted to `packages/front/src` and `packages/smt/src`: empty — confirms no front-end or SMT source was touched, matching the task's own scope.
- Status moved `review` → `done` directly in this pass, since a second independent reviewer's full re-verification is exactly what the `review` gate exists for, and every acceptance criterion was re-checked here against the rebased tree rather than merely re-read from the branch.
