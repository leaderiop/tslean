---
id: T-P2-28
title: "Proof port follow-up: FieldPathProject project / projectRec once open records over unknown are extracted"
phase: P2
lane: translate
status: in-progress
owner: wf115-impl-T-P2-28
claimed_at: 2026-12-13T17:27:36Z
size: M
priority: normal
depends_on: [T-P2-11m, T-P2-25, T-P2-31, T-P0-46, T-P6-45, T-P6-46, T-P6-74]
human_gate: null
touches:
  - "proof/TsLeanProofs/FieldPathProject.lean"
  - ".plan/reports/P2-proof-port/T-P2-28.md"
  - "packages/cli/test/golden/corpus.report.digest.json"
  - ".reports/tsl/verify/report.json"
  - "packages/cli/test/verify.test.ts"
kpis: [TSL-E3, TSL-S2]
adrs: [ADR-EL-011]
evidence: [EV-04, EV-11]
ccr: null
---

# T-P2-28 — FieldPathProject: `project` over the emitted definitions

> **Status:** `todo` · **Size:** M · **Lane:** translate · **Priority:** normal
> **Depends on:** [T-P2-11m](T-P2-11m-proof-port-m.md) (the blocked-theorem table), [T-P2-25](T-P2-25-record-unknown-widening-model.md) (`Record<string, unknown>` model: `isPlainObject`, `projectRec`, `project`), [T-P2-31](T-P2-31-local-builder-rebinding.md) (`groupByHead`, called by `projectRec`, is refused TSL-E313 until local builders extract as rebindings)

## Goal

In `apps/field-path-project.ts`, `isPlainObject` (type predicate to `Record<string, unknown>`, TSL-E101), `projectRec` and `project` (TSL-E106) and, since T-P0-47, `groupByHead` (TSL-E313) are refused; T-P2-11m proved the one extracted helper (`grantsWhole`, closed form) but the single legacy theorem `project_empty_specs` (`project (Json.obj [("a", Json.str "x")]) [] = Json.obj []`) has nothing to be stated over. When the open-record model of T-P2-25 (and the `Object.entries` / `Object.fromEntries` rows) and the local-builder rebinding of T-P2-31 extract them, state `project_empty_specs` over the emitted `project` (a `JsResult`; `specs = []` gives `Object.fromEntries([])`), plus the structural facts the differential tests leave open: the branch order `childTails === undefined` -> `grantsWhole` -> non-object -> recurse. `projectRec` goes through `groupByHead`: its grouping theorems are re-ported by T-P2-31 (the pre-T-P0-47 emission returned only the empty map, T-P2-11m historical evidence), and a projection result must be stated over the faithful emission only.

## Acceptance criteria

