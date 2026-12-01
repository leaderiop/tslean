---
id: T-P0-72
title: "`ts-lean extract` crashes (uncaught SchemaError on `lib:__type`) when an admitted `Object.keys` takes a declared record: the `{}` parameter of the lib signature maps to an invalid library model id"
phase: P0
lane: front
status: in-progress
owner: wf30-impl-T-P0-72
claimed_at: 2026-12-01T15:10:23Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/test/lib-anonymous-param.test.ts"
kpis: [TSL-M2]
adrs: [ADR-EL-004]
evidence: []
ccr: null
---

# T-P0-72 — `Object.keys` over a declared record crashes `ts-lean extract`

> **Status:** `todo` · **Size:** S · **Lane:** front · **Priority:** normal
> **Found by:** wf19-impl-T-P3-09 (2026-12-01), probing the ADR-EL-012 acceptance scenarios through the real CLI.

## Goal

`ts-lean extract` never ends in an uncaught exception when a reflective operation R-Exact admits (spec 007 §6) takes a declared record. Today the committed positive fixture `fixtures/ownership/positive/r-exact-literal.ts` crashes the CLI:

```ts
export interface Config { readonly timeout: number }
export function keyCount(): number {
  const c: Config = { timeout: 1 }
  return Object.keys(c).length
}
```

`node --experimental-strip-types packages/cli/src/main.ts extract --project <tsconfig>` (strict, `target: esnext`, with or without `--out`) → exit 1, `SchemaError: Expected <Declaration> at ["modules"][0]["externals"][0]["params"][0]["model"]`; nothing is written. `ts-lean extract --project fixtures/ownership/tsconfig.json` crashes the same way. `Object.keys({ a: 1 })` (no declared record) extracts.

**Diagnosis (main `391da024`).** The external `x:es/ObjectConstructor#keys` gets the parameter `{ k: "lib", model: "lib:__type", args: [] }`: `libTypeFor` (`packages/front/src/types.ts`, the `return { k: "lib", model: \`lib:${targetName}\` … }` line) maps the anonymous `{}` parameter type of `keys(o: {})` to `lib:<referenceName>`, and the checker's reference name of an anonymous type literal is `__type`. `LibModelId` (`packages/tsir/src/schema.ts`) requires `^(?:lib|pkg):[^/]+\/.+#[^#]+$`, so `decodeTsirProgram` throws. The front unit tests (`ownership-corpus.test.ts` included) never decode, so they pass. Related but distinct: T-P0-65 / T-P6-28 (monomorphic instance ids with two `#`).

## Read first
- `packages/front/src/types.ts` (`libTypeFor`, `mapObject`), `packages/tsir/src/schema.ts` (`LibModelId`)
- spec 007 §6 (R-Exact admits reflection over an exact value)

## Instructions
1. A test first that decodes (`decodeTsirProgram`, or the CLI) the extraction of the program above and fails today.
2. Map an anonymous, property-less library parameter type to a TSIR type the schema accepts (or refuse it with a located code); never emit an id the schema rejects.
3. Check the other reflective built-ins R-Exact admits (`Object.entries`, `Object.values`, `JSON.stringify`) over a declared record the same way.

## Acceptance criteria
- [ ] `ts-lean extract --project fixtures/ownership/tsconfig.json` exits normally (refusals allowed), and the program above extracts `keyCount`
- [ ] a test that decodes the extraction and fails before the change
- [ ] `pnpm check` exits 0 (reviewer, §9 step 5)

## Out of scope
- monomorphic instance ids (T-P0-65, T-P6-28)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01 · wf19-impl-T-P3-09 · created
- Probe (T-P3-09 worktree at main 391da024, the CLI on a one-file strict project): the program above → uncaught `SchemaError … ["externals"][0]["params"][0]["model"]`, exit 1; the external dumped through `extractProgram` carries `model: "lib:__type"`. Pre-existing; outside T-P3-09's touches. T-P3-09's BDD-S54 therefore asserts only the refusal half of R-Exact through the CLI.
