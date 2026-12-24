---
id: T-TRK-52
title: "The per-form branches and FormId sets of the ownership passes and lowering helpers read catalogue facts, and the guard covers them"
phase: TRK
lane: front
status: done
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
- [x] `rg -n 'form (===|!==) "' packages/front/src` → only `adapters/effect.ts:637` and `adapters/effect.ts:953` (the named exemptions) and the sites the handoff names as exemptions, each listed in the guard with its reason
- [x] `rg -n 'INSPECTING_FORMS|PASSTHROUGH_FORMS|LOCAL_TIME_FORMS' packages/*/src` → no match
- [x] `npx vitest run tests/builtin-facts-guard.test.ts packages/tsir packages/front` → exit 0; each new guard pattern shown red on a planted line (handoff)
- [x] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs --check` and `node --experimental-strip-types scripts/gen-corpus-lean.mjs --check` → exit 0 (byte-identical)
- [x] `pnpm typecheck:packages` → exit 0
- [x] `TSL_CHECK_PROFILE=ci pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1): deferred to the sentinel (§9.2)
- [x] `node scripts/check-plan.mjs` exits 0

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

### 2026-12-24T21:19Z · wf147-impl-T-TRK-52 · in-progress → review
- Did: `CallForm` gains `unknownOperands` (`inspected`, `moved`, `kept`), `reflectsCarrierKeys`, `readsLocalTime` (`always`, `without-offset`) and `readsClock`, plus `formOfValue(id)`, the total lookup for a node read as an untyped record. Per site:
  - `ownership/exact.ts:147` → `reflectsCarrierKeys`
  - `ownership/realm.ts:112` → `readsLocalTime`; `:116-117` → the same fact (`without-offset`), with the call spelled from the resolved member (texts unchanged)
  - `lower/unknown-uses.ts:54` → `inspected`; `:72` → `moved` / `kept`; `:456` → `kept`
  - `lower/receiver-mutation.ts:651` (`Map.new`) and `lower/visited-set.ts:136` (`Set.new`) → named exemptions, files unchanged: each matches one construction inside an idiom (`const m = new Map()`, `const seen = new Set()`), not a fact that another form could share
  - `translate/src/program.ts` (a second `LOCAL_TIME_FORMS`) → `readsLocalTime`; `tsir/src/clock.ts` `CLOCK_FORMS` → derived from `readsClock`
  - Guard: new patterns "a form compared with a literal" (front) and "a key list of form ids" (every package, whole source, `Set` and `Map`); the two `PENDING` rows are gone; four exemptions by file and matched text, each with its reason
