---
id: T-PS-22
title: "specs-wiring SIGKILL test kills before owner.json is written under a loaded `pnpm check`"
phase: PS
lane: smt
status: review
owner: claude-impl-ps18
claimed_at: 2026-09-30T15:03:17Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/front/src/specs.ts"
  - "packages/front/test/specs-wiring.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-PS-22 — specs-wiring SIGKILL test kills before owner.json is written under a loaded `pnpm check`

## Goal

The test "SIGKILL cannot be caught: the next extraction of the root sweeps the dead owner's directory" gives the same result under load.

## Why

The test failed once in the T-PS-20 review, in a full `pnpm check` (2026-09-30) run while other agents' checks were loading the machine. The same file passed 3 of 3 times when run alone:

```
FAIL packages/front/test/specs-wiring.test.ts > … SIGKILL cannot be caught …
Error: ENOENT: … /tslean-specs-qTPnah/.ts-lean-specs-o3nPxj/owner.json
```

`interruptedExtraction` kills the child as soon as a `.ts-lean-specs-*` directory appears. The pass writes `owner.json` right after `mkdtemp` (`packages/front/src/specs.ts`, the lifetime comment above `SPEC_DIR_PREFIX`). A SIGKILL can land between those two calls. It then leaves an empty directory with no owner file, which by design is only swept after a minute (`OWNERLESS_STALE_MS`). The product is correct here. The test does not wait for the state it asserts.

## Deliverables

- For SIGKILL, the test waits until `owner.json` exists in the new directory (not just the directory) before it kills the child. The SIGINT/SIGTERM cases can keep waiting on the directory alone.

## Acceptance criteria

- [x] `pnpm vitest run packages/front/test/specs-wiring.test.ts` passes 20 runs in a row while a parallel `pnpm check` runs
- [x] `pnpm check` exits 0

## Pitfalls

- Do not lengthen `OWNERLESS_STALE_MS` or weaken the sweep rule. The ownerless-directory rule is a reviewed safety property (T-PS-13).

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-ps20 · created
- Filed from the T-PS-20 review. The flake is unrelated to T-PS-20's files. The review re-ran `pnpm check` for a green result.

### 2026-09-30T17:06Z · claude-impl-ps18 · claimed → review
- **Delivered together with T-PS-18** (same branch `tsl/T-PS-18-spec-signal-listener-atomic-dir`, commit 3e8e4a2b). `packages/front/src/specs.ts` was added to `touches` in the claim commit: the root-cause fix is in the product.
- **Root cause.** The pass created its directory (`mkdtempSync`) and wrote `owner.json` in a second syscall. A SIGKILL between the two left an **empty, ownerless** directory. The test killed the child as soon as the directory appeared, so under load it could land in that window. The test then read a missing `owner.json` (ENOENT), and the next extraction would not sweep the directory: it is ownerless and fresh, so it is kept for `OWNERLESS_STALE_MS`.
- **The same window was a real-world issue**, not only a test issue:
  - A user who SIGKILLs (or OOM-kills) an extraction at that instant keeps an ownerless directory. It is removed only by a pass that runs more than a minute later.
  - A process stopped (SIGSTOP or Ctrl-Z) for more than a minute between `mkdtemp` and the owner write had its **live** directory swept by another process. Its owner write then failed with ENOENT, and since `createSpecDir` ran outside the pass's try, the extraction crashed.
- **Fix at the source** (`specs.ts`): the owner is now part of the directory name, `.ts-lean-specs-<host>-<pid>-<thread>-XXXXXX`, where `<host>` is the first 12 hex digits of SHA-256(hostname). A **single `mkdtempSync` creates a directory whose owner is known**, so no ownerless window exists at any instant and `owner.json` is no longer written. This is stronger than the suggested temp-dir-plus-rename: the staging directory would still have had its own ownerless window.
- The sweep judges a directory of this layout by its name, with the same rule as before: removed only if the owner is this very thread and the directory is not live, or is a dead process of this host. Another thread or another host is kept, and so is anything that is not a plain directory holding only `specs.ts`/`tsconfig.json`: an `owner.json`, a user file, a symlink, or a near-miss name (uppercase tag, zero-padded pid, extra character).
- Earlier-layout directories (`.ts-lean-specs-XXXXXX` + `owner.json`) keep exactly the reviewed T-PS-13 rules, including the empty-ownerless-older-than-a-minute rule. `OWNERLESS_STALE_MS` and the sweep rule are not weakened (Pitfalls).
- Tests (`specs-wiring.test.ts`):
  - New: **"SIGKILL the instant the spec directory is created"**. The child SIGKILLs itself from a hook right after `mkdtempSync` returns: the flake's window, made deterministic. The test checks that one empty directory is left, that the next extraction attaches 300 specs and leaves the root clean, and that the name records the child's pid.
  - New: a unit test for the name-based sweep (the removed and kept cases above).
  - The existing SIGKILL test now asserts that the leftover's name records the killed child's pid, in place of reading `owner.json`. Nothing is weakened: no timeout or assertion was loosened, and the kill is still sent as soon as the directory appears.
  - The legacy sweep unit test is unchanged and green.
- Red before: on main, the new SIGKILL-at-create test fails: the root keeps `.ts-lean-specs-xmkYP3` after the next extraction.
- Acceptance:
  - `pnpm vitest run packages/front/test/specs-wiring.test.ts` → **20 of 20 green while a parallel `pnpm check` ran** (load average 65 to 216), plus 50 of 50 green alone.
  - `pnpm check` → exit 0 (159 files, 4287 tests).
  - `pnpm tsc -p packages/tsconfig.json` → 0.
  - `check-plan` → OK.
  - TSIR goldens byte-identical.
  - No `spec/` change, so no CCR.
- Deviations: the deliverable asked the test to wait for `owner.json` before a SIGKILL. That is superseded by the root-cause fix, which removes the window in the product; waiting in the test would only have hidden it.
- Open: none.
