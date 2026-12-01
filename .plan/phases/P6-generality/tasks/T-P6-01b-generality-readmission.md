---
id: T-P6-01b
title: "Re-admit the generality corpus under D-13: vendor what the rule selects (expected @std/semver@f834d02 and @formkit/tempo@e80e7f2), record each library's D-13 gate config, keep zod unchanged"
phase: P6
lane: process
status: done
owner: wf18-impl-T-P6-01b
claimed_at: 2026-12-01T04:34:38Z
size: M
priority: critical-path
depends_on: [T-P6-01]
human_gate: H-14
touches:
  - "fixtures/generality/**"
  - "scripts/fetch-generality.sh"
  - "THIRD_PARTY_NOTICES.md"
  - "fixtures/README.md"
kpis: [TSL-C3]
adrs: [ADR-EL-006]
evidence: []
---

# T-P6-01b — Re-admit the generality corpus under D-13

> **Status:** `todo` · **Size:** M · **Lane:** process · **Priority:** critical-path · Human gate: **H-14** (Resolved 2026-12-01; the owner accepts the MIT licences of denoland/std and formkit/tempo)
> **Depends on:** [T-P6-01](T-P6-01-generality-select.md)
> **Filed by:** wf17-plan-H14 (H-14 plan change 9). T-P6-01 is `done`, so the re-admission is a new task rather than a reopened one.
> **Unblocks:** [T-P6-28](T-P6-28-extract-crash-freedom.md), [T-P6-29](T-P6-29-census-controls-and-type-input.md), [T-P6-32](T-P6-32-date-intl-model.md), [T-P6-03a](T-P6-03a-generality-proofs-a.md), [T-P6-03b](T-P6-03b-generality-proofs-b.md), [T-P6-03c](T-P6-03c-generality-proofs-c.md), [T-P6-EXIT](T-P6-EXIT-p6-exit.md)

## Goal

The generality corpus is the one [D-13](../../../../.tasks/decisions/D-13-generality-corpus-readmission.md) selects, applied mechanically: one library per H-4 kind, each vendored at a pinned commit under `fixtures/generality/<name>@<sha>/` with a `tsconfig.ts-lean.json` equal to its D-13 gate config, and `tsc --noEmit` exiting 0 under it with no source edit. luxon@4262a38 and compare-versions@497a7e0 stay vendored (they become the census `controls`, T-P6-29).

## Why

H-14 (owner, 2026-12-01): T-P6-01's two deviations are corrected under criteria that predate the measurement. The selection is **confirmed by this task applying the rule**, not by the panel's expectation.

## Read first

- D-13 (all of it: criteria C1-C7, §2 line count, §3 gate config, §4 tie-break, §5 candidate log, §6 pre-registered properties)
- `scripts/fetch-generality.sh` (per-library pinned SHA, tarball sha256, `--verify`), the T-P6-01 handoff (naming, `tsconfig.ts-lean.json` beside the upstream config)

## Deliverables

- expected: `fixtures/generality/std-semver@f834d02/` (the `semver/` subtree of `denoland/std@f834d0223364361169314833e3c7a8f62ce11d58`, with a checksum of the subtree since the tarball is the whole monorepo; `tsconfig.ts-lean.json`: strict family on, `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` on, `nodenext`, `allowImportingTsExtensions`) and `fixtures/generality/tempo@e80e7f2/` (`formkit/tempo@e80e7f2d65cf429a086ee8fe9c1adb07b81c9917`, `src/` with its `__tests__`; `tsconfig.ts-lean.json`: strict family on, both flags off, `moduleResolution: bundler`), or whatever D-13 selects instead
- zod@ca42965: source unchanged; its `tsconfig.ts-lean.json` checked against D-13 §3 (both flags off) and the result recorded
- `scripts/fetch-generality.sh` pins and sha256 values, `--verify` covering the new trees
- `THIRD_PARTY_NOTICES.md` MIT entries for denoland/std and formkit/tempo; `fixtures/README.md` provenance rows (born: T-P6-01b; D-13)

## Instructions

