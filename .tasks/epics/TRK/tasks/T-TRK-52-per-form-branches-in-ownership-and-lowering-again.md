---
id: T-TRK-52
title: "The per-form branches and FormId sets of the ownership passes and lowering helpers read catalogue facts, and the guard covers them"
phase: TRK
lane: front
status: in-progress
owner: wf147-impl-T-TRK-52
claimed_at: 2026-12-24T21:06Z
size: M
priority: normal
depends_on: [T-TRK-51, T-P6-108, T-P6-141]
human_gate: null
touches:
  - "packages/front/src/ownership/exact.ts"
  - "packages/front/src/ownership/realm.ts"
  - "packages/front/src/lower/unknown-uses.ts"
  - "packages/front/src/lower/receiver-mutation.ts"
  - "packages/front/src/lower/visited-set.ts"
  - "packages/tsir/src/builtins/forms.ts"
  - "packages/tsir/src/clock.ts"
  - "packages/translate/src/program.ts"
  - "packages/tsir/test/forms-site-facts.test.ts"
  - "tests/builtin-facts-guard.test.ts"
hub_exclusive:
  - "packages/tsir/src/builtins/forms.ts"
kpis: []
adrs: []
evidence: []
ccr: null
decision: [D-03]
findings: [C03.1]
fulfils: []
relates: [T-TRK-EXIT]
---

# T-TRK-52 — The per-form branches and FormId sets of the ownership passes and lowering helpers read catalogue facts, and the guard covers them

> **Filed 2026-12-24 under PROTOCOL §6 step 5** by the orchestrator, from the architecture review of 2026-12-23 and the owner-delegated agent panel (wf_0b6026d1-bd4); T-TRK-EXIT §6(a). It is filed in TRK because BLT's epic exit is `done` (V3). It depends on T-TRK-51 (both hold `forms.ts` exclusively and edit the guard file, V8). T-TRK-EXIT depends on it. The panel record is `.tasks/reports/AR2-filing-plan.md`.

## Goal
The ownership passes and the lowering helpers outside `lower/expr.ts` hold no per-form branch and no set of `FormId`s: each reads a catalogue fact, or the guard names it as an exemption with its reason. The guard of T-TRK-51 is extended to the pattern `form (===|!==) "` in `packages/front/src`.

## Why
C03.1 (FINDINGS.md:119) names "front-end lowering, four ownership passes and the translator" as the places built-in facts must leave; D-03 put them on the catalogue row. On `main` `3adfc98b2`, outside `lower/expr.ts` (T-TRK-51):

| Site | Branch or set | Added by |
|---|---|---|
| `ownership/exact.ts:147` | `expr.form === "Object.entries:record"`: the reflected key set is the carrier's | T-P6-46 (c61340647) |
| `ownership/realm.ts:112` | `LOCAL_TIME_FORMS` (`ReadonlySet<string>` of 4 form ids) | T-P6-54 (7f043f38f) |
| `ownership/realm.ts:116-117` | `form === "Date.new:parse"`, `form === "Date.parse"`: the reliance text of the string parse | T-P6-55 (4b58a0f4b) |
| `lower/unknown-uses.ts:54` | `INSPECTING_FORMS` (7 forms that may read an `unknown` value) | T-P0-45 (c1236dc9e) |
| `lower/unknown-uses.ts:72` | `PASSTHROUGH_FORMS` (4 forms that move passthrough shapes) | T-P6-74 (38c0a1137) |
| `lower/unknown-uses.ts:456` | `e.form === "Array.filter"`: a filter keeps the element | T-P6-74 (4e973ca06) |
| `lower/receiver-mutation.ts:651` | `s.init.form === "Map.new"` with no argument: an owned local builder | T-P2-31 (419d93e2d) |
| `lower/visited-set.ts:136` | `seenLet.init.form !== "Set.new"` with no argument: a visited set | T-P0-75 (ee466f161) |

`rg -n 'form (===|!==) "' packages/front/src` also prints `adapters/effect.ts:637` (`p.form === "class"`) and `adapters/effect.ts:953` (`port.form === "class"`). Those test the form of an Effect service port (`"const" | "class"`, `adapters/effect.ts:240`), not a `FormId`: they are named exemptions of the guard, not work of this task.

