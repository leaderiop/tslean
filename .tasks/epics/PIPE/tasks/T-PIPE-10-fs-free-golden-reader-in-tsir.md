---
id: T-PIPE-10
title: "One golden reader: an fs-free TSIR golden decoder in @ts-lean/tsir replaces the translate tests' private copy and the duplicated goldenFileName"
phase: PIPE
lane: evidence
status: done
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
  - "packages/cli/test/golden-reader.test.ts"
  - "packages/translate/test/support/goldens.ts"
  - "packages/translate/test/support/golden-source.ts"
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
- [x] `rg -n 'const goldenFileName|function goldenFileName' packages scripts` → exactly one match, in `packages/tsir/src/goldens.ts`.
- [x] `rg -n 'node:fs|node:path' packages/tsir/src/goldens.ts` → no match; `test -e packages/translate/test/support/goldens.ts` fails.
- [x] `node scripts/check-lean-seam.mjs` → exit 0 (rule (c) holds); `node scripts/gen-tsir-goldens.mjs --check` → exit 0; the generated goldens are byte-identical.
- [x] `pnpm vitest run` on the tsir, cli and the three translate tests → exit 0; M1-M5 recorded with no unexplained survivor.
- [x] `pnpm check` → exit 0; `node .tasks/tracker.mjs` → exit 0.

## Pitfalls
- **Error messages are read by tests and by users** (`readTsirGoldens` refusals in `extract`/`verify`); keep them identical, with the directory prefix added by the cli adapter.
- **tsir is environment-neutral.** No `node:` import; `decodeGoldens` never touches the disk.
- **Do not touch `scripts/gen-tsir-goldens.mjs`** (T-P0-27 owns it): keep the `goldenFileName` re-export in `corpus.ts`.

