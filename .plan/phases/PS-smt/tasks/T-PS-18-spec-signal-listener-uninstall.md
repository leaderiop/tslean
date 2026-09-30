---
id: T-PS-18
title: "The spec pass's signal listener stays installed for the process lifetime: a host without its own listener is killed only at the next event-loop turn"
phase: PS
lane: smt
status: claimed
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

- [ ] both real-kill tests above, plus the T-PS-13 ones, pass
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
