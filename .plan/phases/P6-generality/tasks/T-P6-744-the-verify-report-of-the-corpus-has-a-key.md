---
id: T-P6-744
title: "The verify report of the corpus has a key, so that an unchanged input is not judged again"
phase: P6
lane: process
status: done
owner: obj-O3
claimed_at: 2026-12-30T22:24Z
size: S
priority: normal
depends_on: [T-P6-718]
human_gate: null
touches:
  - "scripts/lib/test-record.mjs"
  - "scripts/lib/made-record.mjs"
  - "tests/made-record.test.ts"
  - "scripts/lib/generators.mjs"
  - "scripts/check-plan.mjs"
  - "tests/run-generators.test.ts"
  - "packages/cli/test/verify.test.ts"
  - ".plan/PROTOCOL.md"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-744 — The verify report of the corpus has a key, so that an unchanged input is not judged again

> **Filed 2026-12-30 under PROTOCOL §16** (O3) by a091-successor-2, on the coordinator's order.

## Goal
A run of `ts-lean verify --gate` for the digest of the corpus is kept like the other generators (T-P6-718): the same inputs, no second run.

## Why
T-P6-718 keeps no answer of it, because the run reads the load of the machine and the state of the network. It is asked again on every layer and at every start: 204 s on four layers at the second start of round 3 (2026-12-30), about 50 s each.

## Scope
1. Name each read that takes the key away: which program, which file or connection, and what the program does with the answer. From the source and from a trace of a real run, not from the names.
2. For each: show from the source that it cannot enter the report or the digest, or take it out of the run.
3. Only a read that is named here and shown is let through, for this generator alone. The rules of the test records stay as they are for everything else.

## What applies
- **A wrong answer is a false green.** A time limit is the likely way for load to reach a verdict: a slow machine turns an answer into "timed out". Whether a report with such an answer can be kept is to be shown; if not, a run that met a limit leaves no answer.
- When in doubt the report is made again.
- A read that nobody has named still takes the key away.

## Acceptance
- [x] The list of the reads, each with its proof or its removal, in the log
- [x] Rows: the kept answer ends when a program of the corpus, the translator, the Lean library, Lean or the script changes; a read of the load or a connection that is not on the list still leaves no answer; a run with an answer that met a time limit leaves none
- [x] The report made again beside the kept answer, at two different loads of the machine: the same text
- [x] The clock on one real round, before and after. Less than half of the calculated gain: it does not land
- [ ] `pnpm check` exits 0

**2026-12-31, a091-successor-2: where the reads come from.** Traced with the tracer of the test records: `pnpm exec true` alone reads `/proc/stat` and the settings of the name resolver, and pnpm asks its registry once a day whether there is a newer pnpm. `node --experimental-strip-types packages/cli/src/main.ts --help` reads none of these. So the generator starts without pnpm. Still to show: a trace of a whole run of `verify`, and what it does at a time limit.

## Handoff log

### 2026-12-31T09:39Z · a091-successor-2 · claimed → review
- **What took the key away, from whole traced runs of `verify`:**

| read | who | what happens with it |
|---|---|---|
| `/proc/stat`, the settings of the name resolver, a connection to the registry | pnpm, which only started the command | out of the run: the generator starts `packages/cli/src/main.ts` with Node, in `QUEUED_GENERATORS`, `REGENERATED` and PROTOCOL §8 |
| the removal of the old report | `verify` (T-P6-757) | let through for an output that the row of the generator names, for each generator |

  After these two nothing is left, and no read was let through by its name.
