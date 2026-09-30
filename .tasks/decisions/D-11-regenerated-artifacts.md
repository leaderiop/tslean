---
id: D-11
title: "How do regenerated artifacts take part in the shared-file ordering rule (D-01 V8), and which tasks must regenerate the corpus report digest?"
status: decided
decided_by: claude-decider-d11
date: 2026-10-01
epics: [TRK, BUG, FLOW, BLT, VAL, CHK, SRC, CLAIM]
adrs: [ADR-EL-004, ADR-EL-013]
reopens: ["D-01 §2 V8/V9/V10: regenerated artifacts are no longer shared files for ordering (append-only files already were not)"]
human_gate: null
---

# D-11 — Regenerated artifacts are a class of their own

## Question

D-01 V8 requires any two open `.tasks` tasks whose `touches` overlap to be ordered by `depends_on`. It exempts only the PROTOCOL §8 append-only files. Several committed files are not hand-written. They are deterministic outputs of in-repo generators over committed inputs:

| Artifact | Generator | Gate that fails when it is stale |
|---|---|---|
| `packages/cli/test/golden/corpus.report.digest.json` | `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` | `packages/cli/test/verify.test.ts:67-89` (run by `pnpm check` through `vitest run`) |
| `fixtures/golden/tsir/**` | `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` | check-step `72-tsir-goldens` (`--check`) |
| `lean/TsLeanCorpus/**`, `lean/TsLeanCorpus.lean` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps `74-corpus-lean`, `77-regeneration` (`--check`) |
| `.plan/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step `10-plan-lint` (after T-TRK-01) |
| `.tasks/TRACKER.md` | `node .tasks/tracker.mjs --write` | `node .tasks/tracker.mjs` (after T-TRK-01: check-step `10-plan-lint`) |

The digest is a problem because of what it contains:
- the sha256 and size of the whole ~1.1 MB verify report, which restates the corpus, its goldens and the proofs;
- in readable form, the claims: `verdict`, `steps`, `summary`, `register`, and 586 theorem statuses (`verify.test.ts:10-22`).

It must therefore be regenerated whenever the corpus, its goldens, the proofs, the assumption register or the report format change. At least 27 open tasks feed it: every task that lists `fixtures/golden/tsir/**` or `lean/TsLeanCorpus/**`, or edits `verify.ts`, `pipeline/**`, `claims.ts`, `introspect.ts`, `kernel-audit.ts`, `corpus.ts` or `tsir/src/schema.ts`. Under V8, listing the digest in all of them forces a total order over those 27 tasks. The same holds for the TSIR goldens (9 tasks) and the Lean corpus (6 tasks).

## Constraints

- **PROTOCOL §7 DoD:** `pnpm check` passes on the branch, and generated outputs are byte-deterministic ("re-running the task's generator twice produces byte-identical files").
- **PROTOCOL §9:** the reviewer rebases onto `main`, re-runs `pnpm check`, then merges. `main` must stay green.
- **PROTOCOL §8:** append-only files are exempt from §3.4 overlap and are merged by rebasing. This is the precedent for a file class that needs no ordering.
- **ADR-EL-013:** generated Lean files are separate from hand-written ones, and regeneration never overwrites a hand-written file. Proofs (`proof/TsLeanProofs/**`) and hand-written external contracts are **not** generated and are never in this class.
- **ADR-EL-004:** TSIR goldens are canonical, content-hashed JSON; `--check` recomputes them byte for byte.
- **Soundness:** the digest's claims part (theorem statuses, verdict, steps, summary, register) is evidence. A change to it must be reviewed and justified, never absorbed silently by regeneration.
- **Measured today** (tracker on `main` + D-10 graph + the planner's cross-epic edges): the critical path is 41.5 agent-days, out of 139 in total.

## Options considered

### Option A: keep V8 strict

Every task that changes an input of an artifact lists the artifact, and V8 forces the ordering edges.

- **Cost.**
  - The 27 digest-feeding tasks become one chain.
  - Their weights alone sum to **66 agent-days**, a lower bound on the critical path against 41.5 today (+59 %), before adding each task's own predecessors.
  - Front-end tasks (FLOW-04, FLOW-11, BUG-05, SRC-04) would be chained behind translator and CLI tasks (VAL-05, PIPE-04, CLAIM-02) they share no code with.
- **Safety gained: none.**
  - A merge conflict in a generated file carries no information; the resolution is always "re-run the generator".
  - The ordering does not make the second task's regenerated output more correct than a regeneration after rebase would.
- **Depth:** the ordering encodes a fact about the generator (its output is a function of its inputs) as hundreds of manual edges, with no locality.

### Option B: a regenerated-artifact class (chosen)

This mirrors the append-only exemption. The class is a closed list of globs, each with its generator and its staleness gate.

- **Exemptions:**
  - excluded from V8 (static serialization), V9 (active overlap warning), V10 (in-flight `.plan` overlap) and the "eligible now" overlap test;
  - still listed in `touches` for visibility.
- **Merge rule:** the reviewer, after the PROTOCOL §9 rebase, re-runs the generators in dependency order (TSIR goldens → Lean corpus → digest), commits the result, and runs `pnpm check`.
- **Semantic review duty:** the diff of each regenerated artifact against `main` after rebase-and-regenerate is this task's own effect, and must match what the handoff declares.
- **Cost:** a tracker list plus a PROTOCOL §8 row.
- **Critical path:** unchanged at 41.5; no edges are added.

### Option C: one owner per artifact

A single `T-TRK-REGEN` task, or the merge commit on `main`, regenerates every artifact. Tasks leave the artifacts stale.

- **Rejected.** It breaks PROTOCOL §7: `pnpm check` must pass on the task branch, and a stale digest fails `verify.test.ts`.
- It also hides each task's effect on the claims. The digest diff of a merged batch cannot be attributed to a task.

### Option D: exempt only the digest

Keep V8 for the TSIR goldens and the Lean corpus.

- The TSIR and Lean chains exist today, and the tracker passes with them. But they order front-end tasks behind each other for no semantic reason (for example BUG-05 and FLOW-04 against BLT-03, BLT-05 and CHK-06).
- The artifacts have exactly the digest's properties: deterministic, in-repo generator, a `--check` gate.
- Treating like things alike is the deeper rule.
- **Rejected** in favour of B. Its one difference, a cheaper TSIR/Lean review, is covered by B's review duty.

## Decision

**Option B.** A file is a **regenerated artifact** if and only if all of the following hold:
1. It is a pure, deterministic function of committed inputs.
2. It is produced by a generator in this repository that runs offline, needs no external checkout, and finishes within `pnpm check`'s budget.
3. A gate inside `pnpm check` fails when it is stale.

The class is closed. Adding to it requires a superseding decision. It holds exactly:

| Glob | Generator (run from the repository root) | Staleness gate |
|---|---|---|
| `fixtures/golden/tsir/**` | `node --experimental-strip-types scripts/gen-tsir-goldens.mjs` | check-step 72 |
| `lean/TsLeanCorpus/**` | `node --experimental-strip-types scripts/gen-corpus-lean.mjs` | check-steps 74, 77 |
| `lean/TsLeanCorpus.lean` | same as above | same |
| `packages/cli/test/golden/corpus.report.digest.json` | `pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json` | `packages/cli/test/verify.test.ts` |
| `.plan/TRACKER.md` | `node scripts/check-plan.mjs --write` | check-step 10 |
| `.tasks/TRACKER.md` | `node .tasks/tracker.mjs --write` | `node .tasks/tracker.mjs` (check-step 10 after T-TRK-01) |

The two trackers move here from D-01's append-only list. The behaviour is identical, but "regenerated" is what they are.

**Not in the class**, so V8 still orders the tasks that list them:
- `.reports/tsl/census/**`: needs the external qadi checkout.
- `.reports/tsl/drt/nightly.json`: about 10⁶ cases, far beyond `pnpm check`'s budget.
- `.reports/tsl/drt/pr.json` and the other `.reports/tsl/**` evidence records: no staleness gate compares them.
- `packages/tsir/test/value.golden.json`: a hand-reviewed wire-format golden; two tasks list it, both already ordered.
- `proof/**`: hand-written.
- `scripts/grids/**` inputs: append-only already.
- `packages/translate/src/lean-tokens.ts`: generated, but it is source code that no task regenerates.

### Rules for tasks and reviewers

- **R1 (touches).** A task lists a regenerated artifact in `touches` when its Deliverables expect that artifact to change. A task that promises byte-identity does not list it; its `--check` acceptance proves it. If a byte-identical task finds its artifact changes, that is a PROTOCOL §6.3 scope amendment: add the path, which needs no edge, and justify it in the handoff.
- **R2 (acceptance).** Every task that lists a regenerated artifact carries an acceptance criterion that names the generator and the gate.
- **R3 (the digest).** Every task that changes any input of the corpus verify report lists the digest:
  - the TSIR goldens;
  - the Lean corpus;
  - the proofs;
  - the assumption register;
  - the report format or step details.

  Its acceptance runs the digest generator after the TSIR and Lean generators. It then compares the claims part: `jq '{verdict, steps, summary, register, theorems}'` on `main` against the branch. **Every claims change is listed in the handoff with its reason.** A theorem leaving `PROVEN`, a verdict or step status change, or a register id removal blocks the merge unless the task's acceptance names it as expected. Pure `report` hash/size changes need no justification beyond "inputs changed".
- **R4 (reviewer, PROTOCOL §9).** After rebasing onto `main`, the reviewer:
  1. re-runs the generators of every regenerated artifact the task lists, in the order TSIR goldens → Lean corpus → digest;
  2. commits any change as `<id>: regenerate <artifact> after rebase`;
  3. re-checks R3 against the **rebased** `main`;
  4. runs `pnpm check`.

  A regenerated diff that includes changes the handoff does not explain (for example a theorem status another task already changed on `main`, re-attributed here) is resolved by regenerating from the rebased inputs, never by hand-editing the artifact.
- **R5 (never hand-edit).** A regenerated artifact is written only by its generator. A diff that its generator does not reproduce fails its gate.

## Rationale

Ordering exists to prevent lost work and hidden semantic conflicts. For a regenerated artifact:
- **No lost work:** the generator recreates the file from the merged inputs.
- **Conflicts surface elsewhere:** semantic conflicts appear in the *inputs* (source files, fixtures, proofs), which V8 still orders, and in the gates that the merged regeneration must pass (lake build of corpus and proofs, DRT, `verify.test.ts`'s claim assertions).

Option B keeps every soundness check:
- the digest's claims part is still reviewed, now through an explicit rule (R3/R4) instead of an implicit merge conflict;
- the critical path stays at 41.5 agent-days instead of at least 66.

It is the deep version of the rule: one closed list states "this file is a function of those inputs", instead of hundreds of `depends_on` edges restating it.

## Interface sketch

```js
// .tasks/tracker.mjs (and scripts/check-plan.mjs after T-TRK-01)
/** D-11: deterministic outputs of in-repo generators, gated for staleness in `pnpm check`. Listed in `touches`
 * for visibility; exempt from V8/V9/V10 and the eligibility overlap test like APPEND_ONLY.
 * The reviewer regenerates them after rebasing (PROTOCOL §9, D-11 R4). */
