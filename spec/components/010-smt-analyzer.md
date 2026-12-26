# EL-COMP-010 — SMT analyzer encoding (bounded)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-010 |
> | Revision | 1.12 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.12 (2026-12-26): CCR-EL-407 — T-P6-281 (EL-COMP-009 revision 1.35; D-06 A1): §7 *Findings*, *Faults*: a settle the runner gave up without seeing the worker use its budget is a `harness` finding of the attempt, not a fault of the module. No report format change. |
> | Change History | 1.11 (2026-11-29): CCR-EL-241 — T-RUN-10 (C06.10; D-06, D-08) bounds string inputs by the function's own literals, not by `--depth` alone (§5, §6). A top-level string input was asserted `(<= (seq.len s) N)`, so `coupon === "FLASH"` was dead at the default depth 3 and a buggy function was reported BOUNDED (`{qty: 11, coupon: "FLASH"}` returns -1). It is now bounded by S = max(N, L), L the longest string literal (UTF-16 code units) of the parameter types, the body, the switch cases and the requires/ensures, or one more than a number literal a string's `.length` is compared with, whichever is larger (`stringBound` in `packages/smt/src/encode.ts`). S is capped at `STRING_BOUND_CAP` = 32, chosen from measured Z3 times; an L above both N and the cap is never clamped silently: the function is `unknown` with the reason `string literal of <n> code units exceeds the string bound cap 32` (or `string length threshold of <n> code units …`). Arrays keep N; string record fields and array elements stay unbounded in length. Localization re-encodes at d with S = max(d, L). No report format change: a function whose strings fit in N encodes byte-identically, and the corpus digest is unchanged. |
> | Change History | 1.10 (2026-10-11): CCR-EL-238 — T-CLAIM-09 (C08.11; D-08 Decision 1, D-10 §8, D-11) names every bench entry. The report is `smt-analyze/4` (the single further format change D-10 §8 allows after `smt-analyze/3`): each `bench.entries[i]` carries `module` and `fn`, the declaration id `v:<module>#<fn>` of the seeded function, beside `bug` (key order `module`, `fn`, `bug`, `verdict`, …), so a violation of the bench is located by the function it names. The bench's functions are a closed catalogue, `BENCH_CATALOGUE` in `packages/cli/src/claims.ts` (module `bench.ts`; `wrong-arithmetic-op` is `wrongOp`, `emod-vs-tmod` is `emodBug`, `off-by-one-bound` is `offByOne`, `dropped-negation` is `droppedNeg`), which `benchSet` builds and `claimInvariants` checks the entries against: an entry that names a function the bench does not have (a ghost), a module other than `bench.ts`, a bug carried by another function or an unknown bug, a repeated function or a missing one is a located violation (`bench.entries[i] ("v:bench.ts#<fn>"): …`, a name a forged document chose printed bounded), and `ts-lean analyze` refuses to write such a document as before (`invalid smt-analyze/4`). An `smt-analyze/3` document (anonymous entries) is no longer read: `ts-lean report` answers `unsupported document: smt-analyze/3 (regenerate the report: ts-lean analyze --out <file>)` and exits 2. Nothing else changes: the function rows, the summary, the timings file (`smt-analyze-timings/1`, its entries still keyed by `bug`) and the report bytes of a run without `--bench` are those of revision 1.9, apart from the format name. |
> | Change History | 1.9 (2026-10-11): CCR-EL-234 — T-RUN-09 (C06.9; D-06, D-07) revises §7 (Skips): the oracle build of `ts-lean analyze` is bounded, interruptible and specified where it was silent. Each `lake` call of a build (the version check, `lake build tsl-oracle`) has a bound (default 1800 s, `--oracle-build-timeout <seconds>` or `TSL_ORACLE_BUILD_TIMEOUT`); a build that outlives it is killed with the process group of the `lake` the run started and every Lean side that needed it is `skipped` with `oracle unavailable: oracle build timed out after <N>s`, never a hang or a throw. SIGINT and SIGTERM remove every workspace the run created and end it with the signal (the build is asynchronous so the handler runs while `lake` does). The order of two skip reasons is stated: `analyze` names an argument with no `tsl-value/0` form BEFORE a translator refusal (its report is per argument), where DRT (EL-COMP-009) reports the refusal first (its report is per declaration). `--root` defaults to the nearest ancestor of the working directory holding a `lakefile.toml` or `lakefile.lean`, and a root without a `lakefile.toml` is the reason `--root <dir> has no lakefile.toml (it must be this repository, which provides TsLean)`. No report field, schema or verdict changes. |
> | Change History | 1.8 (2026-10-06): CCR-EL-214 — T-CLAIM-03 (C08.3, C08.7; D-08 Decisions 1, 3 and 5, D-10 §8) gives the SMT verdict ladder one owner. `smt` and `ts-lean analyze` report raw facts; the level of every query, function and bench entry is `claims.judgeSpec`'s judgement (§6, §7). `ReplayEvidence.verdict` (`REFUTED` | `unconfirmed`) is replaced by `confirmed: boolean`, `ReplayVerdict` and every level literal in `packages/smt/src` are gone, and `analyze` no longer has its own `Verdict`, aggregation, level mapping or no-query reason. `confirmed` is read from `replayStatus` (only `ok` and `thrown` can confirm), and `claimInvariants` rejects, in a function row or a bench entry, an unknown `replayStatus`, a REFUTED row whose status is not `ok`/`thrown`, and an `outside`/`failed`/`timeout` row that is not `unconfirmed`; the bench's `confirmedCount` is re-judged. `ts-lean analyze` runs `claimInvariants` on its `smt-analyze/3` document before writing it: a document that fails is `ts-lean internal error: invalid smt-analyze/3: …` on stderr, exit 1, nothing written. No format change: the report bytes are identical for identical inputs. |
> | Change History | 1.7 (2026-10-06): CCR-EL-213 — T-RUN-04 (C06.3, second half; D-06 Decision 6 and Consequences 4, D-07) revises §7: `--project` and `--bench` replay on the Lean oracle too. The oracle is built from exactly the analyzed program (all its modules, translated as one program) or from the bench's seeded functions (translated together), in a generated Lake workspace with a `tsl-oracle` executable stanza written by `prepareWorkspace`, once per run and lazily at the first attempt that can reach the Lean side; the placeholder skip `project/bench oracle build: T-RUN-04` is retired. A build that fails (no toolchain, a program the translator refuses, a Lean error) is `skipped: oracle unavailable: <first error>` on every row that needed it, never a change of verdict or exit code; `--oracle` replaces the oracle in every mode; `--lean-replay off` builds nothing; `--keep-workspace` keeps the generated workspaces; `--root` names the repository providing `TsLean` (corpus mode built the oracle in the project directory, which has no lakefile, so no corpus row could ever reach `tsl-oracle`). The one-time build is `oracleBuildMs` (and `bench.oracleBuildMs`) in the timings file, outside every function's and entry's time, so the TSL-E5 median stays the replay time (which now includes the Lean side of each replay: the bench median moved from about 86 ms, TypeScript only, to about 180 ms); the report stays byte-identical across runs (a scratch directory reads `<workspace>` or `<bench>`). |
> | Change History | 1.6 (2026-10-05): CCR-EL-198 — T-RUN-03 (C06.3, C06.8; D-06 Decisions 6, 7 and Amendment A1) revises §7: every replay attempt runs on the real TypeScript and on the Lean oracle, through drt's differential probe, in the port's words (`LeanReplay`); the Lean side never changes a verdict (the TS/Lean table), a TS/Lean disagreement is a translation-divergence finding carrying the tsl-value/0 request line and a `ts-lean drt --only` replay command, a comparator that cannot classify is a harness finding, and every skipped Lean side records its reason; `ts-lean analyze` takes `--oracle` and `--lean-replay`; the report is `smt-analyze/3` (`modules`, per row `lean`, `findings`, `replayStatus`, `faults`, summary counts); `replayStatus` names the TS side of the replay (`ok`, `thrown`, `outside`, `failed`, `timeout`), `failed` replacing the evidence value `error`, and a timeout is its own status. A runner fault (an unhandled promise rejection or an uncaught timer exception of the module, D-06 A1) is recorded in the evidence, the row and on stdout when the runner observes it (before the reply, or within its 100 ms settle bound: later timers are not observable), and never changes a verdict. One rule ties the row together: the Lean side is `diverge` exactly when the attempt has a translation-divergence finding (a TS timeout against a Lean value is `outside`); an oracle that cannot be started is `skipped: oracle unavailable: oracle could not start: …`, an oracle that dies mid-run is `outside: crash`; an oracle that writes an answer line with no request pending is a harness finding; the summary gains `leanOutcomes` and `leanOutside` (over the function rows: the `--bench` entries are not counted). The runner's settle never changes an attempt's outcome (a timer that exits or blocks the worker leaves the TS side `returned` and is a fault), and its 100 ms bound runs from the start of the settle. |
> | Change History | 1.5 (2026-10-05): CCR-EL-197 — T-RUN-02 (C06.4, C06.5; D-06 Decisions 4, 5, 8) puts replay behind a port. Replay runs through `ReplayTarget` (`packages/smt/src/replay-target.ts`), which smt owns and the cli composes, so smt imports no execution code and no longer depends on the drt package; the confirmation rules (§7) are stated over the port's `TsReplay` and tested without spawning a process. Behaviour change: an engine call-stack `RangeError` used to be reported as a throw and so CONFIRMED a counterexample; stack overflow is excluded by the declared realm assumption "bounded recursion depth" (ADR-EL-012), so it is now `outside` the model and never confirms (a counterexample that only confirmed through a stack overflow becomes unconfirmed; no corpus or bench function recurses). A result, or an argument left behind by the call, carrying facts the structured clone erases (class instance, accessor, symbol keys, array hole) is likewise `outside`, and a runner failure or a timeout is `failed`; both are unconfirmed with a reason (`outside the model: …`, `replay failed: …`). |
> | Change History | 1.4 (2026-09-30): CCR-EL-178 — T-PS-17 gives fractions their exact value. `jsFrac` carried only an identity witness, so an order question over a fraction was an uninterpreted `hv_le` with totality and partial antisymmetry but no transitivity (`a < b && b < c && c <= a` had unconfirmable havoc models), a fraction literal was not ordered against the integers (`x > -0.5` held for `x = -2^53`), and replay decoded fractions only to fixed representatives while re-solving blocked every fraction at a position, so a counterexample needing another magnitude (`0.25 < x < 0.5`) was never confirmed. Now `jsFrac` is the value split at its floor, `(jsFrac (fint Int) (fpart Real))` with the part in (0, 1) (§2): the failing order rows compare exact values (the real order, total and transitive, asked only of finite non-NaN operands, so NaN stays unordered), a literal is its exact binary64 value, negation is exact, a non-divisible quotient of safe integers has the quotient's floor, and `Math.floor/ceil/trunc/round` of a fraction are exact. Integers and reals never share a constraint (Z3 does not decide mixed ones such as `k < p < k + 1` over cast integers). Inputs and havoc results are well-formed (§2). Replay decodes a fraction first to the binary64 number nearest the model's value, then to the representative sets, and the re-solve block fixes the exact values (§7), so a second magnitude is tried. Implementation finding: a negative literal's part computed in binary64 (`-0.1 + 1` rounds) would misorder `-0.1` against the next double (a false BOUNDED, pinned by the harness shape `negLit`); it is computed over the rationals. |
> | Change History | 1.3 (2026-09-30): CCR-EL-165 — T-PS-15 sharpens answers that were sound but unconfirmed or unknown. The order havoc is one function, `hv_le`: on the failing rows `a < b` is `!(b <= a)` and a fractional `a === b` is `a <= b && b <= a`, with totality and (a fraction against a non-fraction) antisymmetry asserted per application (§2); independent `hv_lt`/`hv_le` values let `!(a < b) && !(a >= b)` hold for a fraction and a number, a counterexample replay never confirmed. `Math.floor`, `Math.ceil`, `Math.trunc` and `Math.round` of one number are encoded (§2; they were unsupported, so `unknown`). Record inputs are decoded for replay and have defaults (§7; they were an "encoder bug"), and a record's number field read is a model failure when it is an unsafe integer (§6). An unconfirmed havoc counterexample is blocked and its query re-solved, a bounded number of rounds (§7). |
> | Change History | 1.2 (2026-09-29): CCR-EL-158 — T-PS-11 adds §7 (replay). Unbound parameters get their type's default instead of failing reification; every JsNum constructor decodes (negative `(- n)` payloads, NaN, ±Infinity, fractions through representative sets — the model's magnitude is never invented); the decoded inputs must satisfy the requires; `no-fail` counterexamples are confirmed by a non-safe-integer result. A module that fails to load is a runner error: the TS runner reported it as a throw, so `ts-lean analyze --bench`, which replayed against a module that did not exist, "confirmed" its seeded bugs without running them. Reviewer amendment (omp-reviewer): the worker posted the call's outcome inside the call's own `try`, so a result the structured clone rejects (an accessor that throws, a function) was reported as a throw, which replay confirms; posting is now outside it and such an outcome is a runner error. |
> | Change History | 1.1 (2026-09-29): CCR-EL-155 — T-PS-10 makes BOUNDED sound. The 1.0 encoder asserted a fall-through `return` unconditionally after an early return (so `if (a === 6546435456) return -1; return 1` with `ensures __result > 0` was BOUNDED), lost the unsupported forms and the result assertions of `if`/loop branches in its forks, ran `for…of` bodies for elements past the array's length, ignored the `negate` flag of `!==`, answered `false` for every comparison with a non-integer operand (`NaN !== NaN`, `Infinity > 0`, `0.5 > 0`), computed unsafe integer arithmetic exactly (`2^54 + 1 === 2^54` is true in JavaScript), and negated each ensures separately. The encoder is now a guarded symbolic executor (§5); `jsFrac` carries an identity witness instead of a magnitude and every operator follows EL-COMP-006, returning a havoc value (an uninterpreted function of the operand values) on its failure rows (§2); an out-of-bounds read is a model escape (§5); the driver solves in exact/havoc/escape tiers (§6). A differential harness (`packages/cli/test/smt-differential.test.ts`) re-checks every verdict against Node. Reviewer amendment (omp-reviewer): three more false BOUNDED closed — a `let` that shadows an outer local leaked out of its block (TSIR ids are source names), and the congruent division havoc identified `1 / 0` with `1 / -0` (`jsInt 0` folds both zeros), so a zero divisor now takes a per-occurrence value; comparisons of two fractions and unsafe-integer inputs are no longer exact (replay cannot reproduce the solver's identity choices or an integer no binary64 value represents); the havoc tier is solved first; array inputs are dense by definition of the domain. |
> | Change History | 1.0 (2026-09-27): CCR-EL-128 — T-PS-01 establishes the SMT-LIB encoding rules for the bounded analysis: the JsNum algebraic datatype with total NaN-propagating operators, Seq(BitVec 16) strings, record and array datatypes, loop unrolling to depth N with the bound-exceeded flag, and honest unsupported-form reporting. The z3-solver@5.2.0 pin is the solver dependency. |

