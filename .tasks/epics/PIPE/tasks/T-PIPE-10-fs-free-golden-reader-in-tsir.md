---
id: T-PIPE-10
title: "One golden reader: an fs-free TSIR golden decoder in @ts-lean/tsir replaces the translate tests' private copy and the duplicated goldenFileName"
phase: PIPE
lane: evidence
status: claimed
owner: impl-T-PIPE-10
claimed_at: 2026-10-05T00:52Z
size: S
priority: normal
depends_on: [T-PIPE-05]
human_gate: null
touches:
  - "packages/tsir/src/goldens.ts"
  - "packages/tsir/src/index.ts"
  - "packages/tsir/test/goldens.test.ts"
  - "packages/cli/src/corpus.ts"
  - "packages/translate/test/support/goldens.ts"
  - "packages/translate/test/program.test.ts"
  - "packages/translate/test/translation.test.ts"
  - "packages/translate/test/sourcemap.test.ts"
kpis: []
adrs: [ADR-EL-002]
evidence: []
ccr: null
decision: [D-07, D-12]
findings: [C07.14]
fulfils: []
relates: [T-PIPE-05, T-PIPE-07]
---

# T-PIPE-10 — One golden reader, in `@ts-lean/tsir`

> **Filed 2026-10-05 under PROTOCOL §6.5** from the T-PIPE-05 reviewer (item 4, "optional but not to be dropped"). T-PIPE-05 gave the translate tests a private reader, `packages/translate/test/support/goldens.ts`, because a test outside `packages/cli` must not import `packages/cli/src` (rule (c)). It copies `goldenFileName` from `cli/src/corpus.ts`, so the two spellings of the golden layout can drift. Drift fails loudly (a missing file), so the risk is low, but the duplicate is exactly what C07.7 was about. Scope check: no open task touches `packages/tsir/src/index.ts`, `cli/src/corpus.ts` or the three translate tests; the `.plan` task T-P0-27 (todo) touches `sourcemap.test.ts` and `scripts/gen-tsir-goldens.mjs`, and this task does not touch the script (`corpus.ts` keeps re-exporting `goldenFileName`, which the script imports).

## Goal
`@ts-lean/tsir` owns the golden file layout and an fs-free decoder of a committed golden directory. `packages/cli/src/corpus.ts` and the translate tests both use it, and `goldenFileName` exists once.

## Why
- **Layout has two owners.** `goldenFileName` is defined in `cli/src/corpus.ts:86` and again, privately, in `translate/test/support/goldens.ts:19`.
- **The strict reader and the test reader decode differently.** The cli reader checks the golden version, orphan documents and decodes the manifest strictly; the test copy trusts a cast. A manifest change would be caught by one and not the other.
- The tsir package is the one both sides already import (`decodeTsirModule`).

## Findings addressed
- **C07.14** (new, `.tasks/FINDINGS.md`): fully.