1. Apply D-13 to the candidate log in order, per kind: C1-C7, then §3, then §4 if two candidates remain. Re-measure on the trees you fetch (line count by §2, licence, imports, `tsc` exit with and without the two flags) and put the table in the handoff. Your numbers are the record.
2. If @std/semver counts under 2,000 lines by §2, or any expected pick fails a criterion, apply the rule to the next candidate and record it; if no candidate of a kind passes, stop and report to the owner (a widening of the 2-10 kLOC window is an owner fallback, D-13).
3. Do not run `ts-lean extract`, `verify` or the census on the new trees in this task: D-13 forbids scoring before T-P6-26 and T-P6-27 land; the census is T-P6-29.
4. Do not edit any vendored source; no provenance patch (D-13 C6).

## Acceptance criteria

- [x] `sh scripts/fetch-generality.sh --verify` → exit 0 for every library
- [x] each admitted library passes `node_modules/.bin/tsc -p fixtures/generality/<lib>/tsconfig.ts-lean.json --noEmit` → exit 0, and its config matches D-13 §3 (the two flags on exactly when `tsc` exits 0 with them on)
- [x] the handoff carries the D-13 table re-measured on the fetched trees, the selection, and the tie-break figures if one was needed
- [x] THIRD_PARTY_NOTICES and fixtures/README rows are present for each new tree
- [x] `pnpm check` exits 0 on the branch (reviewer, §9 step 5; the diff touches `scripts/**`, so the implementer runs it once too, §7 exception (a)), and PROTOCOL §7 Definition of Done is satisfied

## Pitfalls

- Never pick a library yourself (§11 rule 2): apply D-13. If the rule and the expectation disagree, the rule wins and the handoff says so.
- `denoland/std` is a monorepo: vendor only `semver/` (with the root `LICENSE`), and make `--verify` compare only that subtree.

## Out of scope

- The census (T-P6-29); properties (T-P6-03a/b/c); removing luxon or compare-versions (they stay as controls)

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-01T05:20Z · wf18-impl-T-P6-01b · in-progress → review
- Did: applied D-13 mechanically and vendored what it selects, which is the expected pick: `fixtures/generality/std-semver@f834d02/` (`semver/` subtree + root `LICENSE` of `denoland/std@f834d0223364361169314833e3c7a8f62ce11d58`, @std/semver 1.0.8, 29 non-test `.ts` + 24 upstream `*_test.ts`) and `fixtures/generality/tempo@e80e7f2/` (`formkit/tempo@e80e7f2d65cf429a086ee8fe9c1adb07b81c9917`, @formkit/tempo 1.6.0: `src/` with its 70 `__tests__/*.spec.ts`, `LICENSE`, `README.md`, `package.json`, upstream `tsconfig.json`), each with a `tsconfig.ts-lean.json` equal to its D-13 §3 gate config. `scripts/fetch-generality.sh`: entry format gains a kept-tree checksum field (`tree_sum`: sha256 of the sorted `<sha256>  <path>` list of every kept file); a single-library repo is pinned by tarball sha256 as before, the monorepo entry (std-semver) by the kept-tree sha256 `66f7d1b0…6eb6` (Deliverables: "a checksum of the subtree since the tarball is the whole monorepo"; the tarball sha256 observed at vendoring, `a6734304…1d6e`, is recorded in a comment, not pinned); an entry pinning neither is refused; `--verify` covers all five trees (it diffs only the kept subtree). THIRD_PARTY_NOTICES.md: MIT entries for denoland/std and formkit/tempo (verbatim upstream LICENSE text). fixtures/README.md 1.26: change-history row + two provenance rows (born T-P6-01b; D-13). zod@ca42965, luxon@4262a38, compare-versions@497a7e0: untouched (verify: byte-identical to upstream).
- D-13 table, re-measured on the fetched trees (line count by the §2 `find … | xargs -0 cat | wc -l` command; `tsc` = `node_modules/.bin/tsc` 7.0.2 `-p <config> --noEmit`; "+2 flags" = the gate config with `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` both on):

  | Library (pin) | Kind | Licence | §2 lines | C4/C5 imports of non-test sources | tsc strict | tsc +2 flags | Gate config (`tsconfig.ts-lean.json`) | C7 | Verdict |
  |---|---|---|---|---|---|---|---|---|---|
  | @std/semver (`denoland/std@f834d02`, `semver/`) | semver | MIT (root LICENSE, Deno authors) | 2,231 | only `./*.ts` relative imports; every `@std/assert`/`@std/semver` specifier is in a `*_test.ts` or a JSDoc ` * ` example line (0 outside comments); no DOM/IO globals | exit 0 | exit 0 | strict + both flags **on**; `nodenext`, `allowImportingTsExtensions`, `target esnext`, `types: []`, `noEmit`; include `semver/**/*.ts`, exclude `semver/**/*_test.ts` | 24 `*_test.ts` | **admitted** |
  | @formkit/tempo (`formkit/tempo@e80e7f2`) | date | MIT (FormKit Inc.) | 3,424 | only relative extensionless imports (`./types`, `./date`, `./common`…); 0 non-relative specifiers; `Date`/`Intl` only; no DOM/IO globals | exit 0 | exit 1 (24: 15 TS2345, 5 TS18048, 2 TS2532, 2 TS2322) | strict, both flags **off** (explicit `false`); `module esnext` + `moduleResolution bundler` (extensionless imports), `target esnext`, `types: []`, `noEmit`; include `src/**/*.ts`, exclude `src/__tests__/**` | 70 `__tests__/*.spec.ts` | **admitted** |
  | zod (`colinhacks/zod@ca42965`) | validation | MIT | (6,338 in D-13 §5; not re-selected) | unchanged | exit 0 | exit 1 (87: 60 TS2379, 15 TS2375, 9 TS2538, 2 TS18048, 1 TS2322) | existing config: strict, both flags off (implicit), `nodenext` — **matches D-13 §3, left unchanged** | upstream tests | **stays** |

  Failing candidates re-checked where cheap (they decide that no tie-break is needed): compare-versions 245 lines (fails C3), @std/datetime 1,412 lines from the same std tarball (fails C3), ts-luxon@0f55539 (panel scratch clone, read-only) 9,715 lines and `tsc` strict exit 1 with 123 errors (fails C6), @internationalized/date (panel scratch tree) 4,376 lines and `tsc` strict exit 1 with 6 TS7053 (fails C6). Not re-measured (failure is not a measurement): luxon and npm/semver (JavaScript; npm/semver ISC), temporal-polyfill (11,796 > 10 kLOC per D-13 §5). All figures equal D-13 §5.
