---
id: T-P6-424
title: "Every audit replays the 3,756 declarations of TsLean through the kernel again: a library that is the audited one, byte for byte, is taken over, and the report says so"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: M
priority: normal
depends_on: [T-P6-419]
human_gate: null
touches:
  - "packages/cli/src/lean/kernel-audit.ts"
  - "packages/cli/test/lean-audit.test.ts"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P6-424 — The audited library is not replayed again

> **Filed 2026-12-27T20:39Z under PROTOCOL §16** by obj-O2, on the coordinator's order. File only: the coordinator starts it.

## Goal
`ts-lean verify` replays what the project adds, and takes over `TsLean` when it is the library that was audited.

## Why
Measured on a project with one function that imports `TsLean` (T-P6-419): 2.6 s of 11.1 s are the kernel replay of 3,757 declarations, all but one of them of `TsLean`; `TsLean.String` alone takes 1.5 s and `TsLean.Lib.DateZone` 0.9 s. They are the same declarations in every project.

## Read first
- `packages/cli/src/lean/kernel-audit.ts`, ADR-EL-013, `spec/components/013-tsl-report.md`, T-P6-419.

## Instructions
1. A decision record first. It says what is trusted instead of the replay, and why that is not less.
2. The proposal to judge there: a committed list with the SHA-256 of each `.olean` of `TsLean` and one digest of the toolchain's library that they were replayed on. A module is taken over only if its bytes and the toolchain's are those; else it is replayed. CI makes the list from a full replay, and a check says when it is old.
3. Only the replay of those modules is left out. The path checks, the axiom walk, `unsafe`, `extension`, `reserved`, `shadow` and `redeclare` still read them.
4. What it reports stays true: "replayed n, taken over from the audited library m". No text calls m replayed.
5. The bytes of an `.olean` depend on the name of the Lake package: the same package name in another folder gives 28 of 28 equal files, another name 0 of 28. A list that never fits is only slow, never wrong; say which users it helps.
6. The same record names the open gap that exists today (O9): the toolchain is trusted by its folder. Hashing its 7,556 files (1.75 GB) took 3.3 s on a loaded machine, which is more than the replay costs; the record says when the digest is taken and what is believed in between.

## Acceptance criteria
- [ ] The decision record, with the attacker and the accident it has in mind
- [ ] Each kind of violation is still found, also inside a module of `TsLean`: a planted `sorry`, an axiom, `native_decide`, a changed `.olean`, a declaration under a borrowed name, an `unsafe` or `partial` one that a theorem uses
- [ ] One changed byte in a module of `TsLean`, in the list or in the toolchain makes the modules replay
- [ ] The report's two numbers, and no other change of its content on the corpus, the proofs and the foreign projects
- [ ] Seconds before and after
- [ ] A reviewer of its own who looks at soundness only
- [ ] `pnpm check` exits 0 (deferred to the sentinel, PROTOCOL §9.2)

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