## Decision
- **D-07 / D-12 (rule (c)):** tests outside `packages/cli` reach shared logic through a package, never `cli/src`. `@ts-lean/tsir` is that package. The new module is **fs-free**: it takes a `GoldenSource` (`{ list(): readonly string[]; read(name: string): string }`) and has no `node:fs` import, so tsir stays environment-neutral; `cli/src/corpus.ts` adapts `readdirSync`/`readFileSync` (and the manifest's `dir`-prefixed error messages), the translate support adapts the same, in a three-line adapter each.
- No behaviour change: `readTsirGoldens`' errors, its strictness and its results stay byte for byte (messages keep the `${dir}/…` prefix, added by the adapter).

## Read first
- `packages/cli/src/corpus.ts`: `GoldenManifest`, `decodeManifest`, `goldenFileName`, `PROGRAM_INDEX`, `GOLDEN_VERSION`, `readTsirGoldens` (`:60-240`), `tsirGoldenFiles` (the writer; it keeps using `goldenFileName`).
- `packages/translate/test/support/goldens.ts` and its three importers.
- `scripts/gen-tsir-goldens.mjs` (imports `goldenFileName` from `corpus.ts`; unchanged).
- `packages/tsir/src/index.ts`, `packages/tsir/test/` for how tsir tests are laid out; D-12 L4/L5 and `scripts/check-lean-seam.mjs` rule (c).

## Deliverables
- **`packages/tsir/src/goldens.ts`** (new): `goldenFileName(modulePath)`, `GoldenManifest` and its strict decoder (moved from `corpus.ts`), `GoldenSource`, and `decodeGoldens(source): { manifest; modules }` implementing exactly `readTsirGoldens`' checks (version, orphan `.tsir.json` documents, per-module strict decode, `mod.path` equals the manifest name) with the same messages minus the directory prefix. Exported from `packages/tsir/src/index.ts`.
- **`packages/cli/src/corpus.ts`:** `goldenFileName`, `GoldenManifest` re-exported from `@ts-lean/tsir`; `readTsirGoldens(dir)` becomes the fs adapter over `decodeGoldens` and prefixes errors with the same `${dir}/…` text as today. `tsirGoldenFiles` is unchanged.
- **`packages/translate/test/support/goldens.ts`:** deleted. `program.test.ts`, `translation.test.ts` and `sourcemap.test.ts` import the decoder from `@ts-lean/tsir` and build the `GoldenSource` from `node:fs` inline (or through one shared 5-line helper in the same test directory if that is shorter; the helper must not re-spell the layout).
- **`packages/tsir/test/goldens.test.ts`** (new): the decoder over an in-memory source: a good directory; a wrong golden version; an orphan document; a manifest key missing/extra (strict); a module whose `path` differs from the manifest; the program index file is tolerated; `goldenFileName` for `apps/x.ts` and a nested path.

## Interface
```ts
// packages/tsir/src/goldens.ts
export interface GoldenSource { list(): readonly string[]; read(name: string): string }
export function goldenFileName(modulePath: string): string
export function decodeGoldens(source: GoldenSource): { readonly manifest: GoldenManifest; readonly modules: readonly TsirModule[] }
```

## Instructions
1. Baseline: `pnpm vitest run packages/cli/test packages/translate/test/program.test.ts packages/translate/test/translation.test.ts packages/translate/test/sourcemap.test.ts packages/tsir/test`; `node scripts/gen-tsir-goldens.mjs --check` (exit 0).
2. Write `goldens.test.ts` red, move the code, adapt `corpus.ts`, replace the support file, re-run.
3. **Mutation proof:** (M1) `goldenFileName` stops replacing `/`; (M2) the orphan check removed; (M3) the version check removed; (M4) the `mod.path !== path` check removed; (M5) the program-index tolerance removed. Each must fail `goldens.test.ts` (or an existing cli test); record KILLED/SURVIVED.
4. `rg -n 'goldenFileName' packages scripts` shows one definition (tsir) and only imports/re-exports elsewhere; `pnpm check`; the tracker.

## Tests replaced (deleted / moved)
- **New:** `packages/tsir/test/goldens.test.ts`.
- **Deleted:** `packages/translate/test/support/goldens.ts` (the private reader). **Kept unchanged:** the cli golden tests (`corpus` / `extract --out` / generator `--check`) and every assertion of the three translate tests.

## Acceptance criteria
- [ ] `rg -n 'const goldenFileName|function goldenFileName' packages scripts` → exactly one match, in `packages/tsir/src/goldens.ts`.
- [ ] `rg -n 'node:fs|node:path' packages/tsir/src/goldens.ts` → no match; `test -e packages/translate/test/support/goldens.ts` fails.
- [ ] `node scripts/check-lean-seam.mjs` → exit 0 (rule (c) holds); `node scripts/gen-tsir-goldens.mjs --check` → exit 0; the generated goldens are byte-identical.
- [ ] `pnpm vitest run` on the tsir, cli and the three translate tests → exit 0; M1-M5 recorded with no unexplained survivor.
- [ ] `pnpm check` → exit 0; `node .tasks/tracker.mjs` → exit 0.

## Pitfalls
- **Error messages are read by tests and by users** (`readTsirGoldens` refusals in `extract`/`verify`); keep them identical, with the directory prefix added by the cli adapter.
- **tsir is environment-neutral.** No `node:` import; `decodeGoldens` never touches the disk.
- **Do not touch `scripts/gen-tsir-goldens.mjs`** (T-P0-27 owns it): keep the `goldenFileName` re-export in `corpus.ts`.

## Out of scope
- The golden writer (`tsirGoldenFiles`) and the golden format.
- The extraction entry points (T-PIPE-07).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
