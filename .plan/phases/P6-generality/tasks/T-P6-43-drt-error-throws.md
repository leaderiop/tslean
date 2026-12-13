---
id: T-P6-43
title: "The DRT compares a Node-thrown `Error` (its constructor name and message) with the Lean error record `{ name, message }` that `new Error(m)` builds, instead of calling every such case a divergence"
phase: P6
lane: drt
status: claimed
owner: wf73-impl-T-P6-43
claimed_at: 2026-12-13T17:04:43Z
size: S
priority: normal
depends_on: [T-P6-17]
human_gate: null
touches:
  - "packages/drt/src/compare.ts"
  - "packages/drt/test/error-throws.test.ts"
  - "packages/drt/test/fixtures/error-throws/**"
kpis: [TSL-C3]
adrs: [ADR-EL-007, ADR-EL-014]
evidence: []
ccr: null
---

# T-P6-43 — the DRT compares a Node-thrown `Error` with the Lean error record

> **Found by:** T-P6-17's implementer (wf54-impl-T-P6-17, 2026-12-13), PROTOCOL §6 step 5. Not on T-P6-17's path (its
> touches are the front end, the catalogue, the translator and `lean/TsLean/**`; the DRT harness is `packages/drt`).

## Goal

A function that throws `new Error(m)` or a NativeError (translated since T-P6-17: the value is the error record
`TsLean.JsError` carried as `.recV [("name", .str n), ("message", .str m)]` under the opaque carrier `TslValue`) is
judged by the DRT on what both sides throw: Node's thrown `Error` (`JsErrorInfo`: `ctor`, `name`, `message`, captured by
`packages/drt/src/tsrunner.ts`) agrees with the Lean thrown record when `name` and `message` are equal, and diverges
otherwise. A Node `Error` thrown where Lean returns, or a Lean record where Node returns, stays a divergence; an `Error`
of a class the model does not build (a user class that `extends Error`, `AggregateError`) stays a divergence.

## Why

`classify` (`packages/drt/src/compare.ts`) puts every case where Node threw an `Error` in the divergence bucket
("Node threw … (the model has no Error value)"). Before T-P6-17 no translated function could throw one; after it, every
DRT case on a path that throws an error constructor is a spurious divergence (`error/throw`), though the Node agreement
of `name` and `message` is checked in real Lean by `packages/translate/test/error-constructors.test.ts`.

## Instructions

1. In `classify`, when Node threw an `Error` and Lean threw a value, compare `{ name, message }` (from `JsErrorInfo`) with
   the Lean thrown value decoded as a two-field record `name`, `message` of strings; equal is `agree:throw`, anything else
   a divergence naming both.
2. Keep `ctor`: an error whose constructor is not `Error` or one of the six NativeErrors is a divergence as today.
3. Tests: Node-vs-Lean cases for `new TypeError("m")`, `new Error()`, a mismatched message, a user `class E extends Error`.

## Acceptance criteria

- [ ] `pnpm vitest run packages/drt/test/error-throws.test.ts` → exit 0
- [ ] `pnpm check` exits 0 on the branch (reviewer, §9 step 5), and PROTOCOL §7 Definition of Done is satisfied

## Handoff log

<!-- Append-only. Use .plan/templates/HANDOFF-ENTRY.md. Newest entry last. -->
