---
id: T-P0-80
title: "Split the `packages/front/src/types.ts` hub (4302 lines) into modules under `packages/front/src/types/`, behaviour-preserving, holding the hub exclusively (D-19 §8.1)"
phase: P0
lane: front
status: in-progress
owner: wf101-impl-T-P0-80
claimed_at: 2026-12-17T04:00:28Z
size: M
priority: normal
depends_on: [T-P6-67]
human_gate: null
touches:
  - "packages/front/src/types.ts"
  - "packages/front/src/types/classes.ts"
  - "packages/front/src/types/codes.ts"
  - "packages/front/src/types/collect.ts"
  - "packages/front/src/types/context.ts"
  - "packages/front/src/types/map-type.ts"
  - "packages/front/src/types/naming.ts"
  - "packages/front/src/types/schema.ts"
  - "packages/front/src/types/structural.ts"
  - ".plan/mutation-scope.json"
  - "packages/front/test/lower-panic.test.ts"
  - "packages/front/test/panic-survivors.test.ts"
  - "packages/front/test/own-nested-class-types.test.ts"
  - "stryker.config.skip.json"
  - "tests/mutation-scope.test.ts"
hub_exclusive: ["packages/front/src/types.ts"]
kpis: []
adrs: [ADR-EL-005]
evidence: []
ccr: null
---

# T-P0-80 — Split the `front/src/types.ts` hub

> **Filed 2026-12-15 under PROTOCOL §6 step 5** by the plan editor of [D-19](../../../../.tasks/decisions/D-19-touch-granularity-and-hubs.md) (follow-up E of the decision). `packages/front/src/types.ts` is a §8.1 shared hub: 4302 lines, 68 commits in the 30 days to 2026-12-15, in the `touches` of most front construct tasks. Splitting it lets later tasks name the module they extend instead of the whole mapper, so they stop counting against the hub cap.

## Scheduling (binding)
This task holds the hub **exclusively** (`hub_exclusive`, §8.1 rule 1): it renames and moves exported and dispatching symbols, which §8.1 rule 2 forbids a shared holder. The orchestrator claims it only when **no** `claimed` / `in-progress` / `review` task lists `packages/front/src/types.ts`, and claims no other task listing it until this one is `done`. Until T-TRK-42 lands, the orchestrator enforces this by hand and writes `hub packages/front/src/types.ts exclusive` in the claim message.

## Goal
`types.ts` becomes a thin entry module that re-exports the same public names, and the mapper's parts move to files under `packages/front/src/types/` (for example: the `mapType` dispatcher, class types, unions and literal types, generics and substitution, conditional types, caches and alias resolution, refusal helpers). Every importer keeps importing from `./types` (or `../types`) unchanged. Output is byte-identical.

## Read first
- `packages/front/src/types.ts` (its exports and the `mapType` dispatch), and its importers: `grep -rln "from \"\\.\\.\\?/types\"\|from \"\\./types\"\|from \"\\.\\./types\"" packages/front/src`.
- PROTOCOL §5.1 (a glob is allowed for a directory the task creates), §8.1 (hubs), D-16 (front-core vs front-rest) and `.plan/mutation-scope.json`.
- Recent `types.ts` precedents among done tasks (`git log --since=30.days --oneline -- packages/front/src/types.ts`), to cut the modules along the seams that features actually extend.

## Deliverables
1. `packages/front/src/types/*.ts`: the moved code, no behaviour change. No new exported name outside `types.ts`'s current export list, except module-internal names the files share.
2. `packages/front/src/types.ts`: the entry module, re-exporting the current public names.
3. `.plan/mutation-scope.json`: `packages/front/src/types.ts` stays in `front-rest`, and each new `packages/front/src/types/*.ts` is added to `front-rest`. D-16 makes a new front src file front-core by default and says moving a file out of core needs a panel decision; these files are not new code but `types.ts` split up, so before claiming, the orchestrator records that classification in a plan commit (a D-16 amendment line, or a panel decision if the orchestrator judges it one). If it is not recorded, the task stops (§10).
4. §8.1's hub list: unchanged by this task. Replacing `types.ts` in the closed list with the new module(s) that meet §8.1's entry test is a separate plan commit after the merge.

## Instructions
0. **Site-keyed files (plan amend 2026-12-16, wf100 finding).** Moving code out of `types.ts` changes file-path-keyed site ids. Rewrite them to the new paths, keeping every entry's meaning: `packages/front/test/lower-panic.test.ts` (`src/types.ts|<line>` keys and `#n` ordinals in MESSAGE_ONLY, the justification map, the named-kill list and the census PANIC_SITE), `packages/front/test/panic-survivors.test.ts` (the enum pass-3 `initType` line lookup and the `/src/types\.ts:<n>:/` frame match), `stryker.config.skip.json` (front named-kill site text) and `tests/mutation-scope.test.ts` (the pinned FRONT_REST list, for Deliverable 3). Proposed seams from the wf100 survey (lines of the 4563-line file): context/caches/journal/checkpoint (1-635); type codes and any-origin (635-870); naming, record identity and literal exactness (870-1645); mapType dispatcher with conditional/union/intersection (1645-2450); tuple/object/record/generic/signature (2449-3260); record and error class shapes and owner collections (3301-3742); collectTypeDecls (3743-4142); schema text (4142-4563). Mutual recursion makes function-only ESM cycles: no top-level const may call an imported function at module load.
1. Move code in small commits, one module at a time, each green on `npx vitest run packages/front`.
2. Keep `types.ts`'s exported names, signatures and module-level state identical; a cache moved into a module keeps one instance (no duplicated module state).
3. Do not reformat moved code beyond what the move needs; keep `git log --follow`-friendly moves (`git diff -M`).

## Acceptance criteria
- [ ] `npx vitest run packages/front` exit 0.
- [ ] `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` then `git diff --exit-code fixtures/golden/tsir` → exit 0 (TSIR byte-identical; no golden in `touches`).
- [ ] `node scripts/tsl-census.mjs --corpus generality --check` → exit 0 and `TSL_PARTIAL_OK=1 node scripts/run-check.mjs --step 71-census-freshness` → exit 0 (no refusal moves).
- [ ] `pnpm typecheck:packages` and `node scripts/check-front-hygiene.mjs` exit 0.
- [ ] `wc -l packages/front/src/types.ts` well below 4302, and no file under `packages/front/src/types/` above about 1000 lines.
- [ ] `node scripts/check-plan.mjs` exits 0.
- [ ] `pnpm check` exits 0 (reviewer §9 step 5, or the merge train §9.1).

## Pitfalls
- Import cycles: a moved helper that imports from `../types` while `types.ts` imports it back makes an ESM cycle; route shared helpers through a leaf module.
- `vitest` mocks or tests that import a non-exported helper by path (`grep -rn "front/src/types" packages/front/test`) need the same path to keep working, or a test edit that is a §6 step 3 amendment on `main`.
- Every other active `types.ts` holder must have merged first; a rebase onto a `types.ts` change made after the claim is this task's to resolve (§8.1 rule 4).

## Out of scope
- Any behaviour change, new construct or refusal change.
- Splitting the other hubs (`lower/expr.ts`, `translate/src/expr.ts`, `forms.ts`, `facade.ts`).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