- **Why the removal may pass:** a removed file looks at the end like one that never was, so a run that removes one has no key. An output that `writes` names is held before the run against after it, and it is in the key. When it does not come back the same, the reason is "files moved". Any other removed file still takes the key away.
- **Load and time:** `verify` reads no clock and no load for its report. A call of Lean that passes its limit, or is killed for lack of memory, fails its step: the verdict is `fail` and the exit code 1, for the version check 2 (rows in `packages/cli/test/verify-interrupt.test.ts`). A red run leaves no answer and ends the older ones. A declaration that Lean gave up on can stand in a report that passes, but only for limits that Lean counts itself, heartbeats and recursion depth (`GAVE_UP` in `packages/cli/src/pipeline/locate.ts`).
- **Inputs, asked on this repository:** the answer has 1,667 paths and 69 folder lists. It ended with a change of each of these, and was there again when that was taken back: a source of translate, `verify.ts`, a TSIR golden, a file of `lean/TsLean`, of `lean/TsLeanCorpus` and of `proof/`, `.reports/tsl/drt/pr.json`, `lean-toolchain`, `lakefile.toml`, the digest and the report. This was a script by hand, not a row; the rows show the same on stand-ins.
- **The same text at different loads:** two runs at load 99 and 136, and a third at 86, gave the same report and digest.
- **The clock:** two real pairs of commits of place 2 of today, replayed with this change laid over them. ca4380077, then 348fae51c: `verify` 89.7 s, the kept answer 0.5 s. d93d755d6, then 2b50ff6b0: 77.7 s and 0.3 s. `verify` ran at the second commits all the same and gave the same report and digest. What the keys share (0.8 to 19 s, by the load) is read once for a start, and the other generators pay it already.
- **How often:** by the notes of place 2 (`makers.kept`) the digest ran on 8 commits on 2026-12-31 until 09:47, and 2 of them had inputs that were seen before. All other generators had kept answers there. So the gain is about 50 to 90 s in one of four runs, not in each.
- Acceptance on 9fcdfa233: the four gate parts green, and 722 tests in 8 files, all run alone: check-plan 270, test-record 262, gate-table 58, made-record 37, gate-together-made 37, declared-inputs 36, verify-interrupt 13, run-generators 9.
- Red before: of the new rows the one about the replaced output, with `test-record.mjs` and `made-record.mjs` of main. The four others hold what was refused before too: another file removed, an output that does not come back, the load, a connection.
- `test-record.mjs` is in the key of every record: the landing ends the kept results once, for the tests too. It should land together with T-P6-749, which does the same.
- Not run: `pnpm check`, and no gate of the merged tree.
- Kind of change: for the reviewer to say.
- Tree: 9fcdfa233 before this entry; base b9b81e9f2 (main)
- Baseline-only: no
- Probes: none
- Regenerated artifacts: unchanged
- Flakes: none
- Evidence: 9fcdfa233
- Deviations: none
- Open: none

### 2026-12-31T09:43Z · obj-O1-rev-262 · review → done
- **Approved:** e5de71412; the code is 9fcdfa233.
- **Kind of change:** local (PROTOCOL §9.2): how a generator starts and when its answer is kept. For the tests nothing changes, for their records name no output. **Open when I write this:** on the joined head with T-P6-749, which changes `test-record.mjs` too, the eight test files of the author's entry and the four gate parts, and the digest made once by the new command.
- **The removal of an output, for every generator and not for the digest alone:** right. The patterns that let a removal through are those whose files and folders are compared before and after the run and are in the key. A read of the old output before its removal is covered by the same key. So I ask for no binding to the digest.
- **By me on 9fcdfa233, twelve generators of my own that try to win an answer wrongly:** kept are only the two that give everything back (a folder removed whole and made again, dot file and sub folder too; an old output read, removed and made again), and the answer ends with a change of an output, of an ignored dot file in the folder, or a new file there. Not kept: a dot file or a sub folder that does not come back, another mode, a link in place of the file, an output moved outside and back, a removed input or neighbour that is made again with the same content.
- **A limit that was there before:** a file that begins with a dot, that git ignores and that only a pattern with `*` names is in no key (`globSync` skips it). No generator makes one and the repository has none.
- **Time limits, read in `pipeline/verify.ts`:** a Lean call that passes its limit is a failure of its step in the build, the audits, the introspection and the module folders. If the joint run of audits and introspection passes it, each is asked alone. `GAVE_UP` has only limits that Lean counts itself.
- **The start without pnpm:** the script `ts-lean` of `package.json` is the same command.
- **By me:** `tests/made-record.test.ts`, 37 of 37. **By the author, not repeated:** the other seven files, the eleven kinds of input, three loads, two real pairs of commits.
- **Said, not asked for:** `spec/components/013-tsl-report.md` still names the command with pnpm. It gives the same files, but no kept answer.
