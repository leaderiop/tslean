# EL-COMP-010 — SMT analyzer encoding (bounded)

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-010 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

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
compared with cast integers (`k < p < k + 1`) it does not. −0 is the
constructor `jsNegZero` (EL-COMP-006 §2). Integer payloads are unbounded.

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
`numCeil`, `numTrunc`, `numRound`, `numAbs` for `Math.floor`, `Math.ceil`,
`Math.trunc`, `Math.round` and `Math.abs` of one number; `>`/`>=` swap the operands,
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
- negation: −(k + f) is (−k − 1) + (1 − f), and `Math.abs` negates what is
  negative, −0 with it;
- a non-divisible quotient of safe integers is a fraction whose floor is
  the floor of a / b (rounding is monotone, and the quotient's distance to
  an integer, at least 1/|b|, exceeds half its ulp) and whose part is a
  havoc Real in (0, 1): the rounded quotient is not a / b;
- rounding a fraction k + f: `floor` k, `ceil` k + 1, `trunc` towards zero,
  `round` k + 1 when f ≥ 1/2 (ties up), else k; a zero from a
  negative fraction is `jsNegZero`.

On the table's `fail` rows (unsafe integer operand or result, rounded
fraction arithmetic) the operator
returns a **havoc** argument instead of guessing:

- the havoc value is an uninterpreted function of the operand values, one
  per operator (`hv_add`, `hv_mul`, …; the part of a quotient likewise,
  `hv_fdiv`). Congruence is sound because equal JsNum
  values denote equal JavaScript values,
  and it keeps `x + x === x + x`, or a result bound to `x` against `x`,
  exact;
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
  either operand order);
- the length of the shortest text of a template type that a parameter has
  (T-P6-678). With less no input would have the type, and every claim would be
  BOUNDED of none.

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
  the literal, `[]`) and is recorded in the evidence's `defaulted`. The
  default is the simplest value that certainly has the type (T-P6-639):
  `undefined` for an option that admits it, else `null`; the defaults of the
  members of a tuple; a record without the fields that can be left out; the
  first member of a union that has a value; an empty map, dictionary or set;
  the `Date` of 0; `undefined` for `unknown`. A function, a type that ts-lean
  does not know and a type each value of which holds another one have none:
  the counterexample is `not replayed`, with the reason, and nothing is
  called an encoder bug. A
  parameter the model binds to a value its type cannot hold (a JsNum that
  is not one, `jsNaN` for the literal type `1`, an integer no binary64
  value represents) is an encoder bug, never defaulted. Z3 prints a part it
  uses more than once under a name, `(let ((a!1 …)) …)`: every value is read
  with its names resolved, whatever its sort (T-P6-463). One of more than
  10,000,000 characters then, or in a form that is none of those below
  (`(ite …)`, `(_ as-array …)`), says nothing about the encoder: the
  counterexample stays unconfirmed, and its reason begins with `not
  replayed` and quotes the form. `jsInt n` (also
  `(- n)`) decodes to the number `n`, `jsNaN`/`jsPosInf`/`jsNegInf` to
  `NaN`/`Infinity`/`-Infinity`, strings from their UTF-16 unit sequences,
  arrays element by element, and a record `(mk:R v1 … vn)` to a plain
  object with R's declared fields (an unbound record parameter gets the
  record of its fields' defaults; one of more than 100,000 parts is not
  made, and the counterexample stays unconfirmed with that reason, T-P6-448).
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
  target (`the replay did not run`), or when Node cannot call the
  declaration with the values of a counterexample (`not replayed: <why>`,
  below). The oracle is built lazily, once per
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
- **The oracle is what its build made.** Before it is asked, `tsl-oracle` and what
  it was linked from are held against the traces of their builds (EL-COMP-013 §3). With a difference the
  run has no result: exit 5, the folder to remove is named, and no report is
  written. It is not one of the unavailable oracles, whose runs go on. The
  executable of `--oracle` is not looked at.
- **The root.** The repository that provides `TsLean` and `tsl-oracle` is
  `--root`, by default the one that the program itself belongs to, and never
  one found around the working directory (EL-COMP-013 §1.2). A root with no `lakefile.toml` is not an error of the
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
- **What Node cannot call (T-P6-628).** The target is asked once for each
  counterexample, before the first attempt, whether the model has a value for
  every input. It has none for a parameter that is a function (one that can be
  left out is left out, T-P6-639). Then nothing runs. Nor does it for a method or
  a get accessor that code outside the class cannot call (private, protected).
