---
id: T-RUN-11
title: "The DRT harness mutation check seeds post-state bugs: a mutant class for a dropped write-back, a stale throw-path post-state, swapped post-states and a short post list, over the backward functions of the corpus or, until it has any, a synthetic backward program"
phase: RUN
lane: drt
status: in-progress
owner: claude-impl-T-RUN-11
claimed_at: 2026-10-08T08:52Z
size: M
priority: normal
depends_on: [T-RUN-06, T-BLT-15]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "tests/drt-mutation-post-state.test.ts"
  - "packages/cli/test/fixtures/drt-post-state/**"
  - "packages/cli/test/support/drt-post-state-program.ts"
  - "packages/translate/test/oracle-post-state.test.ts"
  - "packages/translate/test/fixtures/backward/**"
  - "packages/cli/test/drt-post-state.test.ts"
  - "scripts/drt-mutation.d.mts"
  - "vitest.config.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-012]
evidence: []
ccr: null
decision: [D-06]
findings: [C06.11]
fulfils: []
relates: [T-RUN-06, T-RUN-07, T-OUT-03, T-P3-10, T-P0-48, T-P4-07]
---

# T-RUN-11 — A post-state mutant class in the DRT harness mutation check

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-RUN-06 implementer's and reviewer's follow-ups (merged on `main` @ 564fee63; handoff in `.tasks/epics/RUN/tasks/T-RUN-06-drt-post-state-channel.md`, Open (a) and (b); `[claude-gapfiller2]`). **Checked first:** `rg -n "post-state|okPost|throwPost|post/ok" scripts .tasks/epics/RUN/tasks .plan/phases/P4-validation` finds T-RUN-06 (done; the protocol; its seeded bugs live in its own end-to-end test `drt-post-state.test.ts`, which produces them by rewriting one generated line in a temp copy, and it lists `scripts/drt-mutation.mjs` under "Kept unchanged"), T-RUN-07 (regenerates `mutation.json`, which it also owns as stale since T-OUT-01), T-P4-07 (done; the script) and nothing that adds a class to the script. T-P3-10 (the `.plan` task about mutation outside the built-in table) does not admit mutated parameters; the committed corpus has no backward function until the front end does (T-P0-48 and the later front work), so a note in T-P3-10 would be a promise with no owner; the class is built now against a synthetic program instead. T-RUN-06's reviewer also left an untested line of the backward oracle entry (`reachesExternal`, survivor O3; "with T-P3-10 or T-RUN-07"): it is the same fixture area and the same harness evidence, so it is Deliverable 4 here rather than a fifth task.

## Goal
`node scripts/drt-mutation.mjs` seeds post-state bugs, one at a time, into a scratch copy of the Lean tree and requires the real `ts-lean drt` gate to detect each, the same way it does for the translator and model mutants (T-P4-07), so the harness mutation score (TSL-S3) covers the post-state channel T-RUN-06 added. Mutant classes:

- `post-ok-stale`: on the normal-completion path, one mutated parameter's post-state is its pre-state (the write-back dropped). Expected: a confirmed `post/ok` divergence.
- `post-throw-stale`: on the throw path, the post-state is the pre-state (ADR-EL-012: the partial mutation before a throw is part of the backward function). Expected: a confirmed `post/throw` divergence.
- `post-swapped`: two mutated parameters' post-states are exchanged. Expected: a confirmed post divergence naming the arguments.
- `post-short`: the post list has one entry fewer than the mutated parameters. Expected: a harness failure (never agreement); the check counts it as detected when the gate reports it, and the report says which kind.

Also: the oracle's `reachesExternal` answer for a backward function is pinned (Deliverable 4). The targets are every backward function the corpus has and, whenever the corpus has none (today), the synthetic backward program T-RUN-06 builds for its end-to-end test, copied into the scratch tree with its oracle. The class is generic: when the front end admits mutated parameters and the corpus gains backward functions, the same enumeration finds them with no further change.