This document defines the SMT-LIB encoding rules used by
`packages/smt/src/encode.ts` to produce bounded verification queries for
TSIR functions, and the meaning of BOUNDED results (ADR-EL-015).

## 1. Sort mapping

| TSIR type | SMT-LIB sort |
| --- | --- |
| num | `JsNum` (algebraic datatype) |
| str | `(Seq (_ BitVec 16))` |
| bool | `Bool` |
| array of T | `(Seq (sort for T))` |
| ref to record R | the R datatype sort |

## 2. JsNum datatype

```smt
(declare-datatypes ((JsNum 0)) ((
  (jsInt (payload Int))
  (jsFrac (fint Int) (fpart Real))
  jsNaN
  jsPosInf
  jsNegInf
)))
```

The constructors denote the EL-COMP-006 §1 domain. `jsFrac` is a finite
non-integer, its exact value split at its floor: `fint` is the floor and
`fpart` the part in the open interval (0, 1), so equal `jsFrac` values
denote the same JavaScript number. The split keeps integers and reals out of
one constraint: comparing a fraction with an integer reads only the floor
(`k + f < p` iff `k < p`), which Z3 decides, where a single Real value
compared with cast integers (`k < p < k + 1`) it does not. −0 folds into
`jsInt 0` (EL-COMP-006 §2). Integer payloads are unbounded.

