# TsLean P2 — Translation: loops keep their control flow; generated files never overwrite hand-written ones; no axiom is proof

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-BEH-005 |
> | Revision | 1.1 |
> | Effective Date | 2026-12-01 |
> | Status | Effective — normative behavior specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-12-01): CCR-EL-274 — T-P2-61: BEH-EL-018 no longer lists a carried local assigned inside a `Loop.run` loop of the `try` among the `TSL-E505` refusals (the loop runs at the carrying block's error type and is translated); `TSL-E505` keeps the two backward-function cases. |
> | Change History | 1.0 (2026-12-01): CCR-EL-267 — T-P2-17: BEH-EL-017..020 give ADR-EL-010 and ADR-EL-013 their normative statements (a finite `for…of` is a Lean `for`, every other loop a `TsLean.Loop.run` whose non-termination is `none`; early exits are loop outcomes and the control flow no lowering preserves is refused `TSL-E504`/`TSL-E505`/`TSL-E506`/`TSL-E306`; the generated tree is the translator's and a hand-written file on it is never overwritten or deleted; no `axiom` or other trust in generated, library or PROVEN proof code), with INV-EL-016/017 (and the existing INV-EL-003) and their enforcing gates, and their acceptance scenarios REQ-EL-012 BDD-S57..S61 (`features/ts_lean_verify.feature`, the real `ts-lean verify`). |

_Previous: [004 — Tier-1 ownership](./004-tier1-ownership.md)_

The translator turns TSIR into Lean text that other people's proofs are
written against. Two things can quietly break that: a loop whose Lean
meaning is not its JavaScript meaning, and a regeneration that destroys or
silently trusts what a person wrote. These behaviors are the precondition for
accepting ADR-EL-010 and ADR-EL-013 at the P2 exit (harness CC-P3, template
T-5): each names its invariant, its enforcing gate, and its acceptance
scenario. The lowering is `packages/translate/src/stmt.ts` (its header states
the frame and outcome scheme), the loop combinator and its reasoning
principles are `lean/TsLean/Loop.lean`, and the translator's refusal codes are
registered in [EL-COMP-008](../components/008-tsl-diagnostics.md#translator-block-tsl-e500tsl-e508).
A refused declaration is a located `error` diagnostic; in the generated module
its place holds the comment `-- TSL-E5nn: function <name>: <reason>`, never a
partial definition, and the rest of the module is still translated and built.

## BEH-EL-017: A finite `for…of` is a Lean `for`; every other loop is `TsLean.Loop.run`, and a loop that never ends is divergence

> **Invariant:** [INV-EL-016](../invariants.md#inv-el-016-a-translated-loop-keeps-its-javascript-control-flow-or-is-refused)
> **See:** [ADR-EL-010](../decisions/010-loop-lowering.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The translator SHALL lower a `for…of` over a finite collection
  it lists exactly, in JavaScript iteration order (today an array or a set),
  to Lean's `for x in xs do` in `JsResult`, its `break` and `continue` being
  Lean's, unless a labelled jump from a nested loop leaves it; a `for…of`
  over a value it has no such list for SHALL be refused (TSL-E500), never
  approximated.
REQUIREMENT: The translator SHALL lower `while`, `do…while`, `for (;;)`, and
  a `for…of` left by a labelled jump from a nested loop, to one call of
  `TsLean.Loop.run` over a function that runs ONE iteration on the loop state
  (the locals the loop assigns that are declared outside it, a `for`
  initialiser's own locals, and for such a `for…of` the rest of the list),
  ending with `Step.next state` or `Step.done outcome state`; the call site
  SHALL rebind the carried locals from the final state.
REQUIREMENT: A loop that never leaves SHALL denote `none` (divergence), never
  a value: `TsLean.Loop.run` is a `partial_fixpoint`, and no fuel, bound or
  default value SHALL stand in for an iteration the program would run.
REQUIREMENT: Recursion SHALL be emitted as a `partial_fixpoint` definition;
  the translator SHALL NOT synthesize a termination argument. Termination is
  proved separately, under a measure or a precondition (`run_eq_runSpec`,
  `run_run_ne_none`, `run_eq_pure`).
REQUIREMENT: JavaScript evaluation order SHALL be kept: the test of `while`
  and `for` before each iteration (after the body for `do…while`), the update
  after the body and on `continue`.
RECOMMENDED: Prove a property of a `for…of` loop directly (a closed instance
  reduces by `rfl`); prove one of a `Loop.run` loop through the reasoning
  principles of `lean/TsLean/Loop.lean` (`run_eq_none_of_invariant`,
  `run_sat_of_measure`, `run_eq_runSpec`), never by unfolding the fixpoint.
```

The two lowerings follow ADR-EL-010: structural finiteness is kept where the
source has it, and divergence stays possible where it does not. `monotone_run`
lets a `partial_fixpoint` function call itself from inside a loop body, so no
per-loop helper definition is emitted. The listed collections are arrays and
sets today (`iterableList`, `packages/translate/src/expr.ts`); T-P2-36 is to add
strings (code points) and `Map`s (entries in insertion order), which this
requirement admits as soon as they are listed exactly. ADR-EL-010 also names "a statically
bounded range"; TSIR has no range form, so a counted loop is a
`for (init; test; update)` and is lowered through `TsLean.Loop.run`.

The user-visible contract is REQ-EL-012 (`features/ts_lean_verify.feature`,
BDD-F13), through the real `ts-lean verify`: `firstAbove`, a `for…of` left by
an early `return`, is generated as a Lean `for` and a theorem
`firstAbove [1, 5, 9] 4 = pure 5` proved by `rfl` is PROVEN, kernel-checked,
about `v:index.ts#firstAbove` (BDD-S57); `forever`, a `while` whose test
never fails, is generated as a `TsLean.Loop.run` and the theorem
`(forever 1).run = none`, proved from the invariant `s = 1` by
`run_eq_none_of_invariant`, is PROVEN about `v:index.ts#forever` (BDD-S58).

## BEH-EL-018: An early exit is a loop outcome; control flow no lowering preserves is refused

> **Invariant:** [INV-EL-016](../invariants.md#inv-el-016-a-translated-loop-keeps-its-javascript-control-flow-or-is-refused)
> **See:** [ADR-EL-010](../decisions/010-loop-lowering.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: A `return v`, or a `break`/`continue` of an enclosing loop (loops
  numbered per function), that leaves a loop iteration or a `try` block SHALL
  end that frame with its outcome (`Ctl`: normal, `ret v`, `brk n`,
  `cont n`), and the enclosing frame SHALL re-dispatch it, so the jump keeps
  its JavaScript target.
REQUIREMENT: A `try` that assigns locals declared outside it SHALL carry them
  through the throw path, so an assignment made before a throw reaches the
  handler, the `finally` block and the code after the statement.
REQUIREMENT: The translator SHALL refuse, with a located diagnostic, the
  control flow its lowering cannot preserve: a `return`, `break` or
  `continue` out of a `finally` block (TSL-E504); a `try` that assigns a
  local declared outside it and calls a backward function, or that sits in
  a backward function (TSL-E505); a
  `break` that leaves a `switch` case from a position that cannot be
  restructured (TSL-E506).
REQUIREMENT: The extractor SHALL refuse a `for…of` whose body can mutate the
  array being iterated (TSL-E306): JavaScript array iteration is live, the
  model iterates a snapshot.
REQUIREMENT: A refused declaration SHALL NOT be emitted in part, and SHALL NOT
  stop the rest of its module from being translated and built.
```

ADR-EL-010 was amended by CCR-EL-159 (T-P2-32): the original v1 refused
non-local early exits; the outcome encoding now carries them exactly. The
carried `try` is T-P2-33 (CCR-EL-252), which narrowed `TSL-E505` to three
cases; T-P2-61 (CCR-EL-274) carries a `Loop.run` loop's writes too, leaving
the two backward-function cases above. An early `break` under an `if` in a `switch` case is restructured
(the rest of the case moves into the other branch), not refused. `TSL-E306`
belongs to the ownership block ([EL-COMP-008](../components/008-tsl-diagnostics.md#ownership-block-tsl-e300tsl-e314),
R-LiveIteration of EL-COMP-007) and is produced by the front end, before
translation.

The user-visible contract is REQ-EL-012 BDD-S59: in the module of BDD-S57,
`cleanup`, whose `finally` block returns, is reported extracted and refused by
the translator with exactly `TSL-E504`, the generated module states
`-- TSL-E504: function cleanup` and no `def cleanup`, and `firstAbove` and
`forever` beside it are extracted, translated and built; `verify` passes.

## BEH-EL-019: The generated tree is the translator's; a hand-written file is never overwritten or deleted

> **Invariant:** [INV-EL-017](../invariants.md#inv-el-017-regeneration-never-overwrites-a-hand-written-file-and-the-generated-tree-is-reproducible)
> **See:** [ADR-EL-013](../decisions/013-generated-external-proof-files.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: The translator SHALL own exactly the generated tree of a root
  namespace: `<Root>.lean` (only `import <Root>.…` lines) and the files under
  `<Root>/` it generates (each starting `import TsLean` with its "generated …
  do not edit" line, or a `tsl-map/1` source map).
REQUIREMENT: Before writing anything, a write of the generated tree SHALL
  refuse when a path it would write or remove holds a file it does not
  generate, a hand-written root module, or a symbolic link; the refusal
  SHALL name every such path and write nothing. A file that merely says
  "do not edit" SHALL NOT count as generated.
REQUIREMENT: A write SHALL remove only the generated files it no longer
  produces, and the directories that removal empties.
REQUIREMENT: Proofs SHALL live outside the generated tree, in a separate
  library the translator never writes (`proof/TsLeanProofs/` for the corpus,
  `--proof-dir` for `ts-lean verify`); `ts-lean verify` SHALL refuse a
  workspace whose `lakefile.toml` or `lean-toolchain` it did not generate,
  or that holds a `lakefile.lean`.
REQUIREMENT: The committed corpus Lean (`lean/TsLeanCorpus/**`,
  `lean/TsLeanCorpus.lean`) SHALL equal a fresh translation of the committed
  TSIR goldens, byte for byte.
```

ADR-EL-013 describes three files per module: generated definitions,
hand-written External files and hand-written Proof files. What ships (D-05)
is the generated tree `<Root>.lean`, `<Root>/<M>.lean`, `<Root>/External.lean`,
`<Root>/Shapes.lean`, `<Root>/Oracle.lean`, `<Root>/<M>/Oracle.lean` and the
source maps, plus the separate proof library. `External.lean` is itself
generated: one `opaque` per external signature (never an `axiom`), and an
external's contract enters a proof as a theorem hypothesis, which the
verification report lists (`externals`, "under external hypotheses"). So
there is no hand-written External file to protect today; the rule protects
every hand-written file a user puts on the generated tree, and the proof
library is outside it. The three-file `Types`/`Funs`/`FunsExternal_Template`
layout was deleted (T-OUT-01, T-OUT-06). Regenerated artifacts that are not
Lean (TSIR goldens, the report digest, the trackers) follow D-11, which
excludes proofs and hand-written external contracts from that class.

The user-visible contract is REQ-EL-012 BDD-S60: with a hand-written
`TsLeanProject/Notes.lean` already in the workspace, `ts-lean verify` exits 1,
its `translate` step fails naming that file as not a file it generates and
"nothing was written", `build`, `audit` and `theorems` are skipped, and the
file is byte-for-byte unchanged.

## BEH-EL-020: No axiom and no other trust in generated, library or proof code; PROVEN rests on three axioms only

> **Invariant:** [INV-EL-003](../invariants.md#inv-el-003-axiom-hygiene-of-the-lean-libraries)
> **See:** [ADR-EL-013](../decisions/013-generated-external-proof-files.md)
> **DoD:** [Merge gate](../process/definitions-of-done.md#merge-gate)

```text
REQUIREMENT: Generated Lean and the `TsLean` library SHALL contain no
  `axiom`, `sorry`, `admit`, `native_decide`, `implemented_by`, `extern` or
  other compiler trust; an external function SHALL be an `opaque` constant.
REQUIREMENT: Proof libraries SHALL pass the same audit, and a theorem SHALL
  be reported PROVEN only when the kernel replayed it and its axioms are
  within {propext, Classical.choice, Quot.sound}; a theorem resting on any
  other axiom, `sorryAx` included, SHALL be reported UNPROVEN and fail the
  audit, located at the TypeScript declaration it is about.
```

The audit is INV-EL-003's (`scripts/check-lean-axioms.mjs`, the kernel replay
of `packages/cli/src/lean/kernel-audit.ts`), run on every audited library
after its build and by `ts-lean verify` on the project and its proof library.
This behavior adds no new mechanism; it states the ADR-EL-013 boundary the
audit enforces for generated and proof code.

The user-visible contract is REQ-EL-012 BDD-S61: a proof library whose
theorem `double_two` is closed by a declared axiom `double_two_ax` of the same
statement builds, but `ts-lean verify` exits 1, the `audit` step fails at
`index.ts:1:1` for `v:index.ts#double`, and the theorem is UNPROVEN, depending
on `ProjProofs.double_two_ax`; BDD-S43 is the same contract for `sorry`.
