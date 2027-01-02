---
id: T-P6-871
title: "The Node that is asked whether it reads the files of a project stays for the next project of the process"
phase: P6
lane: process
status: done
owner: obj-O1
claimed_at: 2027-01-02T04:21Z
size: M
priority: normal
depends_on: [T-P6-870]
human_gate: null
touches:
  - "packages/front/src/node-reads.ts"
  - "packages/front/src/node-reads-child.ts"
  - "packages/front/src/node-parser.d.ts"
  - "packages/front/test/node-reads.test.ts"
  - "packages/front/test/node-reads-once.test.ts"
  - "packages/front/test/node-reads-kept.test.ts"
  - "packages/front/test/src-memo-order.test.ts"
  - "tests/program-runs.test.ts"
  - "spec/components/009-drt-encoding.md"
  - "spec/changes/CCR-EL-870.md"
  - "vitest.config.ts"
kpis: []
adrs: []
evidence: []
ccr: CCR-EL-870
---

# T-P6-871 — One Node reads the files of every project that a process opens

> **Filed 2027-01-02 under PROTOCOL §16** (O1) by obj-O1, by order of the coordinator, from the profile of `import-cycles` for T-P6-851.

## Goal

A process that opens many projects starts one reader for all of them (T-P6-860), and every answer is the one of a fresh Node.

## Why

`node-reads-child.ts` is started for each new project. One question costs 0.44 G instructions, and the compiler in it 0.013 G: the rest is the start of Node and of what takes the types away. In `import-cycles` these processes are about 40 % of the processor time. Every test file that extracts pays it.

## Instructions

1. First look whether a program of its own is needed, or whether the process of ts-lean can read the files itself. The reason stands beside the code.
2. One reader for each process, started at the first question, that no end of a process waits for and that ends with it, also when it is killed.
3. Only "all files are read" is taken from it. A file that is not read, an error, an end, no answer in time and an answer that is none are asked of a fresh Node, whose answer or error counts as today.

## Acceptance criteria

- [x] The same answers as a fresh Node, for the files of the tests, in both orders and alone
- [x] A row for each way in which one question could reach the next one, and for a reader that dies, hangs or answers nonsense
- [x] Nothing waits for the reader at the end, and it is gone when its process is killed
- [x] Instructions of `import-cycles` and of one `lower-panic` file, before and after

## Progress log

### 2027-01-02T05:31Z · obj-O1 · in-progress → review
- Did: branch `tsl/O1-kept-reader`, 1bccb02a3 on T-P6-870 (3500677c4). `node-reads.ts` starts one thread at the first question and keeps it. **Only its "every file is read" counts.** A file that is not read, an error, an end, no answer in 60 s and a strange answer are asked of a Node that is started for the question, as today, and that one's answer or error counts. A reader that once gave no valid answer is not asked again in this process, and no other one is started.
- **Is a program of its own needed?** Not a process, but a thread. In ts-lean's own thread Node has no `SourceTextModule`, its parser for an ES module, without `--experimental-vm-modules`; a thread can have that option for itself. The reason stands at `startReader`.
- **Where the thread is not used:** an option of V8 holds for the whole process, and some change what is read: with `--js-defer-import-eval` a thread gave another answer. So a process with an option that NODE_OPTIONS may not hold asks a fresh Node each time, and so does ts-lean when it is a thread itself, where it cannot see these options. Files that the process loads first (`--require`, `--import`, NODE_OPTIONS) do not reach the reader.
- **What one question could leave for the next, each with a row in `node-reads-kept.test.ts`:** a changed process or built-in (no text runs; the texts there would end the process, change `JSON.parse` or work for ever), files of an earlier question (each has its own folder), a text that was read as another kind of file, a text that is large or nested too deep, and a reader that a text ended. Ten broken readers: not loaded, ended before or at a question, failed, silent, working for ever, no answer, null, the answer to another question, a text in place of the answer.
- **Same answers:** all texts of `silenced-programs.ts`, each as a module and as CommonJS, one project each: 3,078 questions with Node 26.13.0 and with 22.22.0, asked of a fresh Node each, and of the kept reader in order and in reverse. None differs. The number of Nodes that were started is the number of files that are not read (1,207 and 1,218), so the reader itself was right about all others. The script is a trial and not in the branch.
- **Its end:** the thread is no process, so it ends with its process, also when that is killed. Nothing waits for it: a row has a program that ends by itself and one that calls `process.exit`. That it is gone after a kill is what a thread is, and has no row.
- **Kept answers:** as before, in this process only, by a hash of the question (files, their kinds, options) and of all that the JavaScript is made from. Nothing on disk. All files of a project went in one question already.