A value is **well-formed** (`wf`) when, as a fraction, its part lies in
(0, 1) and its floor in [−2^52, 2^52) (every non-integral binary64 value
lies strictly inside (−2^52, 2^52)). Every input is well-formed (asserted at
the parameter's first read, over its numbers, the first N elements of its
arrays and its records' fields), and so is every havoc result. A fraction
literal is its exact binary64 value (`0.1` is 3602879701896397 / 2^55, not
1/10), its part computed over the rationals.

Every numeric operator is a total `define-fun` that implements the matching
EL-COMP-006 table row by row (`numAdd`, `numMul`, `numDiv`, `numMod`,
`numFloorDiv`, `numNeg`, `numLt`, `numLe`, `numEq`, and `numFloor`,
`numCeil`, `numTrunc`, `numRound` for `Math.floor`, `Math.ceil`,
`Math.trunc` and `Math.round` of one number; `>`/`>=` swap the operands,
`!==` negates `numEq`). NaN is unordered and unequal to itself, infinities
are ordered, and `x % 0` is NaN. Exact on fractions:

- the order rows with a fraction (`cmpFail`: both operands finite and not
  NaN, one a fraction, not the same fraction) compare exact values —
  integers by payload, a fraction against an integer by its floor, two
  fractions by floor then part. There JavaScript compares finite numbers by
  their exact values, so this is the JavaScript order, and it is total and
  transitive; NaN and the infinities never reach it (their rows are decided
  by the tables, and `!(a < b)` is not `b <= a` under NaN). `===` on two
  fractions is equality of values;
- negation: −(k + f) is (−k − 1) + (1 − f);
- a non-divisible quotient of safe integers is a fraction whose floor is
  the floor of a / b (rounding is monotone, and the quotient's distance to
  an integer, at least 1/|b|, exceeds half its ulp) and whose part is a
  havoc Real in (0, 1): the rounded quotient is not a / b;
- rounding a fraction k + f: `floor` k, `ceil` k + 1, `trunc` towards zero,
  `round` k + 1 when f ≥ 1/2 (ties up), else k; −0 results fold into
  `jsInt 0`.

On the table's `fail` rows (unsafe integer operand or result, rounded
fraction arithmetic, a zero whose sign decides the answer) the operator
returns a **havoc** argument instead of guessing:

