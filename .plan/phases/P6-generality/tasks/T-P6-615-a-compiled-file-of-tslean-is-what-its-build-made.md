---
id: T-P6-615
title: "verify compares each compiled file of TsLean that it loads with what the build of that file wrote down"
phase: P6
lane: evidence
status: done
owner: obj-O7
claimed_at: 2026-12-29T15:03Z
size: S
priority: critical-path
depends_on: [T-P6-614]
human_gate: null
touches:
  - "docs/cli.md"
  - "docs/getting-started.md"
  - "packages/cli/src/lean/judge.ts"
  - "packages/cli/src/lean/compiled.ts"
  - "packages/cli/src/pipeline/verify.ts"
  - "packages/cli/test/lean-compiled-files.test.ts"
  - "spec/changes/CCR-EL-629.md"
  - "spec/components/013-tsl-report.md"
  - "tests/source-rows-guard.test.ts"
kpis: []
adrs: []
ccr: CCR-EL-629
evidence: []
---

# T-P6-615 — A compiled file of TsLean is what its build made

> **Filed 2026-12-29 under PROTOCOL §16** by obj-O7 on the coordinator's order; it belongs to objective O1 (no false result). obj-O7 does it after T-P6-614.

## Goal
`ts-lean verify` says nothing that rests on a compiled file of TsLean, or of another module of ours that it loads, which is not the file that its build made.

## Why
Lake does not look at a compiled file again. One byte of an `.olean` changed after the build: `lake build` says that all is well, also with `--rehash`, because it believes the `.hash` file beside it (measured at T-P6-614, Lean 4.34.0). A theorem about `f` is about the `f` of that file.

