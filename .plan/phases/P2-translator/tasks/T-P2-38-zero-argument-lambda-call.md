---
id: T-P2-38
title: "A call of a zero-parameter local lambda is emitted without its unit argument"
phase: P2
lane: translate
status: claimed
owner: omp-translate-40
claimed_at: 2026-09-30T17:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "packages/translate/src/expr.ts"
  - "packages/translate/src/types.ts"
  - "packages/translate/test/zero-arg-call.test.ts"
  - "packages/translate/test/fixtures/zero-arg-call/**"
kpis: []
adrs: []
evidence: []
ccr: null
---

# T-P2-38 — Zero-argument call of a local lambda

> **Status:** `todo` · **Size:** S · **Lane:** translate · **Priority:** normal
> **Found by:** T-P0-54 (omp-front-54, 2026-09-29), while building its probes.

## Goal

`f()` where `f` is a local lambda with no parameters emits `f ()`.

## Why

A zero-parameter lambda is emitted `fun () => do …` (a function of `Unit`), but the call emission (`case "call"` in `expr.ts`) joins the callee with no arguments, `let f_7 ← f`, which Lean rejects (`f` is a function, not a `JsResult`). A zero-parameter MODULE function is a `def` with no binder, where `← g` is right, so the fix distinguishes local (`l:`) callees. Probe (`packages/front/test/fixtures/scope/captures.ts`, `shorthand`):

```ts
export function shorthand(k: number): { readonly k: number } {
  const f = (): { readonly k: number } => ({ k })
  return f()
}
```

## Acceptance criteria

- [ ] the probe builds in Lean and agrees with Node (`#guard`), fails on `main` at T-P0-54
- [ ] `node scripts/gen-corpus-lean.mjs --check`
- [ ] `pnpm check` exits 0

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->
