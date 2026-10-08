---
id: T-RUN-12
title: "Close the T-RUN-11 gaps in the post-state mutant class: a `post-long` mutant, a spawn test for `main()`'s `0 targets` exit (also under `--list`) and the `error` status of a non-compiling post mutant, the corpus path run for real, and the per-class synthetic fallback decided"
phase: RUN
lane: drt
status: in-progress
owner: claude-run12-implementer
claimed_at: 2026-10-08T11:03:32Z
size: M
priority: normal
depends_on: [T-RUN-11]
human_gate: null
touches:
  - "scripts/drt-mutation.mjs"
  - "scripts/drt-mutation.d.mts"
  - "tests/drt-mutation-post-state.test.ts"
  - "packages/cli/test/support/drt-post-state-program.ts"
kpis: [TSL-S3]
adrs: [ADR-EL-014, ADR-EL-012]
evidence: []
ccr: null
decision: [D-06]
findings: [C06.12]
fulfils: []
relates: [T-RUN-06, T-RUN-07, T-RUN-11, T-OUT-03, T-P3-10, T-P0-48, T-P4-07]
---

# T-RUN-12 — Close the T-RUN-11 gaps in the post-state mutant class

> **Filed 2026-10-08 under PROTOCOL §6 step 5 / §6.5** from the T-RUN-11 reviewer's "Open" items 1 to 3 and the implementer's "Open / gaps" (merged on `main` @ e0481472; handoff in `.tasks/epics/RUN/tasks/T-RUN-11-post-state-mutant-class.md`; `[claude-gapfiller3]`). **Checked first:** `rg -n "post-long|0 targets|per-class|synthetic fallback|stillborn" .tasks/epics .plan/phases` finds only T-RUN-11 itself (the `0 targets` rule and its pure helper tests) and T-RUN-04's unrelated `stillborn` wording; T-RUN-07 regenerates `mutation.json` and owns its staleness gate, not the class; T-P3-10 / T-P0-48 (backward functions in the corpus) say nothing about the mutation script. No open task covers any of the four items, so one task. **Ordering:** T-RUN-07 (regenerates `.reports/tsl/drt/mutation.json`, `scripts/drt-mutation.mjs` in its `touches`) `depends_on` this task, so the report is regenerated once, after the class is final (a new `post-long` mutant changes it); the plan edit that adds the edge is in the filing commit.

## Goal
`node scripts/drt-mutation.mjs` measures the post-state channel completely and is itself tested where T-RUN-11 left it to hand checks:

1. **`post-long`**: a fifth mutant class, the oracle's `encPost` list gains one extra value (the mirror of `post-short`), expected to be detected as a harness failure naming the wrong size, never as agreement. A harness that took an extra post value for agreement (`compare.ts` checking `post.length >= mutated.length`) now fails the class. The reviewer proved the gap: with that mutation of `packages/drt/src/compare.ts` the T-RUN-11 run is 11/11 killed.
2. **`main()` is tested.** A spawn test runs the script as a process against a root with no backward function and no usable synthetic program (a stubbed empty program): `--list` and a run both exit 1 with `drt-mutation: post-X: 0 targets ...` for each empty class, before any build; and a post mutant whose edit does not compile is reported with status `error`, counted in the exit code (1), never `stillborn`. Today the pure helpers (`emptyPostClasses`, `emptyPostMessages`, `judgePost`) are tested, but `main()` and `runMutant`'s error path are only confirmed by hand (reviewer mutations m09, m10, m11 survived).
3. **The corpus path of the class runs for real.** Today only the pure enumerator and judge cover it, because the corpus has no backward function. A test builds a scratch repository root whose corpus (`lean/TsLeanCorpus/Apps/<M>.lean` + `Apps/<M>/Oracle.lean`) contains the synthetic backward program as an app, and runs the real `--only post-` against that root once: `postTargets` picks `program: "corpus"`, `runMutant` applies the multi-file edits, `judgePost` kills every mutant. This is the run the T-RUN-11 implementer left to "the first task that admits a mutated parameter"; it needs no front-end change, only a corpus-shaped root.
4. **The per-class synthetic fallback is decided, with the reason recorded in the script header and the handoff.** Today a class with no corpus target fails loudly (`0 targets`) even when the synthetic program has one, once the corpus has any backward function. Decide between (a) keep: the corpus is authoritative, an empty class in a non-empty corpus is a signal that the corpus lost a shape (a function that throws after a write) and must fail loudly; (b) fall back per class to the synthetic program for that class only, reported as `(synthetic)` in `--list` and in the report's `postState.targets`. Whichever is chosen, a test pins it with a corpus that has a backward function but no throwing one.