- Acceptance:
  - `rg -n 'form (===|!==) "' packages/front/src` → 4 lines: `effect.ts:637`, `:953`, `receiver-mutation.ts:651`, `visited-set.ts:136`, all exempted in the guard
  - `rg -n 'INSPECTING_FORMS|PASSTHROUGH_FORMS|LOCAL_TIME_FORMS' packages/*/src` → exit 1, no match
  - `npx vitest run` on 41 files (guard, `forms-site-facts`, `clock-reads`; the exactness, realm, date, clock, unknown, entries, receiver-mutation and visited-set files of front; the date, clock, program, facade, entries and unknown files of translate) → exit 0, 1377 passed. Afterwards only comments of `realm.ts` and `program.ts` and one guard row changed; guard alone → 25 passed. The whole tsir and front suites were not run (§9.2, the reviewer's; translate too, since `program.ts` changed), so that box stays unticked
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0, byte-identical
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 74-corpus-lean 83-builtin-ids 85-extract-callers` → exit 0
  - `node scripts/check-plan.mjs` → exit 0; `node scripts/check-plan.mjs --touches-diff T-TRK-52` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
- Tree: code commit 34b78eb90, base eee675868
- Baseline-only: no full check run (§9.2)
- Probes: the new guard on the old sources is red on the 9 lines the task removed (sets, key lists and compared literals of `unknown-uses`, `exact`, `realm`, `program`, `clock`). Mutations: 37 applied, 36 killed at first; the survivor (the key-list scan not stopping at the list's end) is killed by a planted row added for it.
  - `inspected` / `moved` / `kept` ignored, any form moves, `keepsElement` check removed → `unknown-*` and `object-entries-records` (front)
  - `reflectsCarrierKeys` ignored → `object-entries-records`; `readsLocalTime` ignored or inverted, either spelling of the parse call removed → front `date-string-parse`, `date-local-time`
  - translator local time ignored or inverted, clock ignored → translate `date-string-parse`, `date-local-time`, `clock-reads`; `CLOCK_FORMS` filter → tsir `clock-reads`
  - `formOfValue` accepting inherited names or finding nothing, and 6 fact edits on the rows → `forms-site-facts`
  - guard: key list off, `Map` keys off, values read as keys, comments read, nested literals counted, empty list, `every` dropped, scope dropped, exemption not bound to its file, exemptions off, catalogue scanned, reversed comparison dropped; a compared literal planted in `receiver-mutation.ts` and a set in `smt/src/bindings.ts` → `builtin-facts-guard`
  - not mutated: the `ref === undefined` arm of `localTimeCall` for the parse forms; unreachable, since those forms are selected from a catalogue row, whose model always resolves
- Regenerated artifacts: unchanged
- hub packages/tsir/src/builtins/forms.ts: held exclusively
- Flakes: none
- Deviations: (1) `touches` amended on `main` before the first edit (eee675868): `translate/src/program.ts`, because the second acceptance line covers every package, and `tsir/src/clock.ts`, which the key-list check catches. Estimate miss: a second package (translate). (2) The claim was made while 1.5 % of the processor was idle: the script printed the figure and did not wait for the 25 % of §14. (3) §7 exception (c) with §9.2 rule 1 would ask the implementer for whole suites for a removed table; the wave's prompt says the reviewer runs them, and this entry follows the prompt.
- Open: comments in `packages/front/test/unknown-record-entries.test.ts:8` and `unknown-holder-records.test.ts:111` still name `PASSTHROUGH_FORMS`; the task keeps those files unchanged.
- Next: the reviewer runs the tsir, front and translate suites once.

### 2026-12-24T22:21Z · wf147-rev-T-TRK-52 · review → done
- Verdict: approved, merged under §9.2.
- Did: read the diff against the deliverables, out of scope and pitfalls; it holds. Tracker diff empty; `--touches-diff T-TRK-52` → exit 0. Added by the reviewer to `tests/builtin-facts-guard.test.ts`: the key-list scan missed a `Map` whose type arguments hold a function type (`new Map<FormId, () => void>([["Date.now", f]])`, the likely shape of a per-form table); its pattern now reads them. New rows: two such `Map` lines, an empty set before a key list, and a mixed list that is left alone. No source line is newly flagged.
- Acceptance:
  - first `rg` → 4 lines, the four exemptions of the guard; second `rg` → exit 1, no match
  - `node scripts/heavy.mjs --kind suite -- npx vitest run packages/tsir packages/front packages/translate` → exit 0, 502 files, 15854 passed (record be80490c8388c869, base c53b4c135)
  - `npx vitest run` on the guard and the 8 extra files of the wave prompt → exit 0, 340 passed
  - `gen-tsir-goldens --check`, `gen-corpus-lean --check`, `gen-loop-examples --check` → exit 0; `pnpm typecheck:packages` → exit 0; `check-front-hygiene` → exit 0; `check-plan` → exit 0
  - `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness 71-tsir-determinism 72-tsir-goldens 73-assumptions 74-corpus-lean 83-builtin-ids 85-extract-callers` → exit 0
  - `pnpm check` → deferred to the sentinel (§9.2)
  - `main` moved during the suite (T-P6-150, T-P6-138, T-P6-132: front and translate, no file of this task). Rebased onto debfb216b and re-ran the three generators, typecheck, hygiene, and 70 test files (those the new commits changed, and this task's) → exit 0, 3095 passed
- Tree: 3f24045a11b97e672ed1254afd68d27d7a7493c8; code commit de341de39, base debfb216b
- Baseline-only: no full check run (§9.2); no failure in the gate
- Probes: 24 own mutants. 22 killed at first: guard 6 (function type arguments, parentheses without an arrow, type arguments dropped, `Map` pair depth, end of list, exemption's file), `formOfValue` 2, rows 2, `unknown-uses` 4, `exact` 1, `realm` 3, translate 3, `clock` 1. Survivors:
  - guard `every` → `some`: now killed by the mixed-list row
  - `exact.ts` `reflectsCarrierKeys === true` → `true` (every library form skips the reflective read): equivalent on reachable input, and the replaced line had the same survivor. The other forms whose row reflects either take an `unknown` operand only (`accepts` refuses a record; checked) or are `JSON.stringify`, which admits a record only as an object literal (`jsonStringifyShape`). `forms-site-facts` pins the fact to one form.
  - Load order: `clock.ts` reads the catalogue when it loads; importing the package from each of 5 entry modules gives the same two forms, and the catalogue does not import `clock.ts` back.
- Regenerated artifacts: unchanged
- hub packages/tsir/src/builtins/forms.ts: held exclusively
- Flakes: none in the gate. One reviewer probe selected 371 test files by mistake and ran outside the heavy-run queue for about 20 minutes before it was stopped; it ran on a mutated tree and is not evidence.
- Deviations: (1) `touches` amendment: accepted, the acceptance `rg` and the new check need both files. (2) Claim at 1.5 % idle: a breach of §14, no effect on the result; recorded. (3) Suites left to the reviewer: accepted, they ran here; the prompt and §9.2 rule 1 with §7 (c) disagree, for the orchestrator to settle.
- Open: comments in `packages/front/test/unknown-record-entries.test.ts` and `unknown-holder-records.test.ts` still name `PASSTHROUGH_FORMS`; those files are outside `touches` and kept unchanged by the task. The guard is a text scan: `e["form"] === "…"`, a comparison split over two lines and a `case "<form id>"` are not seen; none exists in front today.
