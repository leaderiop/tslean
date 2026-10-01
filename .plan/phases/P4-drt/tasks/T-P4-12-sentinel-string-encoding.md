---
id: T-P4-12
title: "tsl-value/0: a string spelled \"NaN\", \"+Inf\" or \"-Inf\" encodes as {utf16}, so no decoder reads it as a number"
phase: P4
lane: drt
status: done
owner: claude-impl-bug03
claimed_at: 2026-10-01T04:00:00Z
size: S
priority: normal
depends_on: []
human_gate: null
touches:
  - "spec/components/009-drt-encoding.md"
  - "spec/README.md"
  - "packages/tsir/src/value.ts"
  - "packages/tsir/test/value.golden.json"
  - "packages/tsir/test/value-cases.ts"
  - "packages/tsir/test/value.test.ts"
  - "lean/TsLean/Value.lean"
  - "lean/TsLean/Tests/Value.lean"
kpis: [TSL-S3]
adrs: [ADR-EL-014]
evidence: []
ccr: null
---

# T-P4-12 — tsl-value/0: a string spelled "NaN", "+Inf" or "-Inf" encodes as {utf16}, so no decoder reads it as a number

## Goal

Every tsl-value/0 encoding decodes to the value that was encoded, with no type needed: the strings `"NaN"`, `"+Inf"` and `"-Inf"` no longer share their JSON with the IEEE sentinels.

## Why

Found in the T-PS-20 review (2026-09-30). Spec 009 §1 gives two meanings to one JSON form. The JSON string `"NaN"` is both the number NaN (a sentinel) and the string `"NaN"` (a plain string). Both encoders emit the plain form for that string: `toJson` in `packages/tsir/src/value.ts` (`case "str"`) and `toJsonWith` in `lean/TsLean/Value.lean` (`.str s`). Both decoders read it as the number: `fromJson` (`raw === "NaN"`) and `decodeJson` (`| "NaN" => some .nan`). Effects:

- DRT, TS → Lean: a generated `string` argument `"NaN"` reaches the oracle as `.nan`, and `decStr` (`lean/TsLean/Oracle.lean`) rejects it. The case errors instead of comparing.
- DRT, Lean → TS: a Lean `String` result `"NaN"` comes back as the number NaN, so the comparison with the TS string result is false (a spurious divergence). A string result can also compare equal to a NaN number result: a mistranslation that the comparator misses (TSL-S3).
- The `ts-lean analyze` report works around this since T-PS-20: `unambiguous` in `packages/cli/src/commands/analyze.ts` writes such strings in `{utf16}` form. Once the canonical encoding does this, delete that workaround.

The `{utf16}` form already decodes to the exact string in both decoders (§3). The only change is in the encoders, and in which form the spec calls canonical.

## Read first

- `spec/components/009-drt-encoding.md` §1, §3, §6
- `packages/tsir/src/value.ts` (`toJson`, `fromJson`, `encodeString`)
- `lean/TsLean/Value.lean` (`toJsonWith`, `decodeJson`)
- `packages/cli/src/commands/analyze.ts` (`unambiguous`, the report-side workaround)

## Deliverables

- Spec 009 §1/§3: a string with no lone surrogate that is not `"NaN"`, `"+Inf"` or `"-Inf"` is a plain JSON string. Those three strings encode as `{utf16}`. Add a CCR row (PROTOCOL §8).
- Both encoders emit that form. Add golden cases for the three strings, and for each one inside a record, an array and a map key. Regenerate the goldens with their generator.
- Remove `unambiguous` from the analyze report (or keep it as a no-op and explain why).

## Acceptance criteria

- [ ] the TS and Lean round-trips of the three strings give the strings back, and the golden corpus pins both sides — `pnpm vitest run packages/tsir` and the Lean value tests
- [ ] a DRT case with a `string` parameter `"NaN"` compares and does not error
- [ ] `pnpm check` exits 0; the spec checks exit 0

## Pitfalls

- Keep NaN and the infinities as the sentinel strings: only the string values move.
- Lean `.str` holds `JsString` units; compare the units against the three spellings.

## Out of scope

- Any other change to tsl-value/0 (for example, a version bump to tsl-value/1). If the owner prefers a new version, that is a separate decision.

## Handoff log

<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-09-30 · claude-reviewer-ps20 · created
- Filed from the T-PS-20 review. That review made the analyze report self-describing with `{utf16}` for these strings. The canonical encoding has the same collision and needs a spec change and a CCR, so that is this task.

### 2026-10-01T04:50Z · claude-impl-bug03 · claimed → done
- Delivered together with `.tasks/epics/BUG/tasks/T-BUG-03-canonical-sentinel-strings.md` (the `fulfils` pairing, PROTOCOL/D-01 §3). Every acceptance criterion here is met verbatim; see that task's handoff log for the full command/result record (golden corpus, Lean mirror, analyze workaround deletion, DRT gate, spec 009 rev 1.3, CCR-EL-181). `ccr` on this file is `null` — the single CCR-EL-181 reservation lives on the `.tasks` task's front matter and in `spec/README.md`'s Change History; `tracker.mjs` treats a CCR value repeated across paired files as a duplicate, not a shared reservation.