- Selection: semver kind → @std/semver (only candidate meeting C1-C7); date kind → @formkit/tempo (only candidate meeting C1-C7); validation kind → zod stays. The rule and the expectation agree. **No tie-break was needed** (no kind had two compliant candidates), so no npm download figures were used.
- Acceptance:
  - `sh scripts/fetch-generality.sh --verify` → exit 0; all five trees "matches the committed tree", `fetch-generality: OK`
  - `node_modules/.bin/tsc -p fixtures/generality/<lib>/tsconfig.ts-lean.json --noEmit` → exit 0 for std-semver@f834d02, tempo@e80e7f2, zod@ca42965 (and compare-versions, luxon); configs match D-13 §3 per the table (flags on exactly for std-semver, where `tsc` exits 0 with them on)
  - D-13 table, selection, tie-break: above (none needed)
  - THIRD_PARTY_NOTICES.md `## @std/semver (denoland/std)` and `## @formkit/tempo`; fixtures/README.md rows `generality/std-semver@f834d02/`, `generality/tempo@e80e7f2/` + revision 1.26
  - `pnpm check` exits 0: **deferred to §9 step 5** (reviewer). Under §7 exception (a) (diff touches `scripts/**`) the implementer ran it once, detached, on HEAD 361c2084: `pnpm check` → exit 0, `run-check: all steps passed`; vitest 3 failed | 12363 passed (12366), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests.