- the havoc value is an uninterpreted function of the operand values, one
  per operator (`hv_add`, `hv_mul`, …; the part of a quotient likewise,
  `hv_fdiv`). Congruence is sound because equal JsNum
  values denote equal JavaScript values,
  and it keeps `x + x === x + x`, or a result bound to `x` against `x`,
  exact. The one exception is a zero divisor (`/` and recognized
  floor division): `jsInt 0` stands for both +0 and −0 and `1 / 0` and
  `1 / -0` are opposite infinities, so each such occurrence takes its own
  unconstrained value instead of the function's;
- it is constrained only by facts that hold for every JavaScript outcome of
  the row (a failing `+`, `−`, `×`, `/` or `%` is never NaN; every result
  is well-formed);
- the occurrence's failure condition, conjoined with its evaluation guard,
  is recorded in the `model-fail` flag. So is every order comparison
  (`<`, `<=`) with a fraction operand, every `===` of two fractions and
  every rounding of a fraction, although the model computes them exactly:
  the solver's reals need not be binary64 values (a model may put a
  fraction strictly between two adjacent doubles), and replay cannot
  reproduce such a choice. (`===` of a fraction and a non-fraction is
  exactly `false`, whatever the magnitude: not a failure.)

Havoc over-approximates the JavaScript result, so an unsat answer remains
sound; a satisfying model that uses a havoc value may be an artifact and
needs replay. Soundness of the exact fraction rows: every concrete execution
is a model — each fraction its floor and part, each havoc its JavaScript
value, every fact above true of it — so unsat means no execution violates
the property.

## 3. Strings