const REGENERATED = [
  { glob: "fixtures/golden/tsir/**", generator: "node --experimental-strip-types scripts/gen-tsir-goldens.mjs", gate: "check-step 72" },
  { glob: "lean/TsLeanCorpus/**", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  { glob: "lean/TsLeanCorpus.lean", generator: "node --experimental-strip-types scripts/gen-corpus-lean.mjs", gate: "check-steps 74, 77" },
  { glob: "packages/cli/test/golden/corpus.report.digest.json", generator: "pnpm ts-lean verify --gate --report .reports/tsl/verify/report.json --digest packages/cli/test/golden/corpus.report.digest.json", gate: "packages/cli/test/verify.test.ts" },
  { glob: ".plan/TRACKER.md", generator: "node scripts/check-plan.mjs --write", gate: "check-step 10" },
  { glob: ".tasks/TRACKER.md", generator: "node .tasks/tracker.mjs --write", gate: "node .tasks/tracker.mjs" },
]
// TRACKER.md §10 "Regenerated artifacts": glob, generator, gate, and the open tasks that list it (the reviewer's R4 checklist).
```

## Consequences for the plan

**Tracker.** `REGENERATED` is added to `.tasks/tracker.mjs`:
- `touchOverlaps` skips it, the same as `APPEND_ONLY`;
- the two TRACKER files move from `APPEND_ONLY` to `REGENERATED`;
- TRACKER.md gains §10 "Regenerated artifacts".

**T-TRK-01** carries the same list and rules into `scripts/check-plan.mjs` and adds a PROTOCOL §8 row, "Regenerated artifacts" (the table above, plus R1–R5). Its tests cover it: two unordered tasks sharing only a regenerated glob give no V8 error, and the same pair sharing a hand-written file does.

**The digest (R3) is listed by every task whose inputs change it:**

| Group | Tasks |
|---|---|
| Already listing it | T-VAL-05, T-CLAIM-02 |
| Added here | T-BLT-03, T-BLT-05, T-BLT-06, T-BLT-08, T-BUG-05, T-BUG-06, T-CHK-06, T-FLOW-04, T-FLOW-05, T-FLOW-06, T-FLOW-11, T-SRC-04 |

Each added task gains an acceptance criterion: the digest generator, then the claims comparison with `jq`. Tasks that promise a byte-identical report do not list it; their `diff` against the golden is already in their acceptance. These are T-PIPE-01/02/04, T-NAME-01, T-OUT-01/02, T-REF-01 and T-BLT-07.

**`.tasks/README.md`** gains a "Regenerated artifacts" row in the protocol-delta table.

**Tests:** no test is deleted. T-TRK-01's `tests/check-plan.test.ts` gains the two V8 cases above.

**Spec/ADR/CCR:** none. PROTOCOL §8 gains a row through T-TRK-01. `.plan/PROTOCOL.md` is a process document, not spec, so no CCR is needed.

## Migration path

1. Now (the planner): the tracker list and rendering; the README row; the T-TRK-01 deliverables; the digest added to the twelve tasks above with R2/R3 acceptance. `node .tasks/tracker.mjs` exits 0.
2. T-TRK-01: federation carries `REGENERATED` into `check-plan.mjs` and PROTOCOL §8, then deletes `.tasks/tracker.mjs`.
3. Every merge from then on: reviewer duty R4.

## Verification

- `node .tasks/tracker.mjs` exits 0.
- The critical path does not grow because of this decision: 41.5 before, and the same after any edges it would otherwise have forced.
- TRACKER.md §10 lists every regenerated glob with its open tasks.
- After T-TRK-01: `tests/check-plan.test.ts` shows that a regenerated-only overlap passes V8, while a hand-written overlap fails.
- At T-TRK-EXIT:
  - `git log --format=%s -- packages/cli/test/golden/corpus.report.digest.json` shows every digest change inside a task's own commits or its `regenerate … after rebase` commit;
  - every claims change is justified in a handoff.

## Open risks

| Risk | Mitigation |
|---|---|
| A reviewer regenerates the digest and misses a theorem-status change that came from the combination of two tasks. | R3/R4 compare the claims part against the **rebased** `main`, not against the task's own base. `verify.test.ts` pins the corpus's key claims (steps pass, realm-6 reliances). A PROVEN count drop fails the phase-exit KPIs. |
| A future generator becomes slow or needs external inputs. | The class is closed. Entry requires the three conditions, and a superseding decision can remove a glob. |
| A hand-written file is put under a regenerated glob (for example a hand-written file in `lean/TsLeanCorpus/`). | ADR-EL-013 already forbids it. R5 plus the generator's `--check` fail on any file the generator does not produce. |