- Cheap gates: `pnpm typecheck:packages` → exit 0; `node scripts/check-front-hygiene.mjs` → exit 0 (`front hygiene: ok`); `node scripts/check-plan.mjs` → exit 0 (573 tasks valid, 1 warning: stale tracker, expected on a branch); `npx vitest run tests/census-generality.test.ts` → 23 passed; `node scripts/check-fixture-types.mjs` → baseline matches. No generator output can change (no TSIR/Lean/digest input touched).
- Pre-review gate: no `packages/<pkg>/` in the diff, so no package suite; no check-step reads the changed inputs (`fixtures/tsconfig.json` includes only `apps/**`; vitest includes only `tests/`, `features/`, `packages/*/test/`, so the vendored `*_test.ts`/`*.spec.ts` are not collected); the generality census is not a check-step.
- Tree: 06f944245097a89b89b6ba6a791b6a5dea528db3 at 361c2084 (before this handoff commit); base b1b736b8 (main has since moved to 1f883db5, a PROTOCOL.md-only plan commit).
- Baseline-only: yes
- Probes (implementer mutations, each on a scratch copy of the script):
  - kept-tree pin altered (`66f7…` → `00f7…`) → `--verify` exit 1 "KEPT-TREE CHECKSUM MISMATCH for std-semver@f834d02"
  - kept-tree guard removed (`if false`) → survives `--verify` (its `diff -r` still matches, the guard is redundant there) but is killed in fetch mode: with the kept items drifted (`semver LICENSE README.md`), guard present → exit 1 KEPT-TREE MISMATCH, guard removed → exit 0 and the drifted tree lands. Killing test: fetch-mode drift probe.
  - `"-"` skip inverted (`!=` → `=`) → `--verify` exit 1 (compare-versions tree checksum checked against `-`)
  - std entry with both checksums `-` → exit 1 "pins no checksum"; that guard removed → fetch-mode exit 0 with an unpinned tree. Killing test: the no-checksum probe.
  - tempo tarball pin altered → `--verify` exit 1 "CHECKSUM MISMATCH for tempo@e80e7f2"
  - one line appended to `std-semver@f834d02/semver/compare.ts` → `--verify` exit 1 "DIFFERS from the committed tree" (restored with `git checkout`)
  - gate-config flags: tempo with both flags on → `tsc` exit 1 (24 errors); std-semver with them on → exit 0 (so "on" is the D-13 §3 result).
  - Survivors: none after the fetch-mode probes. No vitest test was added: the script is network-bound and §11 rule 5 forbids network-dependent tests; the probes above are its evidence.
- Regenerated artifacts: unchanged (none listed or touched).
- Flakes: none (full check passed first time; load 16-20 during the run).
- Evidence: commits ca32b781, 361c2084; fetched tarballs and tsc outputs in the worktree's `.tmp/` (scratch).
- Deviations:
  1. std-semver is pinned by the kept-tree checksum instead of the tarball checksum (the tarball sha256 is recorded in a comment). Reason: the Deliverables ask for "a checksum of the subtree since the tarball is the whole monorepo"; pinning both would make the subtree check dead code (a matching tarball implies a matching subtree), and the subtree pin keeps the entry valid if GitHub regenerates the monorepo archive. Commit SHA + subtree sha256 is a full content pin of what is vendored.
  2. tempo's gate config sets the two flags to explicit `false` (zod's keeps them implicit and is unchanged): equivalent to the defaults, written so the D-13 §3 outcome is visible in the file.
- Open: `node scripts/tsl-census.mjs --corpus generality --check` will now report the committed generality census stale (it discovers every `fixtures/generality/*/tsconfig.ts-lean.json`); it is not a `pnpm check` step, and per Instructions 3 / D-13 no census or `ts-lean extract` was run on the new trees here: T-P6-29 regenerates it (with the `controls` group). The tempo upstream `tsconfig.json` (`lib: [es2019, dom]`, `types: [node]`) is vendored as upstream content only; the gate config does not use it.
- Next: T-P6-28/T-P6-29/T-P6-32/T-P6-03a/b/c can rely on the pins above; T-P6-03a's sources are under `std-semver@f834d02/semver/`, T-P6-03b's under `tempo@e80e7f2/src/`.