## Why
- T-RUN-06 proves the post-state comparison with two seeded bugs in its own test. The mutation script is the project's measure of "the harness catches the bugs it exists to catch" (KPI TSL-S3, spec 009 §8.7); a new channel without a mutant class is a channel whose detection is asserted by one hand-written test, and a future refactor of `compare.ts`/`run.ts` that stops comparing one argument is caught only if that test happens to cover it.
- The script derives its mutants from the CURRENT generated corpus text (`lean/TsLeanCorpus/Apps`), so it follows regeneration. It cannot mutate what the corpus does not contain; with no backward function the class would silently be empty. A silent empty class is exactly the false green this task prevents: the script must say `post-*: 0 targets` loudly and fail the score when the synthetic program is missing.
- `.reports/tsl/drt/mutation.json` is stale since T-OUT-01 and T-RUN-07 regenerates it (about 6 hours at `--jobs 3`) after every corpus-changing epic. The new mutants change the report, so T-RUN-07 must run after this task, and the report's `corpus` hash must cover the synthetic program, or a change to it would not make the report stale. T-RUN-07 gains this task in `depends_on` in the same plan commit. T-RUN-06 deliberately left the report alone (its acceptance says "same counts as before").

## Findings addressed
- C06.11: closed.

## Decision
- **D-06 (verification).** The class lives in the existing script (one harness, one report schema `tsl-drt-mutation/0`, new mutant ids prefixed `post-`), not in a second script.
- **Targets and shared builder.** The synthetic backward program is built by one shared helper (`packages/cli/test/support/drt-post-state-program.ts`, extracted from T-RUN-06's test if it lives there; both the test and the script import it). The script never re-implements the TSIR.
- **Scratch only.** Mutants are applied to the scratch copy; the repository tree is never written (T-P4-07's rule). `lean/TsLean` is not rebuilt (its proofs are about the correct definitions); the post-state mutants edit the generated backward function or the generated oracle entry in the scratch `TsLeanCorpus` tree.
- **Equivalents.** A surviving post mutant is either an `EQUIVALENT` entry with the argument that no input distinguishes it (and a listed mutant that is killed is an error), or it counts against the score.

## Read first
- `scripts/drt-mutation.mjs`: the header, `corpusFiles`/`digest`, how a mutant is applied, built and run, `EQUIVALENT`, `--list`, `--only`, the report writer.
- T-RUN-06's task file and handoff: the oracle shapes `okPost`/`throwPost`, `observeBackward` in `lean/TsLean/Oracle.lean`, the fixture program and its two seeded bugs, where the program is built.
- `packages/translate/src/oracle.ts` (the generated entry for a backward declaration), `packages/drt/src/compare.ts` (`post/ok`, `post/throw`, the harness failure for a wrong post size).
- T-OUT-03 (backward mode emission: how the returned tuple of post-states is spelled in Lean, so the mutation sites are found by structure, not by name).

## Deliverables
1. `scripts/drt-mutation.mjs`: the four mutant kinds above, enumerated from the generated Lean of every backward declaration (corpus first, else the synthetic program); `--list` prints them; `--only post-` selects them; the report records for each mutant its kind, target declaration, status, and the first divergence (`post/ok`, `post/throw`, or the harness-failure message). `corpusFiles` (and so the report's `corpus` digest) includes the synthetic program's source files.
2. `packages/cli/test/support/drt-post-state-program.ts`: the shared builder (extracted from T-RUN-06's test; that test imports it from here), and `packages/cli/test/fixtures/drt-post-state/**` extended only if a mutant needs a function with two mutated parameters or a throw after a write (the four kinds need both: if T-RUN-06's fixture lacks them, add them and keep its two seeded-bug tests unchanged).
3. `tests/drt-mutation-post-state.test.ts` (pure, no Lean spawn): the enumerator finds exactly the expected sites in the generated Lean of the synthetic program (one per kind and target), finds none in a text without a backward function and the script then reports `0 targets` and a failing score (the loud empty class), and the mutated texts differ from the original at exactly the intended site.
4. **The `reachesExternal` pin (T-RUN-06 reviewer's survivor O3).** A backward fixture function whose call closure reaches an external, and a test in `oracle-post-state.test.ts` that the generated oracle entry for it answers `{"none":"external"}` (out of model, ADR-EL-014) rather than running; a mutant that drops the `reachesExternal` test of the backward entry is killed by it. Test-only; no source change.
5. The handoff records one real run: `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json`, with the per-mutant statuses.

## Interface
```text
node scripts/drt-mutation.mjs [--only post-] ...
  new mutant ids: post-ok-stale:<decl>, post-throw-stale:<decl>, post-swapped:<decl>, post-short:<decl>
  exit 0: score 100 % over every applicable non-equivalent mutant INCLUDING the post class; 1 otherwise; 2 usage/build/baseline error
  a post class with 0 targets: exit 1 with a message naming the class (never a silent pass)
```

## Instructions
1. T-RUN-06 is `done` (its program builder and oracle shapes are on `main`). Rebase; read its implementer entry for where the builder lives (`packages/cli/test/drt-post-state.test.ts` and `fixtures/drt-post-state/**`).
2. Write `tests/drt-mutation-post-state.test.ts` first (fails: no class). Extract the builder; implement the enumerator, then the build-and-run path for the class.
3. Run the real `--only post-` once (one heavy command at a time, PROTOCOL 14), then `node scripts/drt-mutation.mjs --list` to confirm the other classes are unchanged (their ids and counts equal the committed report's, apart from the added ones).
4. Do NOT regenerate `.reports/tsl/drt/mutation.json`: T-RUN-07 owns it, after every corpus-changing epic.

## Tests replaced (deleted / moved)
- **New at the interface:** `tests/drt-mutation-post-state.test.ts`; the shared builder.
- **Moved:** the program-building code of T-RUN-06's `drt-post-state.test.ts` into the shared helper (its assertions stay in place).
- **Deleted:** none. **Kept unchanged:** T-RUN-06's two seeded-bug tests, every existing mutant id and count, `scripts/drt-mutation.mjs --list` output for the old classes.

## Acceptance criteria
- [ ] `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts` exits 0.
- [ ] `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exits 0 with every `post-*` mutant killed (kind and first divergence recorded in the handoff), or a survivor is an `EQUIVALENT` entry with its argument.
- [ ] Mutation probes of the new code (recorded KILLED or SURVIVED with the killing test or run): (M1) the enumerator skips the throw path → KILLED by the enumeration test (no `post-throw-stale` site); (M2) `post-ok-stale` mutates a declaration that has no mutated parameter → KILLED by the site test; (M3) an empty class passes silently → KILLED by the `0 targets` test; (M4) the swap exchanges a parameter with itself (identity) → KILLED by the "mutated text differs" row; (M5) `corpusFiles` omits the synthetic program → KILLED by a digest test (changing the program's source changes the digest); (M6) `post-short` counted as agreement → KILLED by the real run (the harness-failure status is required); (M7) the `reachesExternal` test of the backward oracle entry deleted from `oracle.ts` → KILLED by the new `{"none":"external"}` row.
- [ ] The old classes' ids and counts are unchanged (`--list` diff against the committed report: only `post-*` ids added).
- [ ] `git diff --exit-code .reports/tsl/drt/mutation.json` is clean (T-RUN-07 regenerates it).
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **Never let the class be empty and green.** The first version of a corpus-driven enumerator passes when the corpus has no backward function; the loud `0 targets` exit and its test are the point.
- **Find sites by structure, not by names or line numbers.** T-OUT-03 owns the spelling of the returned post-states; a mutant keyed to a name breaks on the next regeneration (the script's other mutants already follow regeneration).
- **Do not rebuild `lean/TsLean`.** Edit only the scratch `TsLeanCorpus` copy.
- **One heavy command at a time** (PROTOCOL 14); do not kill other agents' processes.

## Out of scope
- Regenerating `.reports/tsl/drt/mutation.json` and its staleness gate (T-RUN-07).
- Admitting mutated parameters in the front end (T-P0-48, T-P3-10 and later front work).
- Changing the post-state protocol or comparison (T-RUN-06).

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