- **The object that a member is called on (T-P6-637).** The model gives the
  fields of the object of a method or a get accessor. A record with them has none
  of the members of the class, so the object is always one that a call makes: rule
  1 or 3 of the next point, never an object literal. Node calls the member on it.
  The object is of the class itself, so rule 1 asks nothing of other classes with
  the same fields. The front end tells a method from a static method whose first
  parameter is named `self` and has the type of its class; the TSIR has both alike,
  and the static one is called as it is.

  Lean's entry of a member takes the arguments of the constructor (EL-COMP-009 §8),
  so both sides make the object from them. Where a static method made it, Node alone
  runs, and the row says so.

  A verdict covers what it did before. `BOUNDED` holds for an object with any
  fields, so also for one that no call makes. `REFUTED` needs an object that was
  made. A claim that only such an object breaks stays `unconfirmed`.

  **The arguments of the constructor (T-P6-782).** Where no call is known that makes
  the object of the model, the solver is asked again. The inputs are now the
  arguments of the constructor in place of the fields, the object is what the
  encoding of the constructor returns, and the member runs on it. Its `requires`
  hold for them, and arguments for which it throws make no object. Those that the
  solver names are the first call that is tried, before the ones of rule 1 below;
  an exact model is taken before one of the havoc tier, up to three times. So
  `this.n = Math.abs(n)` and `this.ok = n > 0` are no limit. This query gives no
  verdict: only the run in Node confirms, with the same arguments on the Lean side,
  and that it has no model says nothing (`BOUNDED` is about the fields, as before).
  A constructor outside the encoded subset (a call, a `try`, a list literal) is
  not asked for, nor is one that code outside the class cannot call, and the
  search is the one of rule 1 alone. So it is for an object
  in a parameter, in another object, or that only a static method makes.
- **An input that holds an object that is not plain (T-P6-647, T-P6-648).** The
  model gives the fields of an object, for a parameter and inside a record, a
  list or a union. An object literal makes it if its type is plain: declared by
  an interface or an object type, with no class in it or among its bases. For
  any other object, the outermost first, a caller must be shown who has it:
  1. A call that makes it: the constructor of its class, else a static method
     whose result is the class, when code outside the class can call it (not
     private, not protected, not of an abstract class, exported) and its objects
     can be wherever the TSIR has the type: two class expressions with the same
     fields have one id there. The arguments
     that are tried are the fields of the model, the field with the name of the
     parameter first, then `undefined` and `null` where the parameter takes them,
     then `0`, `1`, `""`, `false`, `true` and `[]`; at most 256 calls per member.
     A field that holds `undefined` or `null` is no argument for a parameter that
     does not take it. An argument that
     is such an object itself is made by the same rule, up to four deep. The
     calls run in Node, and the object must have the fields of the model.
     The function then runs, in a new process state, on what the same call makes.
  2. An object literal, if the class has public properties and nothing else: no
     private, protected or `#` member, no method and no accessor. TypeScript
     takes one for the class.
  3. The nearest object that a call of 1 makes, the one with the most fields of
     the model. The model says nothing about a field that it does not need, and
     the constructor sets it. The input that runs, is judged and is shown is
     then the one with that object. It counts only if it confirms and the
     `requires` take it.

  The row of such an input has `made`: per object its place (`at`, as `r.v`),
  the `call` as JavaScript with the module of each class in it (`from`), or
  `literal` with the name of the class. The line on stdout says the same.
  When Node ran none of the calls, since the module does not load or the time was
  up, the row says why. When none of the three gives the object, nothing is confirmed: the row is
  `unconfirmed` with the name of the parameter and of the type, and further
  models are asked for, after an exact one too. What counts is the value: `[]`
  for a list of a class and `null` for `C | null` hold no object. Limits, where
  a real fault stays unconfirmed: a constructor that computes its fields,
  where the solver is not asked for its arguments (T-P6-782, above); an object in a map or a set; a member of a union by a tag that is itself a class
  with a hidden member; what TypeScript derives from such a class
  (`C & { … }`, an interface that extends it).
- **An input has values of the declared types (T-P6-678).** The TSIR says `num`
  for `1 | 2` and `str` for a template type and a branded text. A theorem over
  every number holds for `1` and `2`, but `NaN` for `1 | 2` refutes nothing. The
  front end says beside the TSIR what such a type has (`declaredValues`), for a
  parameter of a function or a constructor, a record field, an element, a key
  or a value of a map, an alias and a member of a union by `typeof`:
  - its numbers, or the texts and the holes (`string`, `number`, `bigint`) of
    the template. The solver gets them as facts of the input: the numbers as a
    disjunction; of a template how a text begins and ends, what it contains and
    its least length. So it looks for a counterexample inside the type. An
    argument of a call of the rule above is of the type too, its numbers first.
  - or that nobody can say it, with the reason: a brand, a hole of another type,
    a type with more than 1000 such parts, and a place where the TSIR has one declaration for several types that differ
    there (`{ n: 1 | 2 }` beside `{ n: number }`, `Box<1 | 2>` beside
    `Box<number>`). There a value that each of them has counts.

  The calls of a generic function that share one instance (`big<1 | 2>` and
  `big<number>` are `big__num`) pass their values to one function, so a value
  counts that any of them can pass. A field of an intersection has the values
  that every member allows: `{ n: number } & { n: 1 | 2 }` has 1 and 2.

  Every value of a model is compared with that. One that its type does not have
  does not count; the nearest one of the type runs in its place, and counts
  only if it confirms by itself. One of which nobody can say it is not run: the
  row is `unconfirmed` with the place, the value and the reason, and further
  models are asked for. A parameter that the model leaves open gets a value of
  its type. Limits, where a real fault stays unconfirmed: the types of the second point.
