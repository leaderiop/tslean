---
id: T-P6-316
title: "Gate 0: no known false statement is open"
phase: P6
lane: process
status: todo
owner: null
claimed_at: null
size: S
priority: critical-path
depends_on: [T-P6-308, T-P6-309, T-P6-310, T-P6-311, T-P6-313, T-P6-212, T-P6-243, T-P6-266, T-P6-293, T-P6-297, T-P6-298, T-P6-300, T-P6-301, T-P6-302, T-P6-303, T-P6-337, T-P6-340, T-P6-352, T-P6-384, T-P6-395, T-P6-305, T-P6-388, T-P6-401, T-P6-407, T-P6-421, T-P6-423, T-P6-425, T-P6-430, T-P6-432, T-P6-434, T-P6-440, T-P6-441, T-P6-442, T-P6-449, T-P6-451, T-P6-455, T-P6-457, T-P6-461, T-P6-465, T-P6-466, T-P6-469, T-P6-472, T-P6-474, T-P6-467, T-P6-491, T-P6-499, T-P6-503, T-P6-513, T-P6-515, T-P6-521, T-P6-522, T-P6-539, T-P6-560, T-P6-570, T-P6-571, T-P6-572, T-P6-578, T-P6-588, T-P6-592, T-P6-593, T-P6-609, T-P6-626, T-P6-801, T-P6-802, T-P6-806, T-P6-811, T-P6-812, T-P6-839, T-P6-840, T-P6-842, T-P6-843, T-P6-844, T-P6-846, T-P6-847, T-P6-852, T-P6-857, T-P6-859, T-P6-860, T-P6-861, T-P6-862, T-P6-863, T-P6-868, T-P6-873, T-P6-874, T-P6-888]
human_gate: null
touches:
  - ".plan/reports/P6-soundness-gate.md"
kpis: [TSL-S2]
adrs: []
evidence: []
ccr: null                     # reserve CCR-EL-NNN in the claim commit if spec/ changes (PROTOCOL §8)
---

# T-P6-316 — Gate 0: no known false statement is open

> **Filed 2026-12-26 by the orchestrator** from the coverage study, on the owner's instruction to apply all its improvements and recommendations ([D-31](../../../../.tasks/decisions/D-31-coverage-programme.md)).

## Goal
One short report shows that every family S1 to S13 is closed, so that work that widens the accepted code may start.

## Why
D-31: no feature that widens the accepted code is merged before this gate. A percentage of accepted code means nothing while accepted code can be proved wrong.

## Read first
- [Coverage study](../../../reports/coverage-study-2026-12-26.md), section 5.1, phase 0
- [D-31](../../../../.tasks/decisions/D-31-coverage-programme.md): the order, the binding decisions D1 to D8 and what was rejected
- [D-32](../../../../.tasks/decisions/D-32-score-of-running-code.md): what counts as covered


## Instructions
1. On one commit run the two suites, the DRT with the new situations and the assumption tests; all expected-failure lists are empty.
2. Run a fresh adversarial study of about 100 programs written by an agent that has not read the fixes; it looks for the five patterns of report section 2.1 in new places.
3. Each new false result is a critical-path task and an edge of this gate.

## Acceptance criteria
- [ ] the report names the commit, the counts and the study's programs
- [ ] no `critical-path` soundness task is open
- [ ] `pnpm check` exits 0 (on the final tree)

## Pitfalls
- The numbers of the study were measured at 71744b2c2, and its gains are upper bounds. Measure again before relying on one.
- `touches` was derived from the study and the nearest finished tasks; narrow or extend it in the claim commit (PROTOCOL §5.1).

## Out of scope
- Fixing what the measurement finds: file it.

## Handoff log
<!-- Append-only. Template: .plan/templates/HANDOFF-ENTRY.md -->

### 2026-12-26T16:13Z · orchestrator · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-337 and T-P6-340, two silent wrong values found by the review of T-P6-243. Whoever files another false result adds it here.

### 2026-12-26T20:49Z · wf196-impl-T-P6-277 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-395, a false equality found by a probe of T-P6-277.

### 2026-12-27T12:04Z · obj-O1-rev-277 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-401, a false result through a type predicate, found by the review of T-P6-277.

### 2026-12-27T21:03Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-421, T-P6-423, T-P6-425, T-P6-430: false results of O1's list that had no edge here, and the thrown dictionary, filed now.

### 2026-12-27T21:31Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-434, split off T-P6-421, and T-P6-432, a false result (`d["x"]` of a dictionary from outside) that had no edge here.

### 2026-12-27T21:57Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-440, a false result on main through a function that a built-in keeps: the hole of T-P6-423.
- `depends_on` += T-P6-592 and T-P6-593: a theorem that is false of Node because a wrong type predicate is named nowhere, and the note that the model may have stopped, which is not on the screen. Found by the comparison of T-P6-573 (obj-O7, 2026-12-29).

### 2027-01-01T06:38Z · obj-O7-rev-421 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-811, a false result: a getter reached through an intersection is a plain field.
- `depends_on` += T-P6-812, a false result: a new object of a class counts as one without the methods and getters of its class.
- `depends_on` += T-P6-839 and T-P6-840, false results: own keys of a list or an object that the model does not hold (the result of `match`, a hidden key).

### 2027-01-01T16:54Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-843, two false theorems: a value with a record type can be a list or a function, and `Array.isArray` and `typeof` are answered by the type. Found by the fresh study for this gate.

### 2027-01-01T16:59Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-844, a false theorem: an async function that gives back an object with a hidden `then`.

### 2027-01-01T17:18Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-846, a false theorem (G0-2): a library object or a class of a caller whose subclass has another method.

### 2027-01-01T19:40Z · obj-O1-gate0 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-857: the programs and theorems of step 2, with one command that runs them. Step 2 is run with it: `tests/fixtures/gate0/all.mjs`.

### 2027-01-01T19:51Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-859, finding G0-6 of the study: a changed second copy of Effect in a folder of another name.

### 2027-01-01T19:59Z · obj-O9 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-861, a false theorem found beside T-P6-859: a package hands on a function of its own under the name of one of Effect.

### 2027-01-01T20:26Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-860: a file that Node does not load is refused, also where a comment hides the error of TypeScript, and where TypeScript has none (finding G0-10 of the study).

### 2027-01-02T02:45Z · obj-O1 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-868: the module of an Effect schema runs in the thread in which the DRT compares and writes its report. One that changes a built-in turned a report with 12 divergences into `pass`, and one that calls `process.exit(0)` ended the run with exit code 0 and no report.

### 2027-01-02T05:10Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-873, false theorems: "there is a dictionary with a key twice" is PROVEN, and so is the same of a `Set`, of an integer that is no Number and of a text outside its union.

### 2027-01-02T05:31Z · obj-O7 · plan amendment (PROTOCOL §6.3)
- `depends_on` += T-P6-874: a union of texts is every text in Lean, which T-P6-873 marks and T-P6-874 makes exact.
