---
id: T-P0-26
title: "Front-end: resolve imported callees and identifiers by symbol, not by name"
phase: P0
lane: front
status: done
owner: omp-front-p0-25
claimed_at: 2026-09-29T10:00:00Z
size: S
priority: normal
depends_on: [T-P0-24]
human_gate: null
touches:
  - "packages/front/src/lower/module.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/front/src/lower/context.ts"
  - "packages/front/test/**"
  - "packages/front/src/origin.ts"
  - "packages/front/src/mono.ts"
  - ".plan/reports/P2-corpus-frontier.md"
  - "fixtures/golden/tsir/**"
  - "lean/TsLeanCorpus/**"
kpis: [TSL-S1]
adrs: [ADR-EL-005]
evidence: []
---

# T-P0-26 — Resolve imported callees and identifiers by symbol, not by name

> **Status:** `done` · **Size:** S · **Lane:** front · **Priority:** normal
> **Depends on:** [T-P0-24](T-P0-24-object-shorthand-dropped.md) (its per-module shadowing is the interim mitigation)

## Goal

A call or reference to a declaration of another module resolves to THAT declaration through the checker's symbol, never through the identifier text. A module that imports `f` from module B must lower to `v:B#f` even when another module also exports `f`, and `import { f as g }` must resolve `g`.

## Why

Found in the T-P0-24 review by reading `buildProgram`/`lowerIdentifier`/`lowerCall`: `declNames` is a program-wide map filled per module in sorted order, so for two modules exporting the same name the LAST one wins (`declNames.set(name, …)`), and lookups use `ctx.declNames.get(text)`. T-P0-24 made each module's OWN top-level names shadow the map (this fixed the corpus: the local `fieldsKey` had resolved to `void-and-return-record.ts#fieldsKey`), but an IMPORTED name still resolves by text: with two exporters the importing module can bind to the wrong module's function (a wrong program that may still type-check in Lean), and an aliased import (`as g`) does not resolve at all (TSL-E213). Not measurable on the current corpus, so this is a latent front-end soundness gap, not a corpus failure.

## Read first

- `packages/front/src/lower/module.ts` (`buildProgram`, `moduleLevelNames`, `moduleDeclNames`), `expr.ts` `lowerIdentifier` (~l.204) and `lowerCall` (~l.372), `context.ts`
- `packages/front/src/origin.ts` (`resolveOrigin`: how the declaration of a symbol is found)

## Deliverables

- resolution of a non-local identifier through `checker.getSymbolAtLocation` (following aliases to the declaration) mapped to the declaration's `v:<file>#<name>` id; the text-keyed map is dropped or reduced to a name-collision check;
- a test with two modules exporting the same name and a third importing one of them (plus an aliased import); a refusal (registered code) when the symbol cannot be mapped to a collected declaration.

## Acceptance criteria

- [x] a failing-first test (two exporters of `f`, importer of the FIRST in sort order) that fails on the base commit and passes after
- [x] `node scripts/gen-tsir-goldens.mjs --check`, `node scripts/gen-corpus-lean.mjs --check` exit 0 (goldens change only if the corpus was affected; if any changes, say which callee moved and why)
- [x] `pnpm check` exits 0

## Out of scope

- Cross-module structural record identity (T-P2-09-F4).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-28T23:55Z · omp-reviewer · created (todo)
- Did: created from a finding of the T-P0-24 review (read from code, not yet reproduced: the reproduction is the first acceptance item).

### 2026-09-29T11:30Z · omp-front-p0-25 · claimed → review
- Did: references resolve by symbol identity (`resolveModuleDecl`/`moduleDeclId` in lower/context.ts: symbol at the node, unaliased through imports/re-exports, must be a top-level declaration, mapped to `v:<file>#<name>` and checked against `ctx.declIds`); `declNames` (text map) removed; `lowerIdentifier`/`lowerCall`/shorthand properties use it; mono tracks generics by id (`genericDeclIds`). Based on main f75dc0a, NOT on the T-P0-25 branch.
- Acceptance: `packages/front/test/callee-identity.test.ts` 7 tests (failing-first: 6/6 failed on base, all pass); `pnpm vitest run packages/front` 216 passed; goldens/corpus `--check` exit 0 twice; per-module builds 47/47 before and after, root `lake build TsLeanCorpus` ok, axioms clean (49 files, 1647 decls); `pnpm check` exit 0.
- Corpus effect: one function moved: `grantOf` (permission-key.ts) was refused with a wrong TSL-E122 because `permissionKey` is generic in permission-support.ts and the generic's name hid the plain one; now translated and builds.
- Open: namespace member calls (`NsA.f(x)`) remain refused (TSL-E213), pinned by a test. touches added: origin.ts (export `unalias`), mono.ts, frontier report.

### 2026-09-29T02:00Z · omp-reviewer · review → done
- Verdict: APPROVED, merged ff-only (based on main f75dc0a, no rebase needed; goldens/corpus not hand-merged).
- Failing-first re-verified: `git checkout main -- packages/front/src` -> `callee-identity.test.ts` 6 failed / 1 passed; restored -> 7 passed.
- Edge-case probe (temporary fixture, removed): nested-block and lambda shadowing of an imported name, `export *`, type-only import, an import cycle (`cyc1`/`cyc2`), overloaded declaration, class method with the same name as a module function. Findings: (1) the change also FIXES a base bug the tests did not pin: on `main` a local `const f` declared in a nested block or a lambda parameter `f` still bound calls to the imported `b.ts#f` (text lookup); by symbol they bind `l:f`. (2) REGRESSION found and fixed by the reviewer: `import dflt from` a `export default function dflt` was refused (TSL-E213) because a default export's symbol is named `default`, not `dflt`; `moduleDeclId` now uses the declaration's own name. Not visible in the corpus (no default exports). Tests added: default import, `export *`, block and lambda shadowing (10 tests total). (3) Not a regression, pre-existing: a call to an overloaded declaration that is itself refused (TSL-E230) still lowers to a `call` of its id, so a caller of a refused callee is extracted with a dangling `v:` reference (`viaOv` in the probe); the same on `main`. Open for T-P0-XX: a call to a declaration that was not extracted should refuse the caller.
- Corpus change checked: `apps/permission-key.ts#grantOf` was refused with a bogus TSL-E122 because `permissionKey` is generic in `permission-support.ts` and the generic's NAME hid the plain `permissionKey` of `permission-key.ts`; it now calls `permissionKey` of its own module (`let permissionKey_1 ← permissionKey p`) and builds. Correct.
- Acceptance re-run on the branch (worktree ../tsl-T-P0-26, HEAD after the reviewer commit): `gen-tsir-goldens --check` and `gen-corpus-lean --check` twice -> 48 / 49 byte-identical; `pnpm check` -> exit 0 (7.5 min); `lake build TsLeanCorpus` -> Build completed (65 jobs); `check-lean-axioms TsLeanCorpus` -> 49 files, 1647 declarations, clean; per-module builds over the 47 app modules -> 47 / 47; `check-registries` 5 OK, `check-links` 176 OK, `check-ccr` 139 / 139 OK; `check-plan` valid.
- Open: namespace member calls (`NsA.f(x)`) stay refused (TSL-E213, pinned). The dangling-callee point (3).