- [ ] `~/.elan/bin/lake build TsLeanProofs`, `node scripts/check-lean-axioms.mjs TsLeanProofs`, `pnpm check` exit 0
- [ ] `project_empty_specs` (and each further legacy/new theorem) listed in `.plan/reports/P2-proof-port/T-P2-28.md`; or the task closed `dropped` if the module stays refused by design

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-13 · wf73-impl-T-P2-28 · claimed → blocked
- Did: claimed (plan commit on main); no worktree, branch or code change. Re-measured the module against main 01b83a29c before stating anything (T-P2-25, T-P2-31 and T-P2-11m are done).
- Evidence (`fixtures/golden/tsir/manifest.json` on main): `field-path-project#projectRec` is refused `TSL-E230` (offset 5517, line 102 col 48), `#project` `TSL-E116` (offset 6778, the `[]` of `Object.fromEntries([])`); `isPlainObject` and `groupByHead` extract. The proof module's docstring table still names the pre-T-P2-25 codes (E101/E106); refresh it when this task resumes.
- Probe (throwaway copies of the fixture under the agent's private scratch dir, `extractTypeValid` from `packages/cli/src/pipeline/extract.ts`, the corpus tsconfig), each probe lifting the previous blocker by a source rewrite to find the next one:
  1. the fixture as it is → `TSL-E230` "a destructuring lambda parameter binds several names" at `([key, child])` (`lower/expr.ts#lowerLambda`); `project` `TSL-E116`.
  2. `([key, child])` rewritten `(kv) => { const key = kv[0]; const child = kv[1]; … }` → both refused `TSL-E116` "`never` is unresolvable in v0" at the `Object.fromEntries([])` literals (checker type `never[]`).
  3. `Object.fromEntries([])` rewritten over a typed empty constant → `TSL-E101` "the parameter `value` / `data` holds an `unknown` value inside a map type": the passthrough of `Record<string, unknown>` that T-P2-25 recorded as refused by the current design of T-P0-45's `unknown` model, decided by T-P0-46.
  4. Not reached by the probe but certain from the catalogue: `Object.entries` / `Object.fromEntries` have no translator form (`packages/tsir/src/builtins/es/object.ts`), and T-P2-143 records the front end refusing `Object.entries` on a Record-sourced map (TSL-E305) and DRT decoding a `map` to a JS `Map`. The Goal's premise "the `Object.entries` / `Object.fromEntries` rows" of T-P2-25 does not hold: T-P2-25 added none.
- Filed (PROTOCOL §6 step 5, plan commit on main): **T-P6-45** (destructuring parameters through T-P6-19's pattern binding and T-P6-31's head binding) and **T-P6-46** (`Object.entries`/`Object.fromEntries` over a Record-sourced map with the ECMA own-key order, and the `never[]` empty literal typed from the call; depends on T-P2-143).
- depends_on amended: + T-P0-46, T-P6-45, T-P6-46 (T-P2-143 through T-P6-46).
- **Blocked** (§10). `project_empty_specs` has nothing to be stated over until `project` extracts. Not `dropped`: the refusal is not final (T-P0-46 is open, and blockers 1, 2 and 4 are missing lowering/catalogue work, not decisions). Unblocking condition: T-P0-46, T-P6-45 and T-P6-46 are `done` and the regenerated manifest no longer lists `#projectRec` or `#project` under `refused`; if T-P0-46 keeps the passthrough refusal as final, drop this task with that reason (as T-P2-142).
- Acceptance: none ticked. Cheap gates: `node scripts/check-plan.mjs --check-trackers` → exit 0 after the plan commits (recorded in the commit script output).

### 2026-12-18 · wf113-impl-T-P2-28 · blocked → blocked (re-measured after T-P0-46, T-P6-45, T-P6-46; filed T-P6-74)
- Did: no worktree, branch or code change (nothing to port over a refused declaration). Re-measured `apps/field-path-project.ts` on `main` be31a894b, where T-P0-46, T-P6-45 and T-P6-46 are `done`. The manifest still lists `#projectRec` (`TSL-E116`, line 106 col 109) and `#project` (`TSL-E101`, line 132 col 31) under `refused`.
- Diagnosis. Probe script `wf113-p2-28-probe.mjs` (private scratch dir `wf113-impl-T-P2-28-fix`): `packages/front/src/extract.ts#extractTypeValid` over a copy of the fixture with `fixtures/tsconfig.json`, then throwaway copies, each lifting the previous blocker:
  1. The fixture as it is: `projectRec` TSL-E116 "`never` is unresolvable in v0" at `Object.fromEntries([])` in the `unknown` slot of the tuple `[key, … ? Object.fromEntries([]) : child]` (line 106; then line 118 once 106 is lifted). `expr.ts#fromEntriesLiteralType` (T-P6-46) types the empty literal only when the call's result is a plain `map` of a fixed `V`. `project` TSL-E101 "an `unknown` value used as an argument of the library call `lib:es/ObjectConstructor#fromEntries`" at `return Object.fromEntries([])` (line 132): T-P6-46 types the literal as `[string, unknown]` pairs, and `unknown-uses.ts` (T-P0-46) admits library calls only for the `:unknown` inspection forms (`INSPECTING_FORMS`).
  2. The three `Object.fromEntries([])` rewritten to `child`/`data`: `projectRec` TSL-E101 at the `.filter(…)` call, "argument of the library call `lib:es/Array#prototype.filter`"; `project` TSL-E217 (depends on `projectRec`).
  3. Isolated probes of each construct of the file (`probe.ts`): refused TSL-E101: `Object.entries(v: Record<string, unknown>)`, `.map` over it with a destructuring or `kv[0]`/`kv[1]` callback returning `Pair | undefined`, `.filter((e): e is Pair => e !== undefined)` over `Pair | undefined`, `Object.fromEntries(xs: Pair[])`, `Object.fromEntries([])` at `Record<string, unknown>`, and the tuple literals `[k, c]` / `[k, v]` ("an element of an array literal (a stored `unknown` value)", `unknown-uses.ts` line 394). Refused TSL-E116: `(): unknown => Object.fromEntries([])`. Extracted: `isPlainObject` and passing the narrowed value to a `Record<string, unknown>` parameter, `Record<string, unknown>` returned, widened to `unknown`, or `| undefined`, `Map#get` over the tails map, inline `typeof`/`!== null`/`!Array.isArray`, `filter` with a type predicate over `number | undefined`, `groupByHead`, `grantsWhole`.
- Not a final refusal, so not dropped (unlike T-P2-142): T-P0-46 admits the `Record<string, unknown>` passthrough (its handoff: "For T-P2-28, the `Record<string, unknown>` passthrough is admitted"). Spec 008 `TSL-E101` lists the array literal of bare `unknown` values and a library call that does not inspect the value as uses not yet modelled, with no design reason (as `===` has, R-Identity). The Lean side is generic (`TsLean.JsMap.ownEntries`/`fromEntries` over any `α`; `TsLean.Unknown.obj`). The blockers are missing front lowering work.
- Filed (PROTOCOL §6 step 5, plan commit on `main`): **T-P6-74**, which admits `unknown`-valued records through the T-P6-46 forms, `map`/`filter` over `[string, unknown]` pairs and a passthrough tuple literal, and types `Object.fromEntries([])` from an `unknown` context. Its acceptance requires both declarations to leave `refused`.
- `depends_on` += T-P6-74.
- **Blocked** (§10). Unblocking condition: T-P6-74 is `done` and the regenerated `fixtures/golden/tsir/manifest.json` no longer lists `v:apps/field-path-project.ts#projectRec` or `#project` under `refused`. When resuming, also refresh the refusal table in `proof/TsLeanProofs/FieldPathProject.lean`'s docstring, which still names E101/E106.
- Acceptance: none ticked. Gates: `node scripts/check-plan.mjs --check-trackers` → exit 0 after the plan commit (in the commit script's output).