## Instructions
1. For each module of ours that the run loads: the hash of the bytes (Lake's own function: MurmurHash64A of the bytes with the seed 11, then mixed with 1723; written and compared with 222 files at T-P6-614) is the one in the trace of its build. Only what a run loads has to be hashed.
2. Where they differ: refuse, or build that module again. Never go on.
3. Measure what it costs for each `verify`, in processor time.
4. The spec says plainly what this covers: damage and stray changes. It does not cover somebody who writes both the file and its trace.

## Acceptance criteria
- [x] Rows: a byte changed, a file cut short, a file of another module in its place. Each ends in a refusal or in a new build.
- [x] A planted mistake that takes the comparison out is found by a row.
- [x] The cost is in the handoff log.
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log

### 2026-12-29T16:05Z · obj-O7 · claimed → review
- **Did:** branch `tsl/O7-compiled-files-of-ours` on 0054a3e26 (T-P6-614), code head 747d41377, two commits. `alteredModules` (`compiled.ts`) takes Lake's hash of the compiled file of each module that Lean loaded, and compares it with the one in the trace of its build. A difference, or a trace that names no hash, fails the audit step. The message names the build folder to remove, the whole of it, since what was built from a wrong file fits its own trace. `verify` removes nothing itself.
- **The false result is on main today, without T-P6-614.** Run on main 4c0f9f4d6, with the compiled file of a `TsLean.Num` whose `isFinite` is always false, and the right source beside it: `lake build` says all is well, and `verify --project` ends with 0, verdict pass, and `P.t: PROVEN` for "`Number.isFinite(2)` is false". The compiled program that audits has no part in it.
- **Two permanent rows** (`lean-compiled-files.test.ts`): that case through the whole command, on a copy of the repository; and `f` = 8 against a source that says 7, through the Lean steps with extraction and translation fixed. The second cannot go through `--project`: `verify` removes the compiled files of its workspace at each start, so only a file of the repository can stay wrong. Both follow the advice of the message and then see the proof fail by itself. Both are red without the comparison.
- **The limit, damage and stray changes and not somebody who writes the trace as well,** stands in `docs/cli.md`, `docs/getting-started.md` and EL-COMP-013.
- **"Starting verify again is safe"** (instruction 5 of T-P6-614) is said only of a compiled file that changed while the code of the proofs was behind the wall. Without a wall that code can write a trace that fits.
- **Cost, processor time:** 0.97 to 1.06 s for the 221 modules of the corpus and its proofs, 0.42 to 0.50 s for the 66 of TsLean and EffectLean, which is the most a project loads of ours. Three runs each, under load.
- **Commands:** 17 test files, 523 tests, on a54af9b3a, exit 0. On the code head: `lean-compiled-files` 11 of 11, type check 0, `check-lean-seam` ok, links ok. The other 16 files were not run again after the last edit, which changed the text of the message and which folders it names.
- **Mistakes planted, all found:** no comparison in `verify`; the hash not compared; a trace without a hash believed; the last bytes not hashed; "safe" said always; "safe" said never; the folder not named; another folder named. "The folder not named" lived on a54af9b3a, where a second line named the same folder; that line is gone.
- **Open, older than this task:** when the audit step fails, for whatever reason, the line of the theorem still says `PROVEN`, beside verdict fail and exit 1. Whoever reads only that line is misled. Not changed here.
- **Not covered:** a file of the repository that is wrong when the generated library is built and right again when Lean reads it. A build that fails is not compared either; it claims nothing.
- **Not run:** `pnpm check`, whole suites, `gate.mjs`, macOS and Windows.
- **Next:** lands with or after T-P6-614. T-P6-458 and T-P6-616 hold `docs/getting-started.md` and `docs/cli.md` too, at other lines.

### 2026-12-29T16:16Z · obj-O7 · review findings of a16a6959638695214, repaired
- **1, a module built from a wrong file that stayed when only that one file was put right.** It cannot be found by a comparison. Tried with Lake 4.34.0 on the case of the review (`Ours`, `Mid`): the trace of `Mid` has the same `inputs` whether it was built from the wrong file or from the right one. Under `imports` it names `Ours:importAllArts` with the hash that Lake believed, which it took from the trace of `Ours`, not from the bytes. Only the outputs differ, and nothing says which are right. The times of the files do not decide it either: Lake leaves a module alone when a new build of its import gives the same file, so a newer import is normal. What is left is to build everything again: 64 s of processor time for TsLean and EffectLean alone (42.8 user, 21.3 system, 33 s on the clock, load 64), against 0.5 s for the comparison. So `docs/cli.md`, `docs/getting-started.md` and EL-COMP-013 say that it is not found, and `docs/cli.md` says to remove the whole folder.
- **2, only `verify` compares:** said in `docs/cli.md` and EL-COMP-013. The comparison for `drt`, `analyze` and `check-lean-axioms` is filed as T-P6-636, critical path (coordinator's order).
- **3:** "outside the Lean toolchain", in both.
- **4:** a trace that does not name the `.olean` itself is refused; a row with two cases, both red without the line.
- **The PROVEN line beside a failed audit** is T-P6-635, claimed, on top of this branch.
- **Commands:** `lean-compiled-files` 13 of 13 with real Lean (320 s).

### 2026-12-29T16:17Z · obj-O1-rev-262 · review → done
- Read: what stands on 0054a3e26 (T-P6-614 has its own reviewer), up to 64f421587. The four findings of 608110a93 are repaired.
- No way round the comparison was found in `verify`: the modules come from the imports that Lean read, each one outside the toolchain; the auditing program has its own SHA-256 (`judge-build.ts`); the key of the store has the bytes of our compiled files in it, so a generated library that was built on a wrong file is not taken again when that file is right.
- Tried on `alteredModules`: a trace that is missing, unreadable, a folder, without outputs, with an empty list, with a text, with names that end no `.olean`: all refused. A link with other bytes: refused. No file at all: `misplacedModules` names it.
- The limits were measured with real Lake on a small project: a module built from a wrong file that stayed after only that file was put right (a theorem that is false by the sources is accepted, nothing is reported), and a compiled program that `lake build` leaves as it is. Both now stand in the documents; the second is T-P6-636.
- Ran: `lean-compiled-files` 11 of 11 on 608110a93; on 64f421587 the types, and its four rows about traces. No mistakes by hand of my own; the author's eight are in his entry.
- Not run: the other test files, `pnpm check` (sentinel).