- **No input breaks a `requires` (T-P6-678, T-P6-681).** The contract of a
  constructor, a method, a static method and an accessor is read as that of a
  function is: over the parameters that the source has, and `__result`. It cannot
  name the object (`this`), and of a result that is a record nothing, as in a
  function; both are `TSL-E262`. A call makes an object only when the
  `requires` of its constructor or static method allows the arguments; one that
  cannot be evaluated does not count as kept. The numbers in the `requires` are
  tried as arguments. When none is allowed, the row names the member.

  A `requires` that was not read (`TSL-E260` to `TSL-E263`) says that the inputs
  are not known: the function is not replayed, the member is never called to
  make an object, not for the argument of another call and not for the
  nearest object either, and the row names it. So it is for **each function of
  the file**, unless the syntax tree shows whose contract it is. It shows that
  in three cases. The contract stands in a function: then it is of that one or
  of one inside it. A function stands directly below it, comments aside, also as
  an expression, as the value of the one variable or field, with its instances
  when it is generic, and with its implementation when a signature stands there.
  Or a class stands there that writes a member with a body: then it is of the
  functions of that class. In the last two cases a function that begins on the
  next line after something else counts too. An unknown form thus costs a
  verdict and gives no false one. An `ensures` alone allows every input.

  So it is too for a `requires` in the words of a comment, `/** @requires n >= 1 */`
  or `// @requires n >= 1` (`TSL-E264`, EL-COMP-008, which says what counts as one;
  T-P6-697). The row quotes the comment and gives its line. Any text
  counts that is not known to ask nothing.

  A constructor or a static method that can run a function with a `requires`,
  read or not, makes no object: the inner call can break that contract, and the
  fault is then in the maker and not in the function that gets the object. The
  row names both. Limit: such a maker is left out also where each inner call
  keeps the contract, so a real fault can stay unconfirmed.
- **Node runs the declaration that is judged (T-P6-643).** Its name is not
  enough: with `export { g as f }` or `export * from` another module, the
  export `f` is another function than the `f` of the module. A declaration
  that says `export` itself has the export of EL-COMP-009 §8. For any other,
  the front end reads the module's own statements `export { … }` without a
  `from` and `export default f`, types left out, and Node is asked for the
  first name that they give the declaration (`export { f as other }` is called
  as `other`); a member or an instance is asked for by the name of its class
  or its generic. A declaration that none of them names is `absent`, and
  nothing runs. A name that Node then does not find is `failed`, with a
  `harness` finding.
- **Nothing ran.** In all these cases no other input is tried, and the row is unconfirmed with the
  reason `not replayed: <why>` and `replayStatus` `failed`; it shows the
  model's input when that decodes. Nothing went wrong, so nothing is called a
  fault of ts-lean. Any other static method is replayed like a function.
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
  (§6) that execution does not confirm is an encoder bug, unless it was `not
  replayed` (above); a havoc one may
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
  entry's `ms`) and stays byte-identical across runs. **What was left out is on
  the terminal (T-P6-459).** After the rows, stdout says on how many replayed
  counterexamples Lean was compared (`agree` or `diverge`), and for the others,
  one line per cause, how many, of which functions, why and what to do; the
  bench has lines of its own, and what the front end refused is named as not
  analyzed, as are the corpus's modules outside `apps/`. A translator that
  throws on the program is a fault of ts-lean: the run goes on with functions
  read from the TSIR alone, says so with their names on standard error, ends with
  exit code 4 (EL-COMP-008, `TSL-E599`), and the report has
  `summary.translatorFailure` (`message`, `functions`), a key that is absent
  otherwise. `ts-lean report` prints the same lines from the `--smt` document.
  The exit code does not depend on the others. stdout prints one line
  per finding under its row (`  fault: <message>` for a fault).
- **The size of the report (T-P6-448).** Every value stands in the report and on
  stdout as EL-COMP-009 §5 says: large ones with each equal part once, and cut
  after 20,000 characters (`--value-limit <characters>`, at least 100, since a
  reader derives from the recorded result whether it is a safe integer). The
  texts of the program and of the tools (a thrown message, a reason, a request
  line) have the same limit. The rows with values take at most 100,000,000
  characters together: a row over that keeps its verdict, its reason and its
  replay command, its large values are cut to nothing, and a line on stdout says
  how many rows that are; a row of up to 4,000 characters always stays whole. A
  report that cannot be written all the same does not take the findings along:
  they are printed first, stderr says that the report was not written, and the
  exit code is 1 (`ts-lean drt` and `ts-lean report` do the same).
