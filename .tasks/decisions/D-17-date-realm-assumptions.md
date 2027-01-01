---
id: D-17
title: "H-17 and H-18: which realm assumptions admit tempo's `Date` objects and local time, and how clock reads are modelled"
status: decided
decided_by: "owner-delegated agent panel, 2026-12-15 (wf_33cfb128-c40): 3 proposers and a judge, under the owner's standing delegation of open gates to an agent panel"
date: 2026-12-15
epics: []
adrs: [ADR-EL-005, ADR-EL-012, ADR-EL-014]
reopens: ["H-17 row (2026-12-15): its claim that the four D-13 §6 tempo properties are zone-independent is retracted", "T-P6-32 Pitfall 'new Date()/Date.now(): refuse, never model' (superseded for follow-on work by H-18 (a); T-P6-32 itself finishes under option (i))"]
human_gate: H-17
---

# D-17 — realm.7 (Date objects) and realm.8 (time zone) are added in their smallest checkable forms; clock reads are fresh unconstrained host reads (H-18)

> Resolves [H-17](../../.plan/DECISIONS-NEEDED.md) (option (a), amended) and [H-18](../../.plan/DECISIONS-NEEDED.md) (option (a)); see the 2026-12-15 resolution-log rows. The spec text lands through the tasks below under their own CCRs: realm.7 by [T-P6-52](../../.plan/phases/P6-generality/tasks/T-P6-52-date-objects-realm-7.md) (CCR-EL-312), the §4a setter change by [T-P6-53](../../.plan/phases/P6-generality/tasks/T-P6-53-date-setters-on-a-local-receiver.md) (CCR-EL-313), realm.8 by [T-P6-54](../../.plan/phases/P6-generality/tasks/T-P6-54-local-time-parametric-zone-realm-8.md) (CCR-EL-314). **Until those land, spec 007 §10 still states six assumptions, and nothing in this record is described as in force in the spec.**

## Question

H-17 (filed by T-P6-32): @formkit/tempo's pre-registered core (D-13 §6) reads every calendar field in local time, takes and returns `Date` objects, and copies them with `new Date(d)`. T-P6-32 landed option (i), UTC arithmetic only. Which realm assumptions, if any, admit the rest, in what form, and what else stands between them and a tempo property?

## Facts (2026-12-15, checked by the panel)

| Fact | Source |
|---|---|
| Option (c) ends the tempo line; option (b) leaves every core function refused, because they all read local fields. Only option (a) lets T-P6-03b be done. | H-17 row; tempo sources |
| Under `TZ=Pacific/Apia`, `d = new Date(2011,11,29,12)`, copy-then-`setDate(+1)` gives Sat Dec 31 12:00 +14:00, and tempo's `diffDays` formula returns 2, not 1. | Node, run by the judge |
| `new Date(NaN).getDate() === new Date(NaN).getDate()` is false, so `sameDay(d, d)` is false for an invalid `d`. | Node, run by the judge |
| Spec 007 §4a lists `Date` writers under R-ReceiverMutation, which refuses `d.setDate(...)` on a local (`TSL-E313`): tempo's `addDay` and `monthEnd` stay refused even with both assumptions. | spec 007 §4a |
| Date's `valueOf` / `[Symbol.toPrimitive]` are ES-lib declarations, so `TSL-E310`'s user-type rule already skips them. | spec 007 1.8 history |
| `date()` calls `new Date()` on falsy input, and every core function goes through it; extraction is per declaration. | `fixtures/generality/tempo@e80e7f2/src/date.ts` |
| No task covers `TSL-E123` null+undefined (T-P6-08 keeps it), the `string | Date` `instanceof` union (`TSL-E103`), `Math[method]` or the ISO parse. | plan grep |
| tempo is about 148 of about 525 TSL-C3 denominator declarations; zod dominates the 60 % figure. | census |

## Decision