`Seq (_ BitVec 16)` — one UTF-16 code unit per element. String literals are
`str.++` chains of `seq.unit ((_ int2bv 16) code)` per character. Z3's
native code-point string theory is not used (doc 11 risk).
A top-level string input's length is bounded by the string bound S of §6,
not by N alone.

## 4. Records and arrays

Records become algebraic datatypes with one constructor per record decl.
Arrays become sequences of the element sort with `(seq.len s) ≤ N`.
Element field writes reconstruct via the record constructor and update the
sequence with `seq.update`.

## 5. Path guards, bounds, escapes and unsupported forms

The encoder is a guarded symbolic executor. Every statement is lowered
under the condition of the paths that reach it:

- `return v` asserts `(=> live (= result v))` and ends its path; the
  statements after it are lowered only under the paths that did not return,
  and a statement no path reaches is not lowered at all;
- `if`, `switch` (literal cases, in order, by strict equality; an unlabeled
  `break` in a case leaves the switch) and loops fork the live path; the
  paths that complete normally are merged with `ite` over their mutually
  exclusive guards;
- `&&`, `||` and `?:` evaluate their right/branch operands under the
  narrowed guard, so an escape or failure is recorded only where the operand
  is evaluated; value-returning `&&`/`||` return the deciding operand;
- definitional equalities of fresh constants are asserted unguarded (they
  cannot constrain the inputs).

Declarations are block-scoped: TSIR local ids are the source names, so a
`let` that shadows an outer local reuses its id, and every path that
leaves the block (normally, or by `break`/`continue`) gets the outer
binding back. A `for` loop's init declarations and a `for…of` binding leave
scope with the loop.

Loops (`for`, `while`, `do…while`) unroll to N iterations; `break` and
`continue` (with or without a label) join the loop's exits or its update. A
live path that still satisfies the loop condition after the last iteration
asserts `bound-exceeded`, which the script forbids. `for…of` runs iteration
k only on paths where the array has more than k elements. Array inputs have
`(seq.len s) ≤ N`; a top-level string input has `(seq.len s) ≤ S`, the string
bound of §6.

A state the sorts cannot represent is a **model escape**, recorded in the
`model-escape` flag rather than dropped: today an array read out of bounds
(JavaScript yields `undefined`).

Unsupported statement or expression forms (calls other than the four
`Math` rounding members of one number, heap writes through a
field or index place, `throw`, `try`, `??`, type tests, object and array
literals, reference equality on objects, values of unencoded types) are
collected from every branch and iteration into `EncodeResult.unsupported`.

## 6. What BOUNDED means

The driver solves each query in tiers on the same script:

1. **exact** — `(not model-escape)`, `(not model-fail)`: a model is an
   *exact* counterexample. Every value on its path is determined by the
   EL-COMP-006 tables, so replay on the real TypeScript must confirm it; a
   non-confirming exact counterexample is an encoder bug. `model-fail` also
   covers what replay cannot reproduce: an order comparison with a
   fraction, a `===` of two fractions or the rounding of a fraction (the
   solver's real need not be a binary64 value)
   and a number input, input array element or record field read that is an
   unsafe integer (the Int payload may be one no binary64 value
   represents).
2. **havoc** (when some operator can fail) — `(not model-escape)`: a model
   is a non-exact counterexample that only replay can confirm. This tier
   contains the exact one, so the driver asks it first: unsat settles the
   query, sat then asks the exact tier for an exact model.
3. **escape** (when an escape is possible) — `model-escape` under the
   requires alone, without the query's goal: satisfiable means the answer is
   `unknown`.

**The string bound (T-RUN-10).** A string input's length is bounded by
S = max(N, L), where L is derived from the function itself, never from a flag
(`stringBound` in `packages/smt/src/encode.ts`). L is the larger of:

- the length in UTF-16 code units (`"😀".length` is 2) of the longest string
  literal the encoder reads: in the body, in the `requires`/`ensures`, in a
  string literal parameter type (`coupon: "FLASH"`, asserted equal to its
  literal) and in a `switch` case;
- one more than the integer part of every non-negative number literal that a
  string's `.length` is compared with (`<`, `<=`, `>`, `>=`, `===`, `!==`,
  either operand order).

A string use whose threshold the rule cannot see (a `.length` compared with
a non-literal, a length flowing into arithmetic) is covered by S only, in
the same way as "at most N elements". S is capped at `STRING_BOUND_CAP` = 32:
measured with Z3 4.16 on a loaded machine, a satisfiable `s === <k units>`
query takes about 0.85 s at k = 32 and 5.6 s at k = 64, so 32 keeps it
answering under the 2000 ms default `--timeout`. When L exceeds both N and
the cap, the function is encoded at max(N, cap) and reports the unsupported
reason `string literal of <n> code units exceeds the string bound cap 32`
(or `string length threshold of <n> code units exceeds the string bound cap
32`), so every query is `unknown`, never BOUNDED or REFUTED on that path; S
is never clamped silently. Localization (re-encoding at d < N) keeps
S = max(d, L). A function whose literals and thresholds fit in N encodes
byte-identically to the bound N; `smt-analyze` still records only N, since S
is a deterministic function of the TSIR and N.

Which input positions S bounds:

