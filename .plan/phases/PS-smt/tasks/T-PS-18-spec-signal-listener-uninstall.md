---
id: T-PS-18
title: "The spec pass's signal listener stays installed for the process lifetime: a host without its own listener is killed only at the next event-loop turn"
phase: PS
lane: smt
status: done
owner: claude-impl-ps18
claimed_at: 2026-09-30T15:03:17Z
size: S
priority: normal
depends_on: [T-PS-13]
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-18 — Uninstall the spec-pass signal listener once no spec directory is live

> **Status:** `todo` · **Size:** S · **Lane:** smt · **Found by:** the T-PS-13 review (omp-reviewer-2, 2026-09-30).

## Goal

After the spec pass, a host that has no SIGINT/SIGTERM/SIGHUP listener of its own behaves exactly as before it used `@ts-lean/front`: the signal's default action terminates it immediately, even inside synchronous code.

## Why

T-PS-13 installs one listener per signal on the first pass and keeps it (removing it while a signal that arrived during the synchronous pass is still undelivered would drop that signal). Installing a JS listener makes Node defer the signal to the event loop, so a host that later runs long synchronous work is no longer interruptible until it yields. No data is at risk (the listener re-raises when it is the only one), only the host's responsiveness to signals.

## Instructions

1. After the pass, when no spec directory is live, uninstall the listeners only once every signal delivered during the pass has been observed (e.g. uninstall from a `setImmediate` scheduled after a no-op signal round-trip, or keep a pending-signal flag set by the listener and re-raise from it); prove no signal is dropped with a real-kill test that signals during the pass and one that signals right after it.
2. A test that a host with no listener, busy in a synchronous loop after the pass, is killed by SIGINT without yielding.

## Acceptance criteria

- [x] both real-kill tests above, plus the T-PS-13 ones, pass
- [x] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30T17:06Z · claude-impl-ps18 · claimed → review
- **Delivered together with T-PS-22** (one branch `tsl/T-PS-18-spec-signal-listener-atomic-dir`, worktree `../tsl-T-PS-18`, commit 3e8e4a2b; both touch `specs.ts` and `specs-wiring.test.ts`). Review and merge them together.
- Did (`packages/front/src/specs.ts`): the listener (SIGINT/SIGTERM/SIGHUP, main thread only) is now **held per pass** (a counter, so concurrent extractions in one process work): installed when a pass starts, released when it ends, **also when it throws** (`withSpecDir`: sweep, create, body, remove in `finally`, then release, then rethrow). The release is not immediate. A synchronous pass leaves a signal that arrived during it undelivered, and removing the last listener then drops it (Node discards it). So the release runs in the **second of two chained immediates**. A poll phase always starts and finishes between them: an immediate queued while immediates run waits for the next loop iteration, whose poll phase comes before its check phase. By then every signal caught during the pass has reached the listener. The listener still cleans up and re-raises when it is the only listener, and leaves the decision to the host otherwise (unchanged). `attachSpecAnnotations` is now `async` and settles only after the release. A host that awaits `extractProgram` gets its own signal dispositions back when it resumes: without a listener of its own, a signal kills it at once, even in synchronous code. `extract.ts` is unchanged: its `return attachSpecAnnotations(...)` inside an async function adopts the promise.
- Tests (`packages/front/test/specs-wiring.test.ts`, new describe "T-PS-18"; each host runs in a child process because the vitest thread pool never installs the listener). `fs` is hooked in the child with `syncBuiltinESMExports`, so each injection is deterministic.
  - Listener counts: `0,0,0` before, `1,1,1` while the directory exists, `0,0,0` after the promise resolves.
  - Released when the pass throws (injected throw in `mkdtempSync`): `0,0,0` after the rejection.
  - **Signal during the pass is not dropped.** SIGINT is raised at the pass's last step (the `rmSync` of its directory), and the host ends by SIGINT without running its next line. This is tested twice: called from the main module, and called from an I/O callback (the poll phase).
  - **Signal right after the pass:** `process.kill(self, SIGINT)` right after the await, then a 2 s busy loop. The host dies by SIGINT at once.
  - **External SIGINT to a host busy in a synchronous loop after the pass:** killed by SIGINT without yielding.
  - Three concurrent extractions in one process: `1,1,1` during each, `0,0,0` after all, 300/300 specs each, no directory left.
  - A host's own SIGTERM listener stays (`0,1,0` after the pass) and still receives the signal.
- Red before: on main, all T-PS-18 tests fail (7 of 7 at the time; the I/O-callback variant was added later). Counts `1,1,1` after the pass. The during-pass signal gave exit 9: the host's continuation ran before the event loop delivered the signal. The after-pass and busy-loop hosts gave exit 9.
- Mutation checks, each restored after:
  - Release synchronously in `finally`: "signal during the pass" fails (exit 9).
  - Release after **one** immediate: the I/O-callback variant fails 3 of 3, because the check phase runs before any new poll. The main-module variant passes, which is why both entry points are tested.