## Why
- **The class is the measure of the channel, so it must not have a blind direction.** `post-short` catches a harness that accepts a short post list; the symmetric `post-long` was not enumerated (T-RUN-11 reviewer's probe G: a long post list treated as agreement passes all 11 mutants).
- **A guard that is only confirmed by hand is not a guard.** The `0 targets` exit is the point of T-RUN-11's "never let the class be empty and green" pitfall, and the pure tests cannot see `main()`: the reviewer's mutants "`--list` ignores an empty class" and "the run ignores it" survived the pure file and were killed only by a manual run with a bogus class. The `error` status (deviation 4 of T-RUN-11: an enumeration defect must not remove a mutant silently) is likewise confirmed by one hand run.
- **An unexercised path rots.** The corpus path (oracle files read from `Apps/<M>/Oracle.lean`, multi-file edits through `runMutant`) is the one that will run when T-P3-10 gives the corpus a backward function; it should have run once before then.
- **The fallback question has a deadline.** It is cheap to decide now and expensive to discover when the corpus gains its first backward function and the class goes red for a reason nobody recorded.

## Findings addressed
- C06.12: closed in full.

## Decision
- **D-06 / ADR-EL-014** (the harness mutation score is KPI TSL-S3): no re-decision; this completes the class.
- **`post-long` expected kind:** a harness failure whose detail names the wrong size (`post-state of the wrong size: N declared-mutated parameter(s), the oracle answered M value(s)`, the same record as `post-short`); `judgePost` treats the two alike (KILLED only by a harness record, never by a divergence).
- **The test seam for `main()`:** a `--root <dir>` option (default: the repository root, as today), exit 2 on a root that is not a repository-shaped tree; it is the only change to the CLI surface. The test builds a temp root with no `Apps/` backward function and a program-source list that does not exist (or an empty one), runs `node scripts/drt-mutation.mjs --root <tmp> --list` and a run, and asserts the exit code and message. If the implementer finds a smaller seam (an exported `main(argv, io)`), take it and say so.
- **Fallback (4):** the implementer decides and records it; the default recommendation is (a), keep loud, because a corpus with backward functions but no throwing one is a corpus whose DRT coverage of the throw path is zero, and the class should say so rather than hide it behind a synthetic program. A different choice needs its reason in the handoff.

## Read first
- `scripts/drt-mutation.mjs`: `POST_OPS`, `POST_EXPECTED`, `enumeratePostState`, `postMutantTexts`, `shortEdits`, `emptyPostClasses`, `postTargets`, `judgePost`, `runMutant`, `runSynthetic`, `main`, `corpusFiles`.
- `tests/drt-mutation-post-state.test.ts` (the pure rows and the class's end-to-end rows, already in `SPAWNING_TESTS`) and `packages/cli/test/support/drt-post-state-program.ts` (the shared builder; `PROGRAM_SOURCES`).
- `packages/drt/src/compare.ts` (the wrong-size harness failure), `packages/translate/src/oracle.ts` (`encPost`).
- T-RUN-11's handoff (implementer "Open / gaps", reviewer "Open", probes G, m09, m10, m11).

## Deliverables
1. `scripts/drt-mutation.mjs` (+ `.d.mts`): `post-long:<module>#<decl>` enumerated next to `post-short` (a `longEdits` that appends one value to the oracle's `encPost` list of the declaration), added to `POST_OPS`, `POST_EXPECTED` (harness), `--list`, `--only post-`, the report's per-mutant `kind` / `killedBy`; the `0 targets` message for the class; `--root <dir>`.
2. Pure rows in `tests/drt-mutation-post-state.test.ts`: the enumerator finds one `post-long` per backward declaration and the edit differs from the original exactly at the `encPost` site; `judgePost` kills it only by a harness record; a divergence-only report is a survivor.
3. Spawn rows in the same file: `main()` against a temp root with no backward function: `--list` exit 1 and a run exit 1, each with the `0 targets` message naming every empty class and no build started (assert no `.lake` was created in the temp root); a post mutant whose edit does not compile (a corrupted edit injected through the existing seam of `runSynthetic` or a program with a type error in an edited line) has status `error` in the report and exit 1; the control (the real program, unmodified) exit 0.
4. The corpus-path run: a scratch root with the synthetic program as a corpus app; `--only post-` exits 0, every `post-*` mutant (now 15) killed, `postState.program === "corpus"`; and the fallback decision (4) pinned by a corpus with a backward function and no throwing one.
5. The handoff records one real run of each of the two new heavy tests (`--only post- --jobs 2` on the repository, and on the corpus-shaped root) with the per-mutant statuses.

## Interface
```text
node scripts/drt-mutation.mjs [--root <dir>] [--only post-] [--list] ...
  new mutant ids: post-long:<module>#<decl>
  --root <dir>: the repository root to read the corpus and program from (default: this repository)
  a post class with 0 targets: exit 1 before any build, also under --list (unchanged); the fallback rule is the one decided in the handoff
```

## Instructions
1. T-RUN-11 is `done`. Write the new test rows first: `post-long` rows fail (no class), the `main()` rows fail only after the seam is removed (they pass on a correct script; the control is that each of m09 and m10 below fails them).
2. Implement `post-long`, then the seam, then the corpus-shaped root; run the heavy tests one at a time (PROTOCOL 14).
3. Do NOT regenerate `.reports/tsl/drt/mutation.json` (T-RUN-07 owns it and runs after this task).

## Tests replaced (deleted / moved)
- **New at the interface:** the rows listed in Deliverables 2 to 4, in `tests/drt-mutation-post-state.test.ts`.
- **Deleted:** none. **Kept unchanged:** T-RUN-11's pure rows (the id lists they pin gain the `post-long` ids: updated, not deleted), T-RUN-06's seeded-bug tests, every old class id and count in `--list`.

## Acceptance criteria
- [ ] `pnpm exec vitest run tests/drt-mutation-post-state.test.ts tests/vitest-projects.test.ts packages/cli/test/drt-post-state.test.ts` exits 0.
- [ ] `node scripts/drt-mutation.mjs --only post- --jobs 2 --out .tmp/post.json` exits 0 with every `post-*` mutant killed (the 11 of T-RUN-11 plus one `post-long` per backward declaration), kinds recorded in the handoff; the old classes' ids and counts in `--list` are unchanged apart from the added `post-long` lines.
- [ ] Named mutation probes of the real harness, each run `--only post- --jobs 2`, files restored after each: (G) `packages/drt/src/compare.ts` treats an EXTRA post value as agreement → CAUGHT (`post-long` survives, exit 1; the T-RUN-11 run was 11/11 killed); (G2) a harness that ignores the post list entirely → CAUGHT.
- [ ] Mutation probes of the new code, recorded KILLED or SURVIVED with the killing test: (M1) `post-long` appends nothing → KILLED by the enumeration row; (M2) `post-long` judged by a divergence → KILLED by the judge row; (M3, was m09) `--list` ignores an empty class → KILLED by the `main()` `--list` row; (M4, was m10) the run ignores an empty class → KILLED by the `main()` run row; (M5, was m11) a non-compiling post mutant reported `stillborn` → KILLED by the `error` row; (M6) the corpus preferred never (`postTargets` always synthetic) → KILLED by the corpus-root run (`program: "corpus"`); (M7) `--root` ignored (always the repository) → KILLED by the `main()` rows; (M8) the fallback rule inverted → KILLED by the pinning row of Deliverable 4. Each KILLED claim names the run that fails.
- [ ] `git diff --exit-code .reports/tsl/drt/mutation.json` is clean (T-RUN-07 regenerates it).
- [ ] `pnpm check` exits 0
- [ ] `node scripts/check-plan.mjs` exits 0

## Pitfalls
- **A `main()` test must not build.** The `0 targets` exit happens before any build; assert that (no `.lake` in the temp root, a short wall-clock bound is not a proof), or the test hides a regression that moves the check after the build.
- **Do not weaken `0 targets`.** If the fallback decision is (b), the synthetic program stands in for ONE class only and is reported as such; an empty class with no synthetic target either still exits 1.
- **Sites by structure, not names or line numbers** (T-RUN-11's rule): `post-long` finds the `encPost` site by the same parse as `post-short`.
- **Do not rebuild `lean/TsLean`;** edit only scratch trees. One heavy command at a time.

## Out of scope
- Regenerating `.reports/tsl/drt/mutation.json` and its staleness gate (T-RUN-07).
- Admitting mutated parameters in the front end, or a real backward function in the corpus (T-P0-48, T-P3-10).
- Any change to the post-state protocol or `compare.ts` (T-RUN-06); `compare.ts` is mutated in probes and restored, never committed.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