| Position | Length bound |
| --- | --- |
| top-level `string` (or string literal type) parameter | S |
| top-level array parameter | N elements (its own length; S does not apply) |
| string array element | unbounded (no length assertion) |
| string record field | unbounded (no length assertion) |
| tuple | not encoded (unsupported) |

An unbounded position needs no widening: BOUNDED covers every length there.

BOUNDED is reported only when every tier is unsat and no unsupported form
was met. It means: no input satisfying the requires, whose loops iterate at
most N times per entry, whose array inputs have at most N elements and whose
string inputs have at most max(N, L) code units, L derived from the
function's own literals, violates the property — over every JavaScript number (NaN, ±Infinity,
fractions, unsafe integers and −0 included) and every dense array (an array
input with holes, such as `new Array<number>(2)`, reads `undefined`, which
the element sort cannot hold: it is outside the analyzed domain). It is not
a proof for unbounded inputs, and Z3 is never part of a PROVEN claim (ADR-EL-015).

The driver reports the tier of each query (`counterexample`, `bounded`,
`unknown`) and nothing else: **BOUNDED is judged by `claims.judgeSpec`**
(`packages/cli/src/claims.ts`, D-08), over the tiers of every query of the
function. It is BOUNDED only when every query is bounded (and at least one),
at the smallest depth; a counterexample the replay did not confirm, or an
unknown query, beside bounded ones is never BOUNDED (T-PS-21). Neither the
driver nor `ts-lean analyze` keeps a copy of that rule.

## 7. Replay (the only way to a confirmed counterexample)