- Acceptance:
  - Both real-kill tests plus the T-PS-13 ones → `pnpm vitest run packages/front/test/specs-wiring.test.ts` → 25 passed; **50 of 50 consecutive runs green** (alone, 3810 s); **20 of 20 green while a parallel `pnpm check` ran** (load average 65 to 216).
  - `pnpm check` → exit 0 (159 files, 4287 tests; Lean builds and axiom checks clean; 48 TSIR goldens byte-identical, so extraction output is unchanged). This run was the concurrent one above.
  - `pnpm tsc -p packages/tsconfig.json` → 0.
  - `node scripts/check-plan.mjs` → OK (268 tasks; the warnings are the existing spec/README overlaps and the T-PS-18/T-PS-22 self-overlap).
  - No `spec/` change, so no CCR.
- Deviations:
  - The instructions suggested releasing "from a setImmediate". A single immediate is not enough: it drops a signal when the pass runs in the poll phase (shown by the mutation check), so the release uses two chained immediates.
  - `attachSpecAnnotations` now returns a Promise. Its only caller is `extractProgram`, which was already async.
- Residual (inherent to Node, documented in the lifetime comment): a signal that lands between the release's poll phase and the `removeListener` call itself, in the same loop turn, can still be dropped. Every removal of a Node signal listener has this window. It is microseconds long, and it comes after the pass, not during it.
- Open: none.

### 2026-09-30T20:25Z · claude-reviewer-ps18 · review → done
- Reviewed together with T-PS-22 (one branch). Rebased onto main twice: first cade7604, then 31104f4a after T-P4-05 landed.
- Checked:
  - Owner judgement: `process.kill(pid, 0)` EPERM counts as alive; ESRCH and invalid pids count as dead. A pid reused by a live unrelated process keeps the directory (safe). Our pid with another thread id is kept, because worker_threads share the pid; our pid with this thread is removed only when not live, since the pass is synchronous and per-thread `liveSpecDirs` is checked first. A negative pid cannot reach `kill` because the regex has no sign.
  - Name parse: the regexes are anchored, have no separators, have no leading-zero pids, and cannot collide with the legacy `[A-Za-z0-9]{6}`. `lstat` must report a directory, so a symlink is never followed. `rmSync` on a symlink swapped in after `lstat` unlinks the link, not its target.
  - Signals: re-raise happens only when ours is the only listener. After uninstall, Node restores SIG_DFL, so the process dies by the signal (exit 128+n); Node resets inherited SIG_IGN at startup (checked: `trap "" HUP; exec node …` → exit 129), so there is no nohup regression. A host listener added mid-pass makes the count >1: nothing is re-raised and the host decides. The concurrent-hold counter is sound. Windows is not a supported platform.
  - `attachSpecAnnotations` is now async. Its only caller is `extractProgram` (`return` inside an async function), and it is not exported from the package index. Rejections propagate to the awaited promise. A `createSpecDir` failure already escaped as a throw before this change; it is now a rejection after release (tested).
  - Two-immediate release: an independent mutation to one immediate makes the I/O-callback "not dropped" test fail (reproduced).
  - Tests: fs hooks live only in child-process prelude strings, and nothing in production reads them. No timeout or assertion was loosened. The old SIGKILL test's `owner.json` read became a name-records-the-pid assertion, which is equivalent.
- Reviewer fix (b6287038, red then green): the host tag in the directory name was a 12-hex-digit prefix of SHA-256(hostname). The sweep now requires the **full** SHA-256 (64 hex) over `hostname \0 pid-namespace` (`/proc/self/ns/pid`, empty where absent). This closes two cases: (a) hosts sharing a filesystem whose prefixes collide, each judging the other's live pid dead, and (b) the stronger real-world case of containers with one hostname (e.g. `--network host`) but separate pid namespaces, which see each other's live pids as dead (also present in T-PS-13's exact-hostname rule). A victim of either case would not crash: its pass would get TSL-E262 on every spec. New sweep cases: a tag equal to our 12-digit prefix, and a tag differing only in the last digit, are both kept. Red: with the 12-digit code, the updated sweep test fails. Green after the fix. The pid-namespace input cannot be exercised on darwin (there is no /proc).
- Residuals (no task filed): two copies of `@ts-lean/front` in one process would each see listenerCount 2, so neither re-raises a signal that lands during a pass. The microsecond window before `removeListener` remains, as documented.
- Commands:
  - `pnpm vitest run packages/front/test/specs-wiring.test.ts` → 20 of 20 runs, 25/25 each (load average 15–100).
  - `pnpm vitest run packages/front` → 43 files, 3245 passed.
  - `pnpm tsc -p packages/tsconfig.json` → 0.
  - `pnpm check` → exit 0 (163 files, 4301 tests).
  - `node scripts/check-plan.mjs` → OK.