1. **realm.8 (time zone, the H-17 row's "A")**, verbatim: "every local-time operation of a run reads one host time-zone offset function, which does not change during the run (e.g. `process.env.TZ` is not reassigned), and LocalTime and UTC are computed from it as ECMA-262 §21.4.1.25-26 specify". The row's clause "its offset function is the one the oracle reports" is dropped from the assumption; it is a DRT rule for building the test model, never a proof premise.
2. **Lean posture for realm.8.** `TsLean.JsDate.Zone` is a structure, not a bare `Int -> Int`: an offset `off` (integral ms, `|off t| < msPerDay`; whole minutes, a ±14 h range and at most one transition per day are not assumed). The local-to-UTC direction is derived from `off` or tied to it by Prop law fields encoding §21.4.1.26 (gap: the offset before the transition; overlap: the earliest instant). Laws are Prop fields, no axioms. `UTC(t) = t - off t` is forbidden, and so is any unhypothesised `LocalTime (UTC x) = x` lemma. Every theorem quantifies over all Zones; only the DRT instantiates one.
3. **realm.7 (Date objects, the row's "B"), weak form**, verbatim: "a value typed `Date` is an object with a [[DateValue]] internal slot whose prototype chain includes this realm's %Date.prototype% (`instanceof Date` holds)". Method identity comes from realm.1. Covered only for types that resolve by origin to the ES-lib `Date` (ADR-EL-005). Inside verified code a flow into `Date` from a non-Date source is refused, as in T-P3-15. A method call on a `Date`-typed receiver that is not a fresh intrinsic Date in verified code (`new Date(...)`, which reads the slot directly per §21.4.2.1) carries a located `a:realm.7.<name>.<n>`, as realm.6 does. Numbering: realm.7 is Date objects and realm.8 the time zone, because B lands first.
4. **Ownership is enforced, not assumed.** A separate normative §4a change under its own CCR (T-P6-53) admits a `Date` setter on a local exactly where §2-§4 admit a field write to a local record of the same provenance; `TSL-E313` stays everywhere else. A grid shows `const a = d; a.setDate(5); d.getDate()` refused or modelled as an alias, never as a copy.
5. **Coercion.** Only number-hint coercion is modelled (unary `+`/`-`, relational, arithmetic other than binary `+`), mapped to the time value. Default- and string-hint uses stay refused: binary `+`, `==` with a primitive, template literals, `String(d)`, `toString`/`toLocale*`.
6. **Invalid dates are modelled.** The time value is a JsNum that may be NaN; get* on NaN gives NaN; set* on NaN keeps NaN; TimeClip after every set and constructor; `checked` overflow fails and is never assumed valid; `getTimezoneOffset` is the exact JsNum `(t - LocalTime(t)) / msPerMinute`, possibly fractional, never rounded.
7. **The zone-independence claim is retracted.** Each T-P6-03b theorem carries the weakest instant-level hypothesis it needs: property 4, the wall-clock time `addDay` produces is not in a gap of `off`; property 1, `monthEnd`'s wall time is not in a gap; property 3, `d`'s time value is not NaN. A reviewer rejects any hypothesis that restricts which zones are covered (`off ≡ 0`, UTC-only, fixed offset) rather than which instants.
8. **Clock reads are H-18, resolved the same day (option (a)).** Each `new Date()` / `Date.now()` is a fresh, unconstrained, TimeClip-valid host read threaded in evaluation order. A single shared `now` parameter is forbidden: it would prove `sameDay(null, null) = true`, which Node falsifies at midnight. No monotonicity is assumed. The DRT excludes clock-path inputs and reports those paths as PROVEN-only. Implemented by [T-P6-60](../../.plan/phases/P6-generality/tasks/T-P6-60-clock-reads-per-h18.md). T-P6-32's Pitfall "never model `new Date()`/`Date.now()`" still governs T-P6-32's own scope (option (i)); for follow-on work it is superseded by this decision.
9. **Intl** stays refused with no assumption; realm.8 says nothing about locale data. `new Date(str)` / `Date.parse` stay `TSL-E214` until the §21.4.1.32 parse task (T-P6-55) lands; that task fails on strings outside the format and does not adopt V8's lenient parse.
10. **Conformance evidence comes from multiple zones, never from UTC alone.** Pinned TZ matrix: UTC, America/New_York, Europe/London (incl. pre-1970), Australia/Lord_Howe, Asia/Kathmandu, Pacific/Apia, America/Sao_Paulo (pre-2019), Europe/Amsterdam (pre-1937), Antarctica/Troll; rows inside gaps and overlaps; offset table at ms precision as `Date.UTC(local fields of t) - t`; Node, ICU and tzdata versions recorded. A V8 disagreement with §21.4.1.26 is a finding against realm.8, and the model does not adapt. Engine-defined values fail `unsupported`.
11. **TSL-C3 stays honest.** The census and `ts-lean verify` summary report, per library, how many extracted declarations rest on located realm.6/7/8 reliances (T-P6-59). TSL-C3's definition and threshold do not move (H-15). No facade or clock model may be added to raise it.
12. **T-P6-32** finishes under its landed option (i) and lands neither assumption. Its handoff records the H-17 and H-18 resolutions and names T-P6-52 … T-P6-60 (its task file is owned by its wave agent and is not edited by this plan commit).

## Rejected

- **Option (b)** (realm.7 only) and **(c)** (neither): every core function reads local fields, so neither admits a tempo property.
- **realm.7 in its full form** ("members are the intrinsic %Date.prototype% ones"): larger than needed; the weak slot form plus located reliances covers tempo's copy-first core, because `new Date(d)` reads the slot.
- **Receiver-write facts on Date setters without a §4a change**: they stay under R-ReceiverMutation and `TSL-E313`.
- **A shared `now`** for clock reads: proves `sameDay(null, null) = true`, falsified by Node at midnight.
- **A naive or independent UTC inverse** in the Lean Zone: unsound for every DST zone.

## Soundness risks (accepted, with mitigations)

- Gap/overlap disambiguation: law fields tied to `off`, grid rows in gaps and overlaps.
- Engine and tzdata drift: only version-pinned multi-zone grids catch it; zones or eras outside the matrix remain a residual risk.
- Process-level `TZ` reassignment by unverified code: verified code cannot observe it; reported, not enforced.
- realm.7 is not falsifiable by DRT (generators produce real Dates): the weak form, copy-before-use provenance and located reliances keep the trusted surface small. Cross-realm Dates, `Object.create(Date.prototype)` and `setPrototypeOf`'d Dates are excluded inputs where Node throws and the model returns a value.
- Aliasing: value-copy semantics for setters is unsound; the alias grid and reuse of the §2-§4 machinery are load-bearing.
- Hypothesis drift in T-P6-03b: the reviewer's meaningfulness check rejects zone-restricting or vacuous hypotheses.
- Every report, semver and zod included, gains two module-wide assumptions; claims and census cite the located entries.
- About nine new tasks stand between this decision and any tempo property.

## Consequences for the plan

- **DECISIONS-NEEDED:** H-17 resolved (option (a), amended); H-18 filed and resolved (option (a)); two resolution-log rows, 2026-12-15.
- **New tasks:** T-P6-52 (Date objects, realm.7, CCR-EL-312), T-P6-53 (§4a setters on a local, CCR-EL-313, front-core mutation scope per D-16), T-P6-54 (parametric Zone, realm.8, CCR-EL-314), T-P6-55 (§21.4.1.32 parse), T-P6-56 (`x?: T | null`, `TSL-E123`), T-P6-57 (`string | Date`, `TSL-E103`), T-P6-58 (`Math[method]`), T-P6-59 (realm-reliance census column), T-P6-60 (clock reads per H-18 (a)). The panel's provisional ids T-P6-52 … T-P6-59 were free at filing and are kept; T-P6-60 is the H-18 task.
- **T-P6-03b:** `depends_on` += T-P6-44, T-P6-52 … T-P6-58, T-P6-60; instructions amended (all lawful Zones, named realm.7/8 reliances, instant-level hypotheses only, explicit Date inputs); Pitfalls cite the Apia and NaN counterexamples and the reviewer's rejection of zone-restricting hypotheses. It is not blocked on H-18 (resolved); it waits on T-P6-60.
- **T-P6-EXIT:** `depends_on` += T-P6-52 … T-P6-60; the exit report states the realm.7/8-conditional extraction counts per library, the TZ matrix the DRT covered, and tempo's outcome whatever it is (no facade); tempo is about 148 of about 525 denominator declarations.
- **D-13 §6:** an appended tempo note (the text above it is unchanged).
- **Not edited:** spec 007 §10 (the tasks carry the text), PRD.md, T-P6-32's task file.

## Verification

- T-P6-52/54: `check-lean-axioms` passes; multi-zone grids and the per-zone DRT agree with Node; every module carries `a:realm.1`…`a:realm.8` after T-P6-54.
- T-P6-53: the alias grid never models a copy.
- T-P6-03b: each theorem quantifies over every lawful Zone and carries only instant-level hypotheses.
- T-P6-59: per-library realm-reliance counts appear next to an unchanged TSL-C3.

## Note of 2027-01-01 (appended; the text above is unchanged)

T-P6-852 (CCR-EL-855) replaces two points, on a decision of the coordinator: what is proven is about Node, so the model does what Node does.

- Item 6, `getTimezoneOffset`: the model no longer gives "the exact `JsNum`, possibly fractional". It gives whole minutes cut toward zero, as V8 does. A theorem about the exact value was PROVEN for every zone and false in Node (finding G0-3 of the study of gate 0).
- Item 10: for this value the model does adapt to V8, and the comparison with Node has no exception for it. The matrix has a tenth zone, Africa/Monrovia, whose offset has seconds until 1972.
- The text of realm.8 says also that Node 26 breaks the assumption by itself where a zone changes its offset twice within 19 days.
