---
id: T-M0-18
title: "Untrack stale .lake/build EffectLean artifacts"
phase: M0
lane: legacy
status: review
owner: omp-proc-m0-06
claimed_at: 2026-09-27T06:30:31Z
size: S
priority: normal
depends_on: [T-M0-07]
human_gate: null
touches:
  - ".lake/build/**"
  - ".gitignore"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-M0-18 — Untrack stale .lake/build EffectLean artifacts

> **Status:** `review` · **Size:** S · **Lane:** legacy · **Priority:** normal
> **Depends on:** T-M0-07 (the change that made them stale)
> **Unblocks:** nothing downstream — hygiene debt found during T-M0-07 review

## Problem

16–18 build artifacts under `.lake/build/ir/EffectLean*` (`.c`, `.c.hash`,
`.setup.json`, `.olean`-adjacent files) are **tracked in git** at the repository
root `.lake/` directory. They are compiled output of the legacy `EffectLean`
lake library and predate the plan. T-M0-07 changed
`lean/EffectLean/Core.lean`, so every tracked artifact is now stale relative to
its source. Nothing consumes them: lake rebuilds `.lake/build` from source on
every `lake build`, and no gate reads the tracked copies (`pnpm check` exits 0
with them stale — verified during the T-M0-07 review on 2026-09-27).

## Decision

`git rm -r --cached .lake/build` (keep the local files), add `.lake/build/` to
`.gitignore`, and commit. Do NOT delete local build output; do NOT touch any
`lean/` source. If the team later wants reproducible-effect artifacts, that is
a deliberate new decision with its own evidence path — not an accident of a
2019-era `.gitignore` gap.

## Evidence

- `git ls-files | grep -c "lake/build"` → 16 (review pass, 2026-09-27).
- Stale vs `lean/EffectLean/Core.lean` after T-M0-07; flagged in the T-M0-07
  review handoff (`Open` item, 2026-09-27).
- `pnpm check` exit 0 on the T-M0-07 rebased branch with the tracked copies
  stale: no gate reads them.

## Acceptance criteria

- [x] `git ls-files | grep -c "lake/build"` → `0`.
- [x] `.gitignore` contains `.lake/build/`.
- [x] `pnpm check` exits 0 on the branch.
- [x] `node scripts/check-plan.mjs` exits 0.
- [x] No other tracked file changed (`git diff --stat main...HEAD` = `.lake/build` removals + `.gitignore` + task file).

## Out of scope

- Deleting any file from anyone's working tree.
- Touching `lean/EffectLean/**` sources.

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->

### 2026-09-27T06:34Z · omp-proc-m0-06 · in-progress → review
- Did: exactly the Decision, nothing more. `git rm -r --cached .lake/build` (16 files untracked, local copies kept — they are still on disk and now `git check-ignore`d); `.gitignore` gained `.lake/build/` with a one-line why comment. One mechanical lesson recorded: `git commit -- <pathspec>` RESURRECTS index-deleted-but-worktree-present files (the first commit attempt silently dropped the 16 removals — the pathspec form took the working tree's view); redoed as a staged-removals-only commit after verifying `git status --porcelain` held nothing but the 16 staged `D` rows in this isolated fresh worktree.
- Acceptance: `git ls-files | grep -c "lake/build"` → 0 (grep exit 1, zero matches); `.gitignore` contains `.lake/build/` (line 8) and `git check-ignore .lake/build/lib/lean/EffectLean/Core.olean` → ignored; `pnpm check` → exit 0 on the branch (determinism double-run, all legs PROVEN, Vitest green, TsLean axiom audits clean, package typecheck — confirming again no gate reads the tracked copies); `node scripts/check-plan.mjs` → exit 0 (148 tasks); `git diff --stat main...HEAD` → exactly 18 files: 16 `.lake/build/**` removals + `.gitignore` (+3) + this task file.
- Evidence: branch `tsl/T-M0-18-untrack-lake` at the review flip; worktree `../tsl-T-M0-18`; closes the T-M0-07 handoff's Open item.
- Deviations: none. (The gate's dashboard generatedAt rewrite was restored — the authoritative copy is main's per the T-M0-08 merge, and this task's touches don't include it.)
- Open: none.
- Next: reviewer verifies the acceptance commands, then merges; TRACKER regenerates on main at merge. No downstream dependencies.
