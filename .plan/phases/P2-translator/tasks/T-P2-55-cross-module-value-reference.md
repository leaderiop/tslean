---
id: T-P2-55
title: "A reference to another module's constant is emitted unqualified (and its module not imported): `Unknown identifier`, or silently the wrong constant"
phase: P2
lane: translate
status: in-progress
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

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** critical-path (raised by the T-P2-12 reviewer: SILENT wrong meaning, see below)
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

- [ ] the reproduction above: `ts-lean verify --project` exits 0, every step `pass`
- [ ] the silent case above: `OTHER`'s Lean definition is `<Root>.A.LIMIT` (a test fails if it elaborates to `<Root>.B.LIMIT`), and so is `useA`'s operand
- [ ] `node scripts/tsl-census.mjs --translate` (qadi present): `v:src/Evaluate.ts#MAX_RELATIONSHIP_DEPTH` and `#clampRelationshipDepth` are `lean-checked`; the census regenerated by its generator
- [ ] corpus unchanged (`scripts/gen-corpus-lean.mjs --check`), `pnpm check` exits 0

## Out of scope

- Constant initializers the translator refuses today (TSL-E502, e.g. `DEFAULT_MAX_DEPTH * 4`).

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