No wrong output is known.

## Findings addressed
- C03.1: the ownership and lowering-helper part, closed again. With T-TRK-51 the front part of C03.1 is closed in full.

## Decision
- D-03 §1 and Option A′ (D-03:155-180): ownership facts sit in the same catalogue row as the forms (D-03:165). This task restores D-03 as written.

## Read first
- T-TRK-51's handoff and its new `CallForm` fields; `packages/tsir/src/builtins/forms.ts`, `catalogue.ts` (`row.facts`, for example `reflects`, read at `ownership/exact.ts:148-149`).
- The eight sites above, with their surrounding comments (each states the rule the fact must carry).

## Deliverables
- Each site above reads a catalogue fact (a new optional field of `CallForm` or of the row's `facts`), or is a named exemption in `tests/builtin-facts-guard.test.ts` with its reason when it matches a construction shape rather than a fact of the form. The two `Map.new` / `Set.new` with-no-argument tests are the likely exemptions; the decision is the implementer's and is stated in the handoff per site.
- The reliance text of `ownership/realm.ts:116-117` is either a fact of the two forms or stays local under a named exemption; `LOCAL_TIME_FORMS` becomes a fact (`readsLocalTime`, or similar).
- `tests/builtin-facts-guard.test.ts` gains: the pattern `form (===|!==) "` over `packages/front/src`; a check that no string-literal `Set` or `Map` key list outside `packages/tsir/src/builtins/` consists of catalogue `FormId`s (it reads the `FormId` list from `@ts-lean/tsir/builtins`, so a `ReadonlySet<string>` like `LOCAL_TIME_FORMS` is caught); the exemptions `adapters/effect.ts:637` and `adapters/effect.ts:953` (Effect port form, not a `FormId`), keyed by file and matched text, each with its reason. T-TRK-51's pending exemptions for `unknown-uses.ts` are deleted. Each new pattern is shown red on a planted line.
- `packages/tsir/test/forms-site-facts.test.ts`: one assertion per new fact.

## Instructions
1. Rebase on T-TRK-51 and read its fields first; reuse them where the fact is the same (for example the `record-object` site).
2. One site at a time; `gen-tsir-goldens --check` stays byte-identical after each.
3. Key every exemption by file and matched text, not by line number, so an unrelated edit does not break the guard.

## Tests replaced (deleted / moved)
- **New at the interface:** the new fact assertions in `forms-site-facts.test.ts`; the extended guard.
- **Deleted:** none.
- **Kept unchanged (regression guards):** `packages/front/test/ownership-exact*.test.ts`, the realm (local-time, `Date` parse) suites, the unknown-value suites (`unknown-holder-records`, `unknown-passthrough-params`), the receiver-mutation and visited-set suites.

## Acceptance criteria
- [ ] `rg -n 'form (===|!==) "' packages/front/src` → only `adapters/effect.ts:637` and `adapters/effect.ts:953` (the named exemptions) and the sites the handoff names as exemptions, each listed in the guard with its reason
- [ ] `rg -n 'INSPECTING_FORMS|PASSTHROUGH_FORMS|LOCAL_TIME_FORMS' packages/*/src` → no match
- [ ] `npx vitest run tests/builtin-facts-guard.test.ts packages/tsir packages/front` → exit 0; each new guard pattern shown red on a planted line (handoff)
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [ ] `pnpm typecheck:packages` → exit 0
- [ ] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1)
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- The guard's plain pattern `form (===|!==) "` matches the Effect port form at `adapters/effect.ts:637` and `:953`. Without the two named exemptions the guard fails on its first run.
- `ownership/realm.ts:138` reads a TSIR node as an untyped record (`node["form"]`): keep that walk, change only what it compares against.
- `ownership/exact.ts:1248` (`holdsRecord`, `ARGUMENT_NARROWINGS`) is in the same file: T-VERD-02 of programme 2 will edit it later and depends on this task.

## Out of scope
- `lower/expr.ts`: T-TRK-51.
- The translator and SMT: T-TRK-53, T-TRK-54.
- Moving the Effect adapter behind the library registry: programme 2, T-FORM-07.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
