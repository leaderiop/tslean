---
id: T-P6-394
title: "`JSON.parse` in a `try` that carries a local is emitted, and Lean rejects the project"
phase: P6
lane: translate
status: todo
owner: null
claimed_at: null
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr/arguments.ts"
  - "packages/translate/test/json-parse-in-a-carrying-try.test.ts"
  - "packages/translate/test/fixtures/json-parse-in-a-carrying-try/**"
  - "fixtures/README.md"
  - "vitest.config.ts"
kpis: [TSL-C3]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-394 — `JSON.parse` in a `try` that carries a local

> **Filed 2026-12-26 under PROTOCOL §6 step 5** by wf191-rev-T-P6-296, from a probe of its review. Loud: Lean rejects the module. It has nothing to do with a field write: a plain `let` shows it.

## Goal
`JSON.parse` in a `try` block builds in Lean, whatever the block assigns.

## Why
```ts
export function a(): number { let n = 0; try { n = JSON.parse("{") as number } catch { n += 7 } return n }           // extracted, Lean rejects
export function ok(b: boolean): number { try { return JSON.parse(b ? "{" : "4") as number } catch { return 7 } }     // builds
```
Measured on 2a1143335: `Application type mismatch: Json.syntaxError has type TslValue but is expected to have type TslValue × JsNum`. A `try` whose handler reads a local the block assigns runs its steps at the error type `ε × σ`. `JSON_PARSE_ROW` passes the thrown value at `ε`, so the call must run at `ε` and be lifted, as `atDeclaredError` (`expr.ts`) already does for a call that hands a function on. One such function fails the `verify` of the whole project.

## Read first
- `packages/translate/src/expr.ts#atDeclaredError` and its three callers (T-P6-190)
- `packages/translate/src/adapters/json.ts#JSON_PARSE_ROW`

## Instructions
1. Red first, against Node: the program above, `as unknown`, a cast to a record, two locals carried, a field write in the block, a loop in the block, a nested `try`.
2. One rule: a call whose emission takes a value of the error type runs at the declared error type. Find every row that passes one, not `JSON.parse` by its name.

## Acceptance criteria
- [ ] `npx vitest run packages/translate/test/json-parse-in-a-carrying-try.test.ts` → exit 0, red before the fix, each function compared with Node in real Lean
- [ ] `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0, or each changed file is explained
- [ ] Hand-applied mutants of the changed rule are killed
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Out of scope
- An external call in a `try` (`TSL-E239`).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-27T01:31Z · orchestrator · plan amendment (PROTOCOL §6.3, D-33)
- `touches`: `translate/src/expr.ts` was split by T-P6-360. The task now names `expr/arguments.ts`, chosen from its title and the functions it names; the table old name → new module is in the handoff of T-P6-360. The claim narrows or adds as the code asks.