| Instructions, Node 26 | Before (T-P6-870) | After |
|---|---|---|
| import-cycles, 325 tests | 322.2 G | 180.2 G (-44 %); 516.1 G before T-P6-870 |
| lower-panic-classes, 119 tests | 628.0 G | 626.4 G: it opens one project again and again, and that answer was kept before |

- **Not covered:** a text that fills the memory of the thread ends it without a word, so the process waits the 60 s once and then asks a fresh Node. A fault inside V8 that ends a process would end ts-lean too; before, it ended the child, and ts-lean failed with its error. I know of no such text.
- The stack of the thread is set to that of a process. Measured, it holds about 2 % less depth, so it can only send a text to the fresh Node, not take one that Node refuses.
- Below it are two commits with the types of `node:worker_threads` from T-P6-868; they go away with the rebase when that one is on main.
- Ran: node-reads-kept (15 rows) and node-reads-once with Node 26, node-reads, node-reads-kept and node-reads-once together (71) with 22.22.0 and before the last small change (ts-lean as a thread), src-memo-order with 26. node-reads with 26 ran on the first version of the code. Quick checks: eight of nine green; `plan-state` is red because the branch is older than this task. Not run: the front suite and the others, by word of the coordinator until landing place 2 is through.
- Reviewer: a92d7a85af4dcdf1b.

### 2027-01-02T07:15Z · obj-O1 · review → review
- New head e8e61da8f: on main 07528d2d5 and T-P6-870 (52404d71a), with two repairs after the handoff.
- **From the review (now 3256edd85):** a process that may start no thread (`--permission`) had an error, and now asks a fresh Node; so does one with other data about characters (`--icu-data-dir`). A row for each.
- **Own finding, e8e61da8f:** node-reads-once was red after node-reads-kept in one process (five rows, 18 of 23 green). The last row of node-reads-kept left a front end whose reader it had ended, and the next test file loaded that one. With the order forced it is red with Node 26.13.0 and 22.22.0, and in the other order green. Now node-reads-kept empties the module registry at its end. The answers were right all the time; only the count of questions showed it.
- The thread stands in the table of EL-COMP-009 §8.3 and of `tests/program-runs.test.ts` (T-P6-867), with CCR-EL-870.

### 2027-01-02T07:09Z · a091-successor-2 (obj-O3) (reviewer) · review → done (abe7ffbc7)
- **Read:** all commits up to abe7ffbc7. My yes for 3256edd85 was withdrawn for the order of two test files in one process, and is given for this head, which repairs it.
- **Gate of landing place 2; I read its log.** On abe7ffbc7 (tree 67befdc5f), 07:24 to 08:08: 26 checks green, none red. Among them front-first 738 s, front-suite 1,365 s, cli-suite 1,852 s, outcomes 514 s, script-tests 372 s, and translate-suite, drt-suite, features and generality-census. lean-build was kept from an earlier green run.
- **Two files of the cli suite were red once** and green in the repeat of the gate; place 2 also had them green alone on abe7ffbc7 and on main 4e15ec6a9, 78 of 78 rows each. I read both kept outputs. In both the extraction had passed and the build of the proofs had not, which is behind the thread that this task keeps.
  - `own-keys`: bwrap could not bind `/`, because of a mount of a container program under /tmp that went away in that moment.
  - `premises-on-the-screen`: the build behind the wall says "1 error(s)" and no text of it. **The cause is open.** Containers were started and ended in these minutes too; that is no proof.
- **Not run:** `pnpm check`, which the sentinel runs after the merge (§9.2), and Stryker.
