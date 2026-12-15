---
id: T-P2-143
title: "A read of a Record-sourced TSIR map (`m[k]`, `m.k`, `m?.[k]`) is emitted as ill-typed Lean, and DRT hands a Record-typed parameter a JS Map: refuse or model the plain-object read"
phase: P2
lane: translate
status: in-progress
owner: wf85-impl-T-P2-143
claimed_at: 2026-12-15T21:53Z
size: M
priority: normal
depends_on: [T-P2-25, T-P0-46]
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/front/src/lower/expr.ts"
  - "packages/translate/src/refusal.ts"
  - "packages/tsir/src/value.ts"
  - "packages/drt/src/arbitrary.ts"
  - "packages/drt/src/tsrunner.ts"
  - "packages/translate/test/record-map-reads.test.ts"
  - "packages/drt/test/record-map-values.test.ts"
  - "packages/front/test/flag-dependent-types.test.ts"
  - "packages/front/test/fixtures/panic/schemas.ts"
  - "packages/front/test/unknown-passthrough-params.test.ts"
  - ".reports/tsl/census/generality/**"
  - ".reports/tsl/census/qadi.json"
  - "spec/components/008-tsl-diagnostics.md"
  - "spec/README.md"
kpis: [TSL-S2]
adrs: [ADR-EL-001, ADR-EL-014]
evidence: []
ccr: CCR-EL-317
---

# T-P2-143 — Reads of a `Record<string, V>` value modelled as a TSIR `map`

## Goal

A TSIR `map` stands for both an ES `Map` and a string-keyed plain object (`Record<string, V>`: the alias declaration since
before T-P0-29, every checker-typed position since T-P2-25). The plain-object reads the front end extracts on it are
emitted as Lean that does not elaborate, and DRT decodes a `map` value to a JS `Map` even where the TypeScript parameter
is a plain object. Make each read either a registered translator refusal at the read (detail naming the plain-object
lookup: an own key or the prototype chain) or a modelled own-property read whose prototype-chain case is a model
failure, never a fabricated `undefined`; and make DRT build the value the parameter's TypeScript type declares (a plain
object for a `Record`) or skip it with a named reason.

## Why

Filed by T-P2-25 (PROTOCOL §6.5), measured on its branch with `extractProgram` + `translate()` over a probe:

- `(m: Record<string, number>, key: string) => m[key] ?? 0` extracts (the alias spelling `m: Lookup` did on `main`
  already) and emits `TsLean.Array.getIndex m key` with `m : TsLean.JsMap TsLean.JsNum`: a type error in Lean.
- `(m: Record<string, number>) => m.foo ?? 0` emits `m.foo` on a `JsMap`: "invalid field".
- `(m: Record<string, number> | undefined, k: string) => m?.[k]` emits `Option.bind m (fun p => TsLean.Array.getIndex p k)`.
- In JavaScript `m["toString"]` on a plain object reads `Object.prototype.toString`; `JsMap.get` would answer `none`,
  so a model of the read must fail there, not answer `undefined`.
- `packages/tsir/src/value.ts` decodes a `map` value to `new Map(...)` for the TS runner: a function that reads
  `m[k]` of a `Record` parameter would see `undefined` for every key.

The failure is loud today (Lean does not elaborate), not a silent wrong translation; no corpus or census module
extracts such a read at T-P2-25's merge (the TSIR goldens, `qadi.json` and the generality census have none).

Other operations on such a value are already refused by the front end: `k in m` (TSL-E201), `m[k] = v` (TSL-E314),
`delete m[k]` (TSL-E214), `for…in` (TSL-E233), `Object.keys/values/entries/hasOwn`, `JSON.stringify`, spread (TSL-E305),
`===` (TSL-E303).

## Acceptance criteria

- [ ] the three reads above are refused at the read with a registered code (spec 008 row or trigger, CCR) or emitted as a modelled own-property read; a translator test pins each
- [ ] DRT builds a plain object for a `Record`-typed parameter (or names the skip); a test pins it
- [ ] the censuses the refusal moves are regenerated in this change (R1/R2): `node scripts/tsl-census.mjs --corpus generality` (check-step 88) and, once T-P0-46 releases it, `node --experimental-strip-types scripts/tsl-census.mjs` for `.reports/tsl/census/qadi.json` (check-step 71); extracted counts and TSL-C3 unchanged
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)

## Out of scope

- Mapping `Record<string, V>` itself (T-P2-25). Writes and reflective operations (refused by the front end today).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-15T21:48Z · orchestrator (plan editor, D-19) · todo → todo (re-filed, D-19)
- Re-filed by [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (owner-delegated panel, 2026-12-15: file-granular touches and shared hubs): `touches` set to the file-granular list of PROTOCOL §5.1. Reason (judge): The reads are index and field emission in `translate/expr.ts`, which is a hub, so it can share with T-P0-76 at cap 2. A translator refusal is a `TRANSLATOR_CODES` row in `refusal.ts`. DRT Map construction is `value.ts` decode plus `drt/arbitrary.ts`, with `tsrunner.ts` when the TS type decides. The globs `translate/src/**` and `drt/src/**` are dropped.