## Out of scope
- The golden writer (`tsirGoldenFiles`) and the golden format.
- The extraction entry points (T-PIPE-07).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-10-05T01:05Z · impl-T-PIPE-10 · in-progress → review
- Did: `packages/tsir/src/goldens.ts` (new, fs-free): `goldenFileName`, `GOLDEN_VERSION`, `PROGRAM_INDEX`, `MANIFEST_FILE`, `GoldenManifest` + the strict manifest decoder (moved from `corpus.ts`), `GoldenSource`, `GoldenError` (file + detail), `decodeGoldens(source)` with exactly the old `readTsirGoldens` checks (strict manifest, goldenVersion, orphan documents, per-module strict decode, `mod.path` equals manifest name); exported from `index.ts`. `cli/src/corpus.ts`: `readTsirGoldens(dir)` is now a 3-line fs adapter that prefixes `GoldenError` messages with `${dir}/`; `goldenFileName`, `GOLDEN_VERSION`, `PROGRAM_INDEX`, `GoldenManifest` re-exported (the generator script still imports `goldenFileName` from `corpus.ts`, untouched). `translate/test/support/goldens.ts` deleted; the three translate tests read through `support/golden-source.ts` (one `node:fs` line over `decodeGoldens`, no layout spelled), so they now get the strict manifest decoder, version check and orphan check they had lost. New `packages/tsir/test/goldens.test.ts` (9 tests).
- Acceptance:
  - `rg -n 'const goldenFileName|function goldenFileName' packages scripts` → one match, packages/tsir/src/goldens.ts:59
  - `rg -n 'node:fs|node:path' packages/tsir/src/goldens.ts` → no match; `test -e packages/translate/test/support/goldens.ts` → absent
  - `node scripts/check-lean-seam.mjs` → exit 0; `node scripts/gen-tsir-goldens.mjs --check` → exit 0; `node scripts/gen-corpus-lean.mjs --check` → exit 0 (fixtures/lean/digest unchanged, `git status` clean there)
  - `pnpm vitest run packages/tsir/test packages/cli/test packages/translate/test/{program,translation,sourcemap}.test.ts` → exit 0, 39 files, 2113 tests (before a type-import path fix); after the fix `goldens.test.ts` + the three translate tests → exit 0, 84 passed
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0; `node scripts/check-plan.mjs` → exit 0
  - `node .tasks/tracker.mjs` → exit 1 on the branch only because TRACKER.md (main-only) still says `claimed` while the branch task file says `review`; the reviewer regenerates it on merge
  - Full `pnpm check`: not run (diff touches no scripts/**, vitest config, package.json, lockfile, lakefile, toolchain or tsir schema.ts)
- Tree: see commit; base 0619aac2
- Baseline-only: not applicable (no full run)
- Probes: M1 (`/`→`_` in goldenFileName) KILLED (3 tests); M2 (orphan check off) KILLED (1); M3 (version check off) KILLED (1); M4 (`mod.path` check off) KILLED (1); M5 (program-index tolerance off) KILLED (2). No survivors; source restored byte-identical after each.
- Regenerated artifacts: unchanged (goldens, Lean corpus, digest; generators `--check` exit 0)
- Flakes: none
- Evidence: this commit
- Deviations: (1) `touches` gained `packages/translate/test/support/golden-source.ts` (the shared helper the task allowed, named differently from the deleted file); accepted. (2) `GOLDEN_VERSION`, `PROGRAM_INDEX` moved to tsir too (the decoder needs them); `corpus.ts` re-exports. (3) Refusal text is unchanged because the adapter prefixes `${dir}/` for all three kinds; the old module-document error used `join(dir, file)`, which differs only for an un-normalised `dir` (no caller passes one).
- Open: none
- Next: translate tests now fail with `manifest.json: …` / `<file>: …` messages (no directory prefix) if a golden is malformed.

### 2026-10-05T03:40Z · rev-T-PIPE-10 · review → in-progress (changes requested)
- Reviewed against 11b355d0 (base 0619aac2; main has not moved). Diff vs Deliverables / Out of scope / Pitfalls: matches. New `decodeGoldens` vs old `readTsirGoldens`, line by line: same checks, same order, same messages (manifest, version, orphan, module rewrap incl. ENOENT/JSON errors); `goldens.ts` has no `node:` import (the `node:` hits in tsir are the pre-existing `canonical.ts` / `node-crypto.d.ts`); `gen-tsir-goldens.mjs` untouched; one `goldenFileName` definition.
- Old-vs-new probe (old reader from main, new reader, 16 broken copies of fixtures/golden/tsir: no manifest, bad JSON, version, missing/extra manifest key, extra row key, orphan, program index, missing/bad/unparsable module, wrong path, swapped docs, bad schema version, stray non-tsir file): 0 differences in accept/reject decision and in message text.
- Acceptance re-run, real exit codes: vitest tsir+cli+3 translate tests 0 (39 files, 2113 tests); typecheck:packages 0; check-front-hygiene 0; check-plan 0; check-lean-seam 0; gen-tsir-goldens --check 0; gen-corpus-lean --check 0; tracker 1 (expected on the branch: TRACKER.md is main-only).
- Mutations (13): M1-M9, M11, M12 KILLED (M6 manifest missing key, M7 extra key, M8 module order, M9 nested path first `/` only, M11 non-strict module decode, M12 `GoldenError` message loses the file). **M10 (adapter drops the `${dir}/` prefix) SURVIVED (548 pass). M13 (manifest span `Number.isInteger` check removed) SURVIVED (548 pass).**
- Findings (both are behaviours the task names or moves and no test pins):
  1. [ ] The `${dir}/` prefix is the Pitfall ("directory prefix added by the cli adapter") yet nothing checks it. Add a cli test of `readTsirGoldens(dir)` over a temp directory: one refusal of each kind (manifest, orphan, module document) whose message starts with `${dir}/`. Add that test file to `touches`.
  2. [ ] The strict manifest decoder's span check (`start/end/line/column` integer, `file` string) and nested rows (a mistyped or missing key in `typeSpans`, `errorDiagnostics`, `realmReliances` rows) have no test; the existing strict test covers only a top-level key, a scalar type and one `refused` row key. Add cases to `packages/tsir/test/goldens.test.ts` so M13 and its siblings die.
- Re-run after the fix: M10 and M13 must be KILLED; acceptance commands unchanged.
- Next: implementer fixes the two findings; reviewer repeats steps 1 to 4 for the delta, then the full gate once.

### 2026-10-05T01:55Z · impl-T-PIPE-10 · in-progress → review
- Did: addressed review d6a3e94a. (1) New `packages/cli/test/golden-reader.test.ts` (temp-dir copy of the goldens, removed in `finally`): `readTsirGoldens(dir)` refusals of each kind (golden version, strict-decoder, orphan, module document) asserted to start with `${dir}/`; added to `touches`; no process spawn, so not in SPAWNING_TESTS. (2) `packages/tsir/test/goldens.test.ts` gained a check-by-check suite over the strict manifest decoder: not-an-object, each missing top-level key, each string key, each array key, module item, refused row (shape, decl, codes, codes item, optional span present/absent), every field of the typeSpans/errorDiagnostics/realmReliances/refused rows (missing, undeclared, mistyped), and the span in all four places (not object, file, missing/undeclared key, start/end/line/column each non-integer: 1.5, "1", null, NaN). 17 tests in the file. Rebased onto main 614b38dc.
- Acceptance:
  - `pnpm vitest run packages/cli/test packages/tsir/test` + the three translate tests → 41 files, 2143 tests passed (run in background, pass summary read from log)
  - `pnpm vitest run tests/vitest-projects.test.ts` → exit 0
  - `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → 0; `node scripts/check-plan.mjs` → 0; `node scripts/check-lean-seam.mjs` → 0
  - `node scripts/gen-tsir-goldens.mjs --check` → 0; `node scripts/gen-corpus-lean.mjs --check` → 0 (unchanged)
  - `node .tasks/tracker.mjs` → only the branch-vs-main TRACKER staleness (status), as before
- Tree: see commit; base main 614b38dc
- Baseline-only: not applicable (no full run, per instruction)
- Probes: the reviewer's M1-M13 and 24 more of mine (N1, N1b, N1c record object/array/null; N2 str; N3 arr; N4 arr each; N5/N5b refused optional span; N6 span file; N7 span keys; N8 top string keys; N9 modules items; N10 codes; N11 refused decl; N12 typeSpans span; N13 errorDiagnostics code; N14 realm strings; N15 realm span; N16 module error wrapping; N17 top-level key list; N18 orphan file name; N19 program-index `&& !named.has`; N20 adapter listing), run against goldens.test.ts + golden-reader.test.ts + program.test.ts. All killed (M10 4 tests, M13 1 test) except N19: `f === PROGRAM_INDEX` without `!named.has(f)` is an EQUIVALENT mutant (a manifest naming the index file's module keeps the file named, so skipping it as an orphan changes nothing; the file is then decoded as a module either way).
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: this commit
- Deviations: `cpSync`/`copyFileSync` are not in the cli package's ambient `node:fs` declaration (`node-cli.d.ts`), so the test copies the flat golden directory with read/writeFileSync.
- Open: none
- Next: none

### 2026-10-05T04:15Z · rev-T-PIPE-10 · review → done (approved, merged)
- Round 2 against 4778c2a1 (rebased onto main 2e3562a4). Delta since the change request: `cli/test/golden-reader.test.ts` (4 refusal kinds, exact `${dir}/…` messages) and 17 decoder tests in `tsir/test/goldens.test.ts` asserting exact messages (not "throws") for every manifest-decoder check, the span in four places with 1.5 / "1" / null / NaN. No source change.
- Mutations, re-run by the reviewer on the new tests: M1-M13 all KILLED (M10, M13 now killed); own N1 (span column unchecked), N2 (span file), N3 (array check), N4 (record accepts arrays), N5 (refused optional span), N6 (codes items), N7 (realm id), N9 (prefix without slash), N10 (orphan inverted), N11 (path-mismatch message) KILLED; N8 (adapter swallows non-Golden errors) survived the two new files but KILLED by cli pipeline.test.ts (2 tests). N19 (program-index tolerance without `&& !named.has(f)`) survives and is equivalent: a program index the manifest names is not an orphan, so the extra clause changes nothing observable. 24 mutants, 0 non-equivalent survivors.
- Old-vs-new reader probe (round 1): 16 broken directories, 0 differences.
- Acceptance, real exit codes: vitest tsir+cli+3 translate tests 0 (41 files, 2143 tests); typecheck:packages 0; check-front-hygiene 0; check-plan 0; check-lean-seam 0; gen-tsir-goldens --check 0; gen-corpus-lean --check 0; one `goldenFileName` definition (tsir); no `node:` in goldens.ts; support/goldens.ts absent; scripts untouched.
- Full `pnpm check` once on the rebased tree: exit 0, 3 KNOWN-FAILURE lines (evaluate-decision.differential), load 11 at the end. baseline-only: yes. Flakes: none.
- Merged ff-only; TRACKER regenerated.