### 2026-12-01T06:10Z · wf18-rev-T-P6-01b · review → in-progress (changes requested)
- Reviewed: branch at b2a146d4 (base b1b736b8), §9 steps 1-4. Tracker diff empty (`git diff --name-only main...HEAD -- .plan/TRACKER.md .tasks/TRACKER.md` → nothing). Files changed are within `touches` + the task file. No vendored source differs from upstream.
- Reproduced (my own runs, not the implementer's log):
  - `sh scripts/fetch-generality.sh --verify` → exit 0, all five trees "matches the committed tree", `fetch-generality: OK`.
  - `node_modules/.bin/tsc -p fixtures/generality/<lib>/tsconfig.ts-lean.json --noEmit` → exit 0 for std-semver@f834d02, tempo@e80e7f2, zod@ca42965, compare-versions@497a7e0, luxon@4262a38.
  - D-13 §3 two-flag switch (a config extending each gate config with both flags true / false): std-semver 0 / 0 errors → flags on (matches its config); tempo 24 / 0 → off (matches); zod 87 / 0 → off (matches, unchanged).
  - D-13 §2 line count (the exact `find … | xargs -0 cat | wc -l`): `semver/` 2,231; tempo `src/` 3,424. Equal to D-13 §5.
  - C4/C5: no non-relative specifier on a non-comment line of any non-test source of either tree (every `@std/*` hit in a non-`_test.ts` file is a ` * ` JSDoc line); no `window|document|navigator|process|Deno|fetch|require` on a code line; both trees still type-check with `lib: ["esnext"]` (no DOM lib) → exit 0, so C4 holds beyond inspection. LICENSE files are MIT and match THIRD_PARTY_NOTICES verbatim.
  - The kept-tree pin recomputed from the committed tree (`find semver LICENSE -type f | LC_ALL=C sort | shasum …`) = `66f7d1b0…6eb6`, the pinned value.
- Reviewer probes (scratch copies of the script, ROOT pointed at this worktree, one entry each): (P1) std kept items reduced to `semver` with the same pin → exit 1 KEPT-TREE CHECKSUM MISMATCH; (P3) tempo pinned only by a wrong kept-tree sum → exit 1 KEPT-TREE MISMATCH (tree pin also works for a single-repo entry); (P4) entry with `-|-` → exit 1 "pins no checksum"; (P5) kept-tree guard inverted, fetch mode into a scratch DEST with a wrong pin → original exit 1 and nothing lands, mutant exit 0 and the tree lands (killed; in `--verify` mode the guard is redundant with `diff -r`, as the implementer stated). Survivors: none.
- Cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (573 tasks valid, stale-tracker warning expected on a branch); `npx vitest run tests/census-generality.test.ts` → 23 passed; `node scripts/check-fixture-types.mjs` → baseline matches. No check-step reads `fixtures/generality` (grep of `scripts/check-steps/`), so the stale generality census is not a `pnpm check` concern (T-P6-29).
- Deviations judged: (1) std-semver pinned by the kept-tree sha256 only — accepted: the Deliverables ask for "a checksum of the subtree", the commit SHA + subtree sum fully pins what is vendored, and P1/P5 show the pin is enforced in both modes. (2) tempo's explicit `false` flags — accepted, equivalent to the defaults and D-13 §3-compliant.
- Findings (changes requested; both are provenance text that contradicts the script, i.e. deviation 1 is not reflected in the records):
  - [ ] `THIRD_PARTY_NOTICES.md` line 5: "Each tree is pinned by commit SHA and tarball checksum in `scripts/fetch-generality.sh`" — false for std-semver@f834d02, which is pinned by commit SHA + kept-tree sha256 and whose tarball checksum is NOT checked. The sentence was edited in this diff, so fix it here: e.g. "pinned by commit SHA and a content checksum (the tarball sha256, or for the denoland/std monorepo subtree the kept-tree sha256)".
  - [ ] `fixtures/README.md` 1.26 Change History row: "`generality/std-semver@f834d02/` (… pinned by tarball and kept-tree sha256)" — false; the script pins only the kept-tree sha256 (the tarball sha256 is a comment, not a check, per deviation 1). Reword to "pinned by commit SHA and kept-tree sha256 (the tarball is the whole monorepo)".
- Next review: steps 1-4 on the new diff (text-only fix: the two lines above, `--verify` re-run not needed unless the script changes), then rebase + R4 (no regenerated artifacts listed) + one full `pnpm check`. Not run in this round (bounce before step 5).

### 2026-12-01T06:40Z · wf18-impl-T-P6-01b · in-progress → review
- Did (review findings of wf18-rev-T-P6-01b, text-only; `scripts/fetch-generality.sh` unchanged):
  - [x] `THIRD_PARTY_NOTICES.md` header: "pinned by commit SHA and tarball checksum" → "pinned by commit SHA and a content checksum (the tarball sha256, or the kept-tree sha256 for the denoland/std monorepo subtree)".
  - [x] `fixtures/README.md` Change History 1.26: "pinned by tarball and kept-tree sha256" → "pinned by commit SHA and kept-tree sha256 (the tarball is the whole monorepo)". The std-semver provenance row (line 58) names no checksum and needed no change; `grep -n "tarball checksum\|tarball and kept" THIRD_PARTY_NOTICES.md fixtures/README.md` → no match.
- Gates (this round, load 11-14):
  - `pnpm typecheck:packages` → exit 0
  - `node scripts/check-front-hygiene.mjs` → exit 0, `front hygiene: ok`
  - `node scripts/check-plan.mjs` → exit 0, 573 tasks valid (stale-tracker warning, expected on a branch)
  - `bash scripts/fetch-generality.sh --verify` → exit 0, every tree "matches the committed tree", `fetch-generality: OK`
  - check-step `73-assumptions` (reads `fixtures/README.md` deviation rows; run as a module) → exit 0, `50 modules, 346 assumptions, 0 undeclared`
  - No package touched, so no package vitest suite applies; no test reads `THIRD_PARTY_NOTICES.md` or the Change History cell.
- Mutations: none (no guard, branch, refusal or fallback added in this round; prior round's list stands).
- `pnpm check` exits 0: deferred to §9 step 5.
- Files changed vs main: within `touches` + the task file (`git diff --name-only main...HEAD`).

### 2026-12-01T08:05Z · wf18-rev-T-P6-01b · review → done (approved)
- Reviewed: round 2 (fix commit 21f5210d, text-only), §9 steps 1-5 from the worktree.
- Step 1: `git diff 664d4a41..21f5210d` touches only `THIRD_PARTY_NOTICES.md` (header), `fixtures/README.md` (1.26 row) and the task file; `scripts/fetch-generality.sh` and `fixtures/generality/**` unchanged since round 1 (`git diff --quiet` → 0). Both findings fixed and now match the script (std entry: tarball field `-`, kept-tree sum `66f7d1b0…6eb6`; tempo: tarball sha256, tree `-`). Tracker diff vs main empty; files changed vs main within `touches` + the task file. Deviations 1 and 2 stand as accepted in round 1; the provenance text now states deviation 1.
- Step 2 (my runs): `sh scripts/fetch-generality.sh --verify` → exit 0, `fetch-generality: OK`, all five trees match; `node_modules/.bin/tsc -p fixtures/generality/<lib>/tsconfig.ts-lean.json --noEmit` → exit 0 for compare-versions, luxon, std-semver, tempo, zod. D-13 table/selection and notices rows re-checked in round 1, unchanged since.
- Step 3 probe: scratch copy of the script (ROOT = this worktree) with the std kept-tree pin altered `66f7…` → `00f7…` → `--verify` exit 1 "KEPT-TREE CHECKSUM MISMATCH for std-semver@f834d02" (killed). No new guard in this round; round-1 probes P1/P3/P4/P5 stand (no survivors).
- Step 4 cheap gates: `pnpm typecheck:packages` → 0; `node scripts/check-front-hygiene.mjs` → `front hygiene: ok`; `node scripts/check-plan.mjs` → exit 0 (stale-tracker warning, expected on a branch); check-step `73-assumptions` → exit 0 (`50 modules, 346 assumptions, 0 undeclared`); `npx vitest run tests/census-generality.test.ts` → 23 passed.
- Step 5: rebased onto main aabe7aa1-era tip; R4: no regenerated artifacts listed or touched. `pnpm check` (detached, HEAD aa4b2489) → exit 0, `run-check: all steps passed`; vitest 3 failed | 12371 passed (12374), the 3 failures are the KNOWN-FAILURE `evaluate-decision.differential` tests. Load 9-48 during the run; no flakes.
- Main moved after the run (69827932: T-P6-26 merge touching `packages/front/**`, `spec/**`, plus plan commits). Rebased again (HEAD ceff401d) and re-ran what those commits can affect: `pnpm typecheck:packages` → 0; `npx vitest run packages/front` → 97 files, 7202 passed; `node scripts/check-plan.mjs` → exit 0 (575 tasks valid); `node scripts/check-front-hygiene.mjs` → ok; `npx vitest run tests/census-generality.test.ts` → 23 passed. The new commits share no package with this task (no `packages/` in this diff), so no second full run.
- Baseline-only: yes
- Outcome: approved; merge by `--ff-only` from the primary checkout.