A counterexample becomes evidence only after replay on the real TypeScript
(TSL-S8, ADR-EL-015), and the same input is asked of the Lean oracle on every
attempt (ADR-EL-015: counterexamples are replayed on the real TypeScript and
the Lean oracle); `packages/smt/src/reify.ts` implements it. The replay
reports `confirmed: boolean` and the facts behind it (the `replay` status, the
reason, the inputs, the Lean side); **REFUTED is `claims`' judgement of a
confirmed replay record** (`judgeSpec`), never a replay's own label. `ts-lean
analyze` maps the record to claims' evidence (`confirmed` is true only for the
statuses `ok` and `thrown`) and prints the level `judgeSpec` returns.

- **Decoding.** A parameter the model does not bind is unconstrained by
  the query: it gets its type's deterministic default (`0`, `""`, `false`,
  the literal, `[]`) and is recorded in the evidence's `defaulted`. A
  parameter the model binds to a value its type cannot hold (a JsNum that
  is not one, `jsNaN` for the literal type `1`, an integer no binary64
  value represents) is an encoder bug, never defaulted. `jsInt n` (also
  `(- n)`) decodes to the number `n`, `jsNaN`/`jsPosInf`/`jsNegInf` to
  `NaN`/`Infinity`/`-Infinity`, strings from their UTF-16 unit sequences,
  arrays element by element, and a record `(mk:R v1 … vn)` to a plain
  object with R's declared fields (an unbound record parameter gets the
  record of its fields' defaults).
- **Fractions.** `(jsFrac k f)` is the number k + f. Replay decodes it
  first to the binary64 number nearest that value (refused when that
  number is an integer), then, when that does not confirm, maps each
  distinct value to a distinct element of a fixed representative set, equal
  values to the same one. The sets are tried in order (`0.5, 1.5, 2.5, …`,
  then `-0.5, -1.5, …`) and the evidence records the values used
  (`fractions`).
- **Requires.** The decoded inputs must satisfy every requires under real
  JavaScript; otherwise the attempt is unconfirmed.
- **The port.** Execution is behind `ReplayTarget` (`replay-target.ts`):
  `replay({ module, fn, modulePath, args })` resolves, and never rejects,
  with one `ReplayRun`: what the real TypeScript did (`TsReplay`), what the
  Lean oracle said about the same input (`LeanReplay`), the oracle request
  line, and the runner faults of the attempt. `replayCounterexample`
  takes the target as a required option (there is no default), so smt
  imports no execution code. The cli composes the production target
  (drt's differential probe: the one TS runner, one module state per call,
  and one Lean oracle process per run); smt's tests use an in-process
  import and a scripted table. The rules below are stated over the port's
  words and are tested through the port.
- **Both sides, every time.** Every attempt (every fraction set, every
  block-and-re-solve round, exact and havoc alike) asks the Lean oracle
  too: a TS/Lean disagreement at any attempted input is a translator or
  model defect whether or not the TS side confirms the violation. The Lean
  side is `LeanReplay`: `agree`; `diverge` (the comparator's kind and both
  sides' text); `outside` (a Lean `fail`, `none`, timeout or crash, or a
  Node call-stack overflow, ADR-EL-014, or a TypeScript call that timed out
  where the model answered a value: no TypeScript value was captured to
  disagree with, and a timeout is the machine's as much as the program's);
  `harness` (the comparator could not classify the pair, or the oracle wrote
  an answer line with no request pending, EL-COMP-009 §7.2; never
  agreement); or `skipped` with a reason. **One rule:** the Lean side of an
  attempt is `diverge` exactly when the attempt has a translation-divergence
  finding, so a row's `lean`, its `findings` and the summary count never
  disagree.
- **Skips.** A Lean side is `skipped`, with its reason recorded, when the
  function has no oracle entry (`no oracle entry: <the translator's
  refusal>`), when an argument has no `tsl-value/0` form (`argument <name>
  (<path>): <why>`, for example `u: bigint`; the TS side still runs), when
  the oracle is unavailable (`oracle unavailable: <the toolchain problem or
  the build's first error>`, or, for an executable that cannot be started,
  `oracle unavailable: oracle could not start: <the system's message>`; an
  `--oracle` path that does not exist is reported the same way up front. An
  oracle that started and died mid-run is `outside: crash`, not a skip), when
  replay was disabled (`disabled`), or when the attempt never reached the
  target (`the replay did not run`). The oracle is built lazily, once per
  run (and once for the bench's own functions), at the first attempt that can
  reach the Lean side, through the toolchain port, from exactly the program
  replayed: in corpus mode the repository's `tsl-oracle`; for `--project`
  the translation of the analyzed program, in a generated Lake workspace
  with a `tsl-oracle` executable stanza; for `--bench` the translation of the
  seeded functions, in a workspace of its own. `--oracle <exe>` replaces it
  in every mode and `--lean-replay off` disables the Lean side (nothing is
  built).
- **The order of skip reasons.** When more than one applies to an attempt,
  `analyze` records the first of: `disabled`; an argument with no
  `tsl-value/0` form (`argument <name> (<path>): <why>`); the translator's
  refusal (`no oracle entry: <refusal>`); the oracle's unavailability. An unencodable argument precedes a refusal because
  `analyze`'s report is per argument: the replayed input is the thing it
  reports, and the argument is the more specific reason for that attempt. DRT
  (EL-COMP-009) reports the refusal first, because its report is per
  declaration: a refused declaration has no oracle entry and no case is
  generated for it. The two orders are deliberate and each is tested.
- **The oracle build is bounded.** Each `lake` call of a build has a bound
  (default 1800 s; `--oracle-build-timeout <seconds>`, else the environment
  variable `TSL_ORACLE_BUILD_TIMEOUT`; a value that is not a positive number
  is a usage error, exit 2). A build that outlives it is killed (the `lake` the
  run started and its process group, SIGTERM and then SIGKILL after two
  seconds; never a pattern kill) and the oracle is unavailable with the reason
  `oracle build timed out after <N>s`, so every Lean side that needed it is
  `skipped: oracle unavailable: oracle build timed out after <N>s`, the exit
  status and verdicts are those of any other unavailable oracle, and the
  report is deterministic (`<N>` is the bound as given). The build never blocks
  the process: SIGINT and SIGTERM during the run kill the `lake` in flight,
  remove every directory the run created (`--keep-workspace` keeps the
  generated oracle workspaces, as at a normal end), write no report and end the
  process with that signal. SIGKILL cannot be handled and leaves the
  `tslean-*` directories.
- **The root.** The repository that provides `TsLean` and `tsl-oracle` is
  `--root`, by default the nearest ancestor of the working directory
  (itself included) holding a `lakefile.toml` or `lakefile.lean`, else the
  working directory. A root with no `lakefile.toml` is not an error of the
  run: every Lean side that needed an oracle is `skipped: oracle unavailable:
  --root <dir> has no lakefile.toml (it must be this repository, which
  provides TsLean)`.
- **The TS/Lean table** (the Lean side never upgrades or downgrades a
  verdict; it adds a finding):

  | TS side | Lean side | Verdict | Finding |
  | --- | --- | --- | --- |
  | confirms | `agree` | REFUTED | none |
  | confirms | `diverge` | REFUTED | translation divergence |
  | confirms | `outside` | REFUTED | none (recorded) |
  | confirms | `skipped` | REFUTED | none (reason recorded) |
  | does not confirm | `diverge` | unconfirmed | translation divergence |
  | does not confirm | anything else | unconfirmed | as before |
  | `outside` / `failed` | any | unconfirmed | a divergence only when Lean diverges from a captured TS value |
  | `timeout` | answers a value | unconfirmed | none (no TS value was captured: Lean side `outside`, reason `timeout/ok: …`) |
  | any | `harness` | as by the TS side | harness finding |

- **Findings.** `ReplayEvidence.findings` holds, in attempt order, the
  findings of every attempt: `translation-divergence` (the attempt's
  arguments, the request line, the comparator's kind and both sides' text),
  `harness` (the detail: a pair the comparator could not classify, or a
  settle the runner gave up, below) and `fault` (below). `ReplayEvidence.lean` and
  `request` are those of the reported attempt (the confirming one, else the
  first model's). Gating a report on a finding is not decided here (D-08).
- **Faults.** A runner fault is an unhandled promise rejection or an
  uncaught exception the module raised, which belongs to no call (D-06 A1).
  The port carries the faults of each attempt (`ReplayRun.faults`);
  `ReplayEvidence.faults` lists them across attempts, one entry per message
  per attempt, and each is also a `fault` finding. A fault never changes the
  verdict or the reason (a confirmed counterexample is still true), and a
  fault the runner observes is reported wherever the replay is (the
  evidence, the report row and stdout), so such a replay is not reported as
  a clean confirmation. **Limit.** Only a fault the runner observes is
  reported (EL-COMP-009 §8.3): one raised before the reply of the call, or
  by a timer, immediate or I/O request the module still holds when the call
  returns and that completes within the runner's 100 ms settle bound, measured
  from the start of the settle (replay runs every attempt in a fresh worker,
  which settles after its reply is finished). The settle never changes the
  attempt's outcome: a timer of the module that exits or blocks the worker
  during it leaves the TS side `returned` (or `threw`), and the death is a
  fault. A settle whose worker the machine did not run, or whose module blocks
  without the processor (EL-COMP-009 §8.5), is given up by the runner: nothing
  is known about the module, so the port carries it apart from the faults
  (`ReplayRun.undecided`) and it is a `harness` finding. A
  timer later than the bound, an `unref()`ed timer and anything raised after
  the attempt ends are not observable, so a replay whose module leaves only
  such a fault carries none and is reported as it would be without it.
- **Confirmation.** The module export is called once per attempt.
  - `threw` confirms (the bounded encoding has no throwing path).
  - `returned` is judged: for `spec` the real result must violate an
    ensures, for `no-fail` it must not be a safe integer.
  - `outside` never confirms. It is a call-stack `RangeError` (stack
    overflow is excluded by the realm assumption "bounded recursion depth",
    ADR-EL-012, so it is not a throw), or a result, or an argument the call
    left behind, carrying facts the structured clone erases (a class
    instance, an accessor, symbol keys, an array hole). The attempt is
    unconfirmed with the reason `outside the model: <reason>`.
  - `failed` never confirms. It is a runner failure (a module that does not
    load, a result or argument the structured clone rejects, a worker that
    died). The attempt is unconfirmed with the reason `replay failed:
    <reason>`.
  - `timeout` never confirms. The call did not finish within its budget; it
    is unconfirmed with the reason `replay failed: timed out after <n> ms`
    (the wording is unchanged; the status is separate).
- **Block and re-solve.** A havoc counterexample that no decoding
  confirms is not given up at once: the class of models whose every
  decoding was replayed (every value the model gives a bound parameter,
  fractions by their exact value) is excluded, and the query's havoc tier
  is solved again at the counterexample's depth, for a bounded number of
  rounds (3 by default). A position may stay fractional with another
  magnitude. Each new model is replayed as
  above; only a confirming execution makes REFUTED, and the evidence then
  carries the model that confirmed and the number of rounds. An unsat
  re-solve means only that no other class exists: the answer stays
  unconfirmed, never BOUNDED. An exact counterexample is never re-solved.
- **Unconfirmed** answers carry their reason: an exact counterexample
  (§6) that execution does not confirm is an encoder bug; a havoc one may
  be an over-approximation artifact. An `outside` or `failed` run is
  neither: its reason is the target's (above), and the block-and-re-solve
  rounds continue past it like past any other unconfirmed attempt.
- **`replayStatus`.** The TS side of the replay as a closed set a consumer
  may branch on (the `reason` is prose): `ok` and `thrown` (the real call
  returned or threw: the only statuses that can confirm), `outside`,
  `failed` and `timeout` (never confirm: the row is unconfirmed). It is
  independent of the Lean side's `outside`. `ReplayEvidence.replay.status`
  is this set; the T-RUN-02 value `error` is `failed`.
- **The report (`smt-analyze/4`).** `ts-lean analyze` writes, beside the
  `smt-analyze/2` fields (one bump after `smt-analyze/3`, D-10 §8; `/4` names the bench entries, below): `modules`, one
  `{path, tsirHash}` per analyzed module (the hash is `moduleHash`, sorted
  by path); on every REFUTED and unconfirmed row, after `result`, `lean` (the
  `LeanReplay` of the reported attempt), `findings` (each with its
  arguments as tsl-value/0 JSON and, for a divergence or a harness finding,
  the replay command `pnpm ts-lean drt --only <declaration id>`),
  `replayStatus`, and `faults` (`[{message, afterCall}]`, present only when
  the replay left some); and in `summary`, beside `queries`,
  `translationDivergences`, `leanSkipped` (rows per skip-reason class),
  `leanOutcomes` (rows per Lean side: `agree`, `diverge`, `outside`,
  `harness`, `skipped`, every key present) and `leanOutside` (the `outside`
  rows per reason, so an oracle that crashes on every attempt is visible),
  `replayOutside`, `replayFailed`, `replayTimeout` and `replayFaults`. These
  counts are over the function rows; every `bench.entries[i]` names the seeded
  function it judges, `module` (`bench.ts`) and `fn`, beside its `bug` (the
  declaration id is `v:bench.ts#<fn>`; the catalogue is `BENCH_CATALOGUE`,
  and `claimInvariants` rejects a ghost, repeated, missing or swapped entry,
  CCR-EL-238); the `--bench` entries carry their own
  `lean` (the Lean side of the seeded function's replay, from the bench's own
  oracle) and are not counted in `leanSkipped` or `leanOutcomes`. The
  report holds no time (the one-time oracle builds go to the timings file, as
  `oracleBuildMs` and `bench.oracleBuildMs`, outside every function's and
  entry's `ms`) and stays byte-identical across runs. stdout prints one line
  per finding under its row (`  fault: <message>` for a fault).
