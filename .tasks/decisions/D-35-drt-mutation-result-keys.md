---
id: D-35
title: "What does the DRT mutation report claim, when a run may keep results of an earlier one?"
status: decided
decided_by: "orchestrator, 2026-12-27, for the owner: K1 to K3 and K6 are its instruction. K4 and K5 are the proposal of obj-O9 (T-P6-402) and hold when the orchestrator merges them"
date: 2026-12-27
epics: [TRK, RUN]
adrs: [ADR-EL-014]
reopens: [D-22]
human_gate: null
---

# D-35 — Each result of the DRT mutation report has its own key

> Changes D-22 M1, M3 and M5. The rest of D-22 stands: the report is not a D-11 artifact, it is an exclusive file, the generator alone writes it, and any git conflict on it means a new run.

## Question

D-22 M5 allows one thing in `.reports/tsl/drt/mutation.json`: one complete default run. Its freshness is one digest, over the corpus modules and the synthetic program. That digest misses most of what a result depends on (the library, `Shapes.lean`, the oracles, the harness, the codec), and it repeats 600 mutants for a change that reaches five.

## Decision

**K1 (the key).** Each result carries a key of three hashes: `mutation` (the edit, the modules and declarations of its run), `program` (what differs by module: the Lean of the modules it runs and of those they import, their oracles, their TSIR, their declarations as the gate sees them, their TypeScript) and `shared` (what all results have: the imported modules of `lean/TsLean`, `Shapes.lean`, `External.lean`, the frame of the oracle, the Lean version and lake files, the harness with the value codec, the npm packages, Node, the seed, the profile, the case count). `inputs` in the report names every input behind each hash. The files are found by following imports.

**K1a (the TSIR in the key; repair of the same day).** An assumption is part of a module's TSIR, and nearly every change of the front end adds or rewords one: T-P6-262 and T-P6-322 together made 598 of the 600 results stale, and 156 with the assumptions left out. No run evaluates an assumption. A key that leaves it out on trust would be wrong the day something reads it, so the run does not get it: `scripts/lib/drt-goldens.mjs` writes a copy of the goldens without it, the gate is run on the copy (`--tsir`), and the key is the digest of the text of the copy. The copy names what it leaves out, so a new field of the TSIR is in the key. `contentHash` needs no rule: the goldens hold none. The results that were current by the old rule on their own tree got the new `program` key once, without a run; their `shared` key still names the harness they were measured with.

**K2 (what a run does).** The default run repeats the mutants whose key changed, and those that ended in an error, and keeps the others with their key. `--all` repeats every one. An input that changes during the run stops it: nothing is written. A build that fails without an error of Lean at a line of a file (lake was killed, the disk is full) is an error too, not a mutant without a program (`stillborn`).

**K3 (what the report claims; replaces "one complete run" in M3 and M5).** *Each result is what the default run gives that mutant under the inputs its key names.* The results need not come from one run. The report no longer claims that all of them were measured on the commit that holds it: `--check-fresh` says for which ones that is so. The report says it to a reader who opens it: `claim` is this rule, and `olderThanShared` lists the results that a run with `--scope program` kept although a shared input had changed, with those inputs.

**K4 (when a stale result fails the gate).** `--check-fresh` compares every key and fails on each that changed. Check-step 86 runs it with `--scope program`: it fails on a changed `mutation` or `program` part, and it *counts and names* the results that are older than a change of a shared input, without failing.

**K5 (who repays a shared change).** A task that changes only shared inputs owes no run, as since D-22. A task whose modules are stale may run `--scope program`, which repeats those alone. The plain default run, which repeats all that is stale, is owed before a phase exit and before a release, where `--check-fresh` without `--scope` must exit 0, and whenever the orchestrator asks for it.

**K6 (transition).** The committed report has no keys (`tsl-drt-mutation/0`). It stays valid under the old rule until the next complete run, which can keep nothing of it. The commit of that run also removes the old rule from `checkFresh`.

## What a change of a shared input costs

Every result: a complete run, 600 mutants, two to four hours (D-22). Measured on `main`, 2026-12-13 to 12-27, first parents:

| Input | Commits that change it |
|---|---|
| any shared input | 111 |
| `packages/drt/src` | 35 |
| `packages/tsir/src/builtins` | 39 |
| the rest of `packages/tsir/src` | 21 |
| the modules of `packages/cli/src` that a run loads | 14 |
| `lean/TsLean`, the imported modules | 42 |
| `Shapes.lean`, `External.lean` | 7 |
| *for comparison:* a corpus module or its oracle | 24 |

So a gate that failed on shared inputs would ask for about eight complete runs a day. That is the choice D-22's panel already refused (its dissent on M4), and K4 keeps its ruling. What changes is that the gate no longer says "fresh" there.

**Was the harness cut as far as it goes?** Two parts are left out, both because the key holds their *value*: the translator (132 modules; a run takes the table of declarations from it, which is in `program`) and the enumeration of the mutants (its output is `mutation`). The rest stays whole:
- `packages/tsir/src/builtins` is loaded by `schema.ts`, whose functions the codec and the comparison call. Which of its functions a run reaches cannot be read from the imports. Leaving it out would save about 20 of the 111.
- Every corpus module imports the facade `TsLean`, so every result depends on all 28 modules of the library. A trial key by Lean declaration instead of by module would still have changed in 24 of 34 cases, and it would have needed a list of all that acts in Lean without being named.

## Consequences

- `scripts/lib/drt-mutant-run.mjs` holds what decides a result and is an input of all of them. `scripts/drt-mutation.mjs` holds the rest and is an input of none: a change of the messages or the totals makes nothing stale.
- The register `EQUIVALENT` is read each time the report is written, and `--check-fresh` compares it: a changed claim needs the generator, not a run.
- PROTOCOL §8 repeats M1, M3 and M5 and needs the wording above.

## Open risks

| Risk | Mitigation |
|---|---|
| The library or the harness changes and the report is green with results of before. | Said by the gate at each check, with the count and the files. Before, nothing said it. |
| A slow machine turns an answer into `div?` (D-22, condition 1), and such a result is now kept longer. | An error is never kept. `--all` repeats everything; the reviewer's sample (M4) never reads the committed results. |
| The environment of the run is in no key: `TSL_LAKE`, `ELAN_TOOLCHAIN`, `NODE_OPTIONS`. | None is set in a default run. |
| A hand edit of a result with its key left alone passes. | As in D-22: the sample and the exit runs. |
