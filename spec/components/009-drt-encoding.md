# EL-COMP-009 — `tsl-value/0` canonical value encoding

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-009 |
> | History | [the changes of the specification](../CHANGES.md), and the rows before them |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |

This document is the normative contract for the JSON encoding that carries
captured TypeScript values between the differential-testing (DRT) TS runner,
the Lean oracle, and the comparator (ADR-EL-014). Plain `JSON.stringify`
erases `-0`, collapses NaN and the infinities to `null`, cannot express
`undefined` or identity, and mangles lone surrogates; `tsl-value/0` exists so
those differences stay visible to the comparison. The reference encoders and
decoders are `packages/tsir/src/value.ts` (TS) and `lean/TsLean/Value.lean`
(Lean); the shared golden corpus `packages/tsir/test/value.golden.json` pins
both to the same cases.

## 1. Value forms

A canonical encoding is exactly one of:

| Encoding | Meaning |
| --- | --- |
| `{ "int": "<digits>" }` | an integral number, exact base-10 digits `-?(0\|[1-9][0-9]*)` (§6); never `-0` |
| `{ "negZero": true }` | negative zero (the payload is exactly `true`) |
| `{ "frac": "<decimal>" }` | a finite non-integral number: from TS its shortest decimal, from Lean its exact one |
| `"NaN"`, `"+Inf"`, `"-Inf"` | the IEEE sentinels |
| `true`, `false` | booleans |
| `{ "undef": true }` | `undefined` (the payload is exactly `true`) |
| `{ "null": true }` | `null` (the payload is exactly `true`), where a type names it: `null`, `T \| null`, `T \| null \| undefined` (T-P6-56, T-P6-632), or a value typed `unknown` (§4) |
| `{ "date": "<digits>" }` | a `Date` by its time value (T-P6-632): canonical digits (§6) of an integer of at most 8.64e15 in magnitude, the milliseconds since the epoch; `{ "date": "NaN" }` is the invalid date |
| a JSON string | a string with no lone surrogate, not spelled `"NaN"`, `"+Inf"` or `"-Inf"` |
| `{ "utf16": [units…] }` | a string containing a lone surrogate, or spelled exactly `"NaN"`, `"+Inf"` or `"-Inf"` (§3 rev 1.3), as UTF-16 code units — a wire form of a string, not a separate value (§3) |
| `{ "arr": [v…] }` | an array / list |
| `{ "rec": [[k, v]…] }` | a record, fields in declaration order, or a plain object that no type guides, its own keys in [[OwnPropertyKeys]] order; `k` is a JSON string, or `{ "utf16": … }` for a name that holds a lone surrogate (rev 1.44; no declared field has one) |
| `{ "map": [[k, v]…] }` | a `Map`, insertion-ordered entries |
| `{ "set": [v…] }` | a `Set`, insertion-ordered distinct values |
| `{ "variant": [tag, v] }` | a discriminated-union value, dispatched by tag (a boolean tag is named `"true"` / `"false"`, EL-COMP-005 §3) |
| `{ "ref": n }` | a shared reference to slot `n` of the nearest enclosing `{ "shared": … }` envelope |
| `{ "shared": { "slots": [v…], "root": v } }` | a captured root with shared identity slots |

JSON `null`, bare JSON numbers, and bare JSON arrays are not modeled values and
MUST be rejected by both decoders. The value `null` travels as `{ "null": true }`
and inhabits the type `null`, an option whose `none` is `null` or `both`, and
the type `unknown`; at any other type it has no encoding. `null` and `undefined` are two values in every place:
an option whose `none` is `undef` holds no `null`, and one whose `none` is `null` holds no `undefined`.
A `Date` has its time value and nothing else (EL-COMP-007 §10): two dates of one moment are one value, and a
property that a program put on the object is an erased fact (§8.3). An object of another class, or with the
prototype of `Date` and no time value, is no `Date`. JSON numbers occur only for UTF-16 code
units and slot indices — never for modeled values — so no encoding depends on
float precision. A tagged object MUST hold exactly one key; an unknown tag is
rejected.

## 2. Numbers, negative zero, and `frac`

Integral numbers travel as exact base-10 digit strings, so values beyond the
safe-integer range (for example `2^70`) survive byte-exact. Non-integral
numbers carry their shortest decimal. On the TS side both decode back to the
identical double.

-0 is a value of its own in the Lean value model (EL-COMP-006 §2). It travels as
`{ "negZero": true }` in both directions, and **the comparator treats it as another number
than `{ "int": "0" }`**: an answer of `-0` where the model has `0` is a divergence, at the
top and at any depth. A `frac` holds the value of its
double on both sides (EL-COMP-006 §1). Lean reads the decimal by the rule of JavaScript,
rounded to nearest and a tie to even, and refuses a text that names no fraction (`""`,
`"1.0"`). It writes the exact decimal `<digits>e-<k>` (`0.5` is `5e-1`), which `Number`
reads as the same double. **Two fractions are equal when they are one double**, however
they are written.

## 3. Strings

A string without lone surrogates, and not spelled exactly `"NaN"`, `"+Inf"`
or `"-Inf"`, encodes as a plain JSON string (any valid Unicode scalar
content, including astral characters). A string containing an unpaired
surrogate, or spelled exactly like one of the three IEEE sentinel strings
above (rev 1.3), encodes as `{ "utf16": … }` with one JSON number per UTF-16
code unit: a lone surrogate because JSON tooling cannot be relied upon to
carry it intact, and a sentinel-spelled string because its bare JSON form is
also the encoding of the matching number sentinel (§1) — a plain `"NaN"` is
ambiguous between the string and the number without external typing, and an
untyped reader (`fromJson`, the Lean decoder) always resolves that ambiguity
as the number. The unit values MUST be integers in `[0, 0xFFFF]`. Decoding
the plain form yields a scalar-value string view; decoding the `{utf16}`
form yields the exact code-unit sequence (EL-COMP-014 §1).

**One in-memory string (rev 1.6).** A decoded string is one value, whatever
wire form carried it: any UTF-16 code-unit sequence, lone surrogates included
(ADR-EL-009). `{utf16}` is only the canonical *wire* form of a string that
needs it; it is not a second kind of value, so `{"utf16": [97]}` and `"a"`
decode to the same string, and no reader unifies two string kinds. The
reference implementations hold it as a JS `string` (TS) and a `JsString`
(Lean), and each has one place where a string becomes units (`utf16Units` in
`packages/tsir/src/value.ts`). The encoder chooses the wire form: `{utf16}`
exactly when the string has a lone surrogate or is spelled like a sentinel,
the plain JSON string otherwise.

**Version policy.** A revision that only moves which of two already-valid
encodings is canonical — as this one does — keeps the name `tsl-value/0`:
every artifact either encoder has ever written for a sentinel-spelled string
(the bare string, or `{utf16}`) decodes to that exact string under both
revisions, so no committed artifact becomes unreadable. A revision that
makes an encoding decode *differently* than before — changing what a
previously emitted document means — is `tsl-value/1` and needs an
ADR-EL-014 amendment.

## 4. Records, maps, and sets

Records keep declaration order; the type-guided TS encoder omits an optional
field that is absent and encodes a present `undefined` field as
`{ "undef": true }`, so absence and `undefined` remain distinct. Map entries
and set members keep insertion order. Map and set keys are primitive values
encoded with the same value forms (ADR-EL-012's identity rule: primitives
only). A number key is never `-0`, because JavaScript makes it `0` when it comes in
(EL-COMP-015 SameValueZero): both sides read a key `{ "negZero": true }` as `0`, and
the comparator does not take one in an answer for `0`.

**The constants of a record.** A record leaves out each property that its type fixes to one string or boolean (EL-COMP-005 §3, EL-COMP-018),
one tag for each union that has it, and so does its encoding. At a union, `{variant}` names one of them, the tag of that union, which tells
the variant. The encoding has no place for the others, nor for any at the record alone, so the codec answers for them:

- a JavaScript value MUST have every one of them, of the same kind (`false` is not `"false"`), at the record and at each union that has it.
  A value with another, or without one, is no value of the type and has no encoding;
- a value decoded at the record or at a union of it, a value the DRT draws there, and an argument made from a counterexample (EL-COMP-010)
  MUST have every one;
- a declaration table that cannot say which unions have a record MUST NOT encode at it.

So a result or a thrown value of Node with another constant than its type says is `unencodable`, a divergence (§8.1), and never agreement with
the variant the model answers; an argument whose constant the call changed is a mutation (§8.3).

**A value typed `unknown` (T-P6-412).** Its form is read from the value, for no
type says more (`encodeUnknownAt` in `packages/tsir/src/value.ts`, `encUnknown`
and `decUnknown` in `lean/TsLean/Oracle.lean`; the carrier is
`TsLean.Unknown`):

| Value | Encoding |
| --- | --- |
| `undefined`, `null`, a boolean, a number, a string | as in §1 |
| an array | `{arr}`, each element a value typed `unknown` |
| a plain object, one whose prototype is `Object.prototype` | `{map}`: a string key and a value typed `unknown` for each own property, in the order of `Object.keys` |
| any other: a function, a symbol, a `bigint`, a `Date`, a `Map`, a `Set`, an instance of a class, an object without a prototype | none; the refusal names what it is |

- The form has what the model has: the own enumerable properties with a string
  key, and the elements of an array. What it leaves out of a value that Node
  returns (an accessor, a symbol key, a hole of an array) the runner observes
  (§8.3).
- `__proto__` and `constructor` are keys like others, and a decoder makes own
  properties of them. Two equal keys are refused.
- Key order is part of the value, integer keys first, since `Object.keys`
  shows it.
- `"toString" in v` is true of an object with `Object.prototype` and false of
  one without a prototype, so the codec gives only the first a form. A run does
  not see the second: the copy that the runner's worker sends has
  `Object.prototype` (§8.6, blind spots; T-P6-421).
- The carrier has a value `other`, of which it knows the `typeof` tag only. No
  decoder makes one. The encoder writes
  `{variant: ["TsLean.Unknown.other", tag]}`, which Node never writes, so a
  model that answers with one diverges.

So `{map}` stands for an object at `unknown` and at a dictionary type, and for a
`Map` at the type `Map`. The type at the position says which. Where no type
does, no value typed `unknown` is encoded (§7.3).

## 5. Shared references

A `{ "shared": … }` envelope resolves identity: `slots` are decoded and
resolved left to right, and a `{ "ref": n }` names the `n`-th resolved slot.
A slot MAY reference earlier slots only (the root any slot); a forward or
out-of-range reference MUST fail the decode on both sides. An envelope holds
exactly the keys `slots` and `root` and does not nest inside another
envelope. After resolution the root carries the values with references
substituted; the comparator compares the resolved root.

The TS decoder (`fromJson`) validates references but returns the envelope
**unsubstituted**; `resolveShared` (`@ts-lean/tsir`) is the one substitution.
The Lean decoder returns the resolved root directly (its documented
behaviour), so a Lean encoder never emits an envelope.

No request of the DRT holds the envelope: a drawn input is a tree, and which of
its objects are one object is a matter of the Node call (§8.7). The envelope is a
form of the encoding, pinned by the golden corpus (§6).

**How a value stands in a report (T-P6-448).** `ts-lean analyze` and `ts-lean drt`
write values through one function (`reportedValue`, `@ts-lean/tsir`), the same for
the file and the terminal. A value of up to 200 parts and 16 levels stands in its
plain form. A larger one stands as `{ "shared": … }`: each part that occurs more
than once is one slot, and so is a part with 16 levels below it, so no list of the
report is deep. It is a `tsl-value/0`: both decoders read it back whole. Its text is
what the terminal shows. When that has more than 20,000 characters, the report has
`{ "cut": { "begins": text, "written": n, "of": m, "sha256": h } }`: the first `n`
of the `m` characters of the text, and the hash of the value's JSON, so two values
that begin alike do not look equal. That is no `tsl-value/0`: both decoders refuse
it, `fromJson` with the reason, and a report with a `cut` that lacks one of the four
is refused (`claimInvariants`). Nothing is ever run on it: every replay, confirmation and shrinking has the whole
value. Equal parts are written once whether or not the program held one object
there; the oracle has no identity (§8.2), so it answers such a request as it
answered the whole one.

## 6. Round-trip and validation obligations

**Strict decoding.** Both decoders MUST reject malformed encodings instead of
guessing. In addition to the shape rules of §1, §3 and §5, the canonical
rules are:

- `int` digits match `-?(0|[1-9][0-9]*)` — no leading zeros, no `+`, no bare
  `-`, no empty body — and are never `-0`: negative zero is `{"negZero": true}`
  only (§2);
- the `{negZero}` and `{undef}` payloads are exactly `true`;
- the `{frac}` payload is a string: a decimal of the fraction (§2);
- `{utf16}` is an array of integers in `[0, 0xFFFF]`;
- a tagged object holds exactly one key; a `{rec}` key is a string, or the `{utf16}`
  form of one (rev 1.44); a
  `{variant}` payload is `[tag, v]` with a string tag.

**Laws.** For every value `v` and every canonical document `j`:

- **P1** `fromJson(toJson(v)) ≡ v` (structurally, `{shared}` envelopes kept);
- **P2** `toJson(fromJson(j))` is byte-equal to `j`.

A document is *canonical* when it decodes and re-encodes to itself
(`isCanonical`): a `{utf16}` spelling of an ordinary string, or a plain string
holding a lone surrogate, decodes but is not canonical. Both laws are pinned
by fast-check property tests (`packages/tsir/test/value.property.test.ts`).

**Reject list.** The golden corpus carries a `rejects` list of documents that
both decoders MUST refuse (TS: a `TslValueError`; Lean: `none`); the Lean
mirror holds one `#guard … isNone` per entry. The list includes
`{"int":"007"}`, `{"int":"-0"}`, `{"int":"+1"}`, `{"int":""}`,
`{"negZero":1}`, `{"undef":false}`, `{"utf16":[70000]}`, `{"utf16":[1.5]}`,
`{"int":"1","x":2}`, `null`, `[1]`, `3`, `{"ref":-1}`, a forward `{shared}`
reference and `{"rec":[["a"]]}`.

The golden corpus MUST keep both decoders aligned: every case decodes and
re-encodes to the same canonical form on each side, and the committed Lean
mirror `lean/TsLean/Tests/Value.lean` is checked against the corpus by
`pnpm check` (vitest freshness plus `lake build`). Every committed tsl-value
artifact decodes under the strict `fromJson`.

## 7. The Lean oracle protocol

The Lean side of a DRT comparison is the executable `tsl-oracle`
(`lake build tsl-oracle`, root `lean/TsLeanCorpus/Oracle.lean`). It runs the
**generated definitions themselves** — the constants the proofs are about, with
no `implemented_by` substitute and no re-implementation — on decoded
`tsl-value/0` arguments. The per-module oracles
`lean/TsLeanCorpus/<Module>/Oracle.lean` and the root are generated with the
corpus by `scripts/gen-corpus-lean.mjs` (`packages/translate/src/oracle.ts`);
the shared runtime is `lean/TsLean/Oracle.lean`, and its Effect half (§7.6) is
`lean/TsLean/Lib/EffectOracle.lean`, beside the Effect adapter: the core
runtime never imports `TsLean.Lib.Effect` (INV-EL-021).

### 7.1 Requests

One process serves many requests. Each stdin line is one JSON object
`{"fn": "<id>", "args": [v…]}` where `<id>` is the TSIR declaration id of a
function or module constant (`v:<module path>#<name>`) and each `v` is a
`tsl-value/0` value (§1), one per declared parameter (none for a constant), and,
for an Effect function or constant, one more: its services script (§7.6). The
oracle answers every request line with exactly one stdout line and flushes it;
blank lines are ignored and end of input ends the process.

### 7.2 Outcomes

An answer line is exactly one of:

| Answer | Meaning | Compared? |
| --- | --- | --- |
| `{"ok": v}` | normal completion with the encoded result | yes |
| `{"throw": v}` | a JavaScript exception (`JsFault.thrown`) with the encoded thrown value | yes |
| `{"okPost": [v, [p₁, …, pₖ]]}` | normal completion of a **backward-mode** declaration (one that writes parameters it uniquely owns, EL-COMP-007 §4; `JsResult (E × P) (R × P)`): the encoded result `v`, then the post-state of each of its `k` mutated parameters (the parameters its effect summary declares mutated), in parameter order, each encoded by that parameter's own value form (§7.3) | yes — the result and every `pᵢ` |
| `{"throwPost": [e, [p₁, …, pₖ]]}` | a JavaScript exception thrown by a backward-mode declaration: the encoded thrown value, then the same post-state **as it is at the throw** (JavaScript preserves a partial mutation; the post-state on the throw path is part of the backward function, ADR-EL-012) | yes — the thrown value and every `pᵢ` |
| `{"fail": "<reason>"}` | execution left the verified model (`JsFault.model`): `unsafeNumber`, `nonIntegral`, `unsupported`; or `input:<reason>` when an argument cannot enter the model faithfully (§7.4) | no — outside the model |
| `{"none": "external" \| "divergence"}` | the run returned `none`: `external` when the function's call closure reaches an unmodelled library operation (an `opaque` whose compiled default is `none`; the model leaves the value undetermined), `divergence` otherwise (the model denotes ⊥) | no — outside the model |
| `{"error": "<message>"}` | the request itself is wrong (unknown id, wrong arity, a malformed or ill-typed argument, a declaration with no oracle and why); nothing ran | never — a harness defect |
| `{"success": v}` | an **Effect function**'s run (§7.6) succeeded with `v`, encoded at `A` | yes |
| `{"failure": e}` | an Effect function's run failed **typed** (`EffFault.fail`) with `e`, encoded at `E` | yes |
| `{"defect": d}` | an Effect function's run died (`EffFault.die`) with the untyped payload `d` | yes |
| `{"unscripted": c}` | an Effect function's run called a port operation with an argument list its services script has no reply for; `c` is `{rec: [["key", k], ["op", o], ["args", {arr: …}]]}` | yes, never an agreement — when `c` names an **argument-checked** operation (§7.6 Decision 2: no default, rows exactly the calls Node made to it in the same case) it is a `divergence` (§8.1): the model called the port with an argument list Node did not use; for any other operation it is a gap in the script the harness built, a `harness` failure (§8.1), never a silent skip |

A declaration is answered with `okPost` / `throwPost` exactly when it is a
backward-mode declaration, and with `ok` / `throw` otherwise; the two never mix
for one declaration, and the post-state is always `k ≥ 1` values (one per
mutated parameter). The payload of a post answer is a two-element JSON array,
`[value, [post…]]`, not a `tsl-value/0` value: each element of it is a value
(§1). A `fail` and a `none` carry **no** post-state, on either path: a model
fault or a divergence leaves the verified model, so the post-state of the
partial run is not part of the model (ADR-EL-007, ADR-EL-014), and their absence
is never a harness defect. The one-key rule holds for the new answers as for the
old: `okPost` and `throwPost` are two more keys, never a second key beside `ok`.

These shapes MUST stay distinct: a model failure, a returned `none` or a
request error is never reported as a value. A divergence that the compiled
code performs (a `partial_fixpoint` recursion that never returns) produces no
answer; the runner's per-call timeout classifies it `div?` (outside the model)
and restarts the process. A process that dies (an exhausted native stack)
answers nothing for that request and is classified and restarted the same way.
A function that cannot throw is run at `ε := Empty`, so no `throw` answer can be
fabricated for it.

**A compiled answer and the model (T-P6-315, T-P6-354).** The oracle runs compiled code,
and the compiler of the pinned Lean (4.34.0) takes a `partial_fixpoint` for a
function that always ends ([Lean issue 16887](https://github.com/leanprover/lean4/issues/16887)).
Where it infers that such a recursion can only give `some (ok _)`, it removes
the other branches at each call, and then may remove the call: the compiled code
would answer with a value where the generated definition is `none`.

So the translator writes `TsLean.mayNotEnd` as the first statement of each
recursive function. In the model it is `pure ()` (`mayNotEnd_eq`, a `simp`
lemma, and `mayNotEnd_spec` for `tsl_vcgen`). It is defined by a function that is
not inlined and returns its argument, so the compiler knows nothing of its
outcome, therefore nothing of the outcome of the recursion, and the call stays.
The statement stands before the recursive call, so a call in the last place stays a
jump, and it is computed once in a run of the process. `TsLean.Loop.run` needs
none: the compiler does not know its body. No attribute of the compiler
(`@[extern]`, `@[implemented_by]`, `set_option compiler.*`) takes part (INV-EL-003).

What may be concluded:

- **From an answer.** The generated definition has this value for these
  arguments. This trusts the compiler, as each answer of the oracle does.
- **From an agreement.** Node and the model give the same value. A translation
  defect that only makes the model run for ever gives no answer, so the case
  is `outside` and never an agreement.
- **From an answer where Node does not end.** Never an agreement. A Node call
  that exhausts its stack, which is how a JavaScript recursion that never ends
  finishes, is `outside`; one that uses its whole budget is a `divergence`
  (§8.1).
- **For a proof, nothing.** The kernel computes with the definition, not with
  compiled code. `native_decide`, `bv_decide` and `Lean.ofReduceBool` would
  carry a compiled answer into a theorem, and the Lean audit refuses each
  (INV-EL-003): on this Lean, `native_decide` proves the opposite of a theorem
  the kernel accepts, for a recursion that is written by hand without the statement.

`packages/cli/test/compiled-fixpoint.test.ts` pins each of these on a
translated program. A change of `lean-toolchain` that turns a row red changes
this section.

### 7.3 Codecs

Decoding is guided by the TSIR types of the declaration, not by the Lean type,
and the guide is the type's **value form** (`@ts-lean/tsir` `ValueCodec.form`,
the one place that decides whether a type has a `tsl-value/0` encoding): the
translator does not decide encodability, it renders the form. Numbers,
strings, booleans and `undefined` decode into `JsNum`, `JsString`, `Bool` and
`Unit`; a `void` decodes from `undefined` into `TsLean.JsVoid`, which says nothing of the value, and
`JsVoid` encodes as `undefined`; arrays, tuples, `T | undefined`, `Map` and `Set` into `List`,
products, `Option`, `JsMap` and `JsSet`; string-literal unions and literal
types accept only their members; a record decodes from `{rec}` with declared
fields only, each at most once and every required field present; a
discriminated union decodes from `{variant}` by tag; a union of primitive members (`typeofUnion`, EL-COMP-005 §3)
decodes by the encoding's kind (a string, a number encoding, a boolean, a list `{arr}` for its array member, `tsir/0.16`, a `{rec}` for its record member, `tsir/0.18`)
to the constructor of the member of that kind, at that member's own codec (an enum member accepts its members only, a literal member its value, a record member its declared fields), and encodes as the
member it holds, with no wrapper; a `lib`/`opaque` value
passes through as `TslValue`. Encoding is the exact inverse and emits a record
in the declaration's field order (§4). The Lean primitives (`encNum`/`decNum`
..., the tuple combinators, `KeyKind`) are hand-written in
`lean/TsLean/Oracle.lean`; `packages/translate/src/codec.ts` renders a form to
terms over them.

The record and union codecs are emitted **in the module's own Lean file**, in
`namespace <Module>.Codec` after the module's types and before its functions:
a plain `def` outside a recursive type group (so a proof over a throw path can
unfold it), one `mutual` block of `partial def`s per recursive group
(`@ts-lean/tsir` `groups.ts`). Because two record declarations of one
structural shape are one Lean type (the canonical record shapes of
`lean/TsLeanCorpus/Shapes.lean`) while their field orders may differ, the
codecs are named per declaration (`<Module>.Codec.enc_<decl>`, `dec_<decl>`),
not type-class instances per Lean type. The per-module oracle file references
them and defines none. A declaration whose own codec is refused gets a
`-- no codec for <name>: <reason>` line in the block, the reason being
`ValueCodec`'s text byte for byte, and so does every declaration that mentions
it. Of a reason longer than 1,000 characters, which a long chain of declarations
gives, the text has the beginning and the end. A Lean `String` cannot hold a lone surrogate, so a field name, a tag or a
member holding one is the one refusal the Lean spelling adds to the form's.

**Post codecs.** The post-state of a mutated parameter is encoded by the
codec of that parameter's declared type, the same term that decodes the
argument (`TsLean.Oracle.observeBackward`'s `encPost` is the mutated parameters'
encoders in parameter order, one value for one parameter and a tuple pattern for
several). A mutated parameter whose type has no form refuses the declaration's
entry with the form's refusal text, like any other parameter (below). The Node
side encodes `argsAfter[i]` (the structured clone of the argument after the
call, on the return and on the throw path alike) at the same type.

A declaration whose type has no `tsl-value/0` form (`bigint`, a union of primitive members with a `bigint` member,
function values, a regular expression, an alias-only cycle, a
refused declaration, `unknown` where no codec reaches it) has no oracle (a parameter that is itself a function has answers, §8.7): its entry answers `{"error": "no oracle
for <id>: <reason>"}`, and the generated dispatch table reports the reason. `unknown` has a
codec alone, in a list, a tuple, an option, a record and a union, and as the
value of a map. It has none as an element of a `Set` or a key of a `Map`, where
the identity of an object would count, nor in a function or a library type.

A value thrown under the opaque error carrier `TsLean.TslValue` is encoded by
the same terms (a thrown record, a union, or a list, tuple, option or map of
them is not refused). The Node side captures such a throw without a type
(`ValueCodec.encodeUntyped`), so the Lean encoder is the structural flavour: a
record is written with the constants that its structure leaves out (EL-COMP-018, *The constants of a type*), at every
depth, and a union value is its variant's record, the tag among its constants, not `{variant}`. Two values that differ
in a constant only are two thrown values. A string-keyed plain object (`Record<string, V>`) is written
as the object it is, `{rec}` of its own entries (`TsLean.Oracle.encDict`), at every depth, since no type says there that it is no `Map`;
at its type both are `{map}`. Lean holds a name with a lone surrogate in `TslValue.dictV`, as a field name of `recV` is a `String`; an
object with no such name is always a `recV`, so one value has one term. The typed encoder and the decoder have the fields only: the type says the
constants. Where two unions give one record two tags in one field, the union puts its own back
(`TsLean.Oracle.encTagged`, `encTaggedWith` for a boolean). A type with no form is `TSL-E509`,
so is one that holds a `null` of a `T | null` or a `Date` (T-P6-632): Node's encoder without a type reads neither, and the model of a caught value knows no nil but `undefined`,
and so is one that holds an `unknown`: `TsLean.Oracle.encUnknown` writes a plain object as `{map}`, and Node's encoder without a type as `{rec}`.

### 7.4 What the model cannot represent

The comparator applies these equivalences, and only these, when it compares an
`ok`/`throw` answer with the TypeScript capture:

- `{"negZero": true}` equals `{"int": "0"}` (§2).
- Two `{"frac": …}` are equal when `Number` reads both decimals as one double (§2).
- An optional record field (`name?: T`) is one `Option` in Lean: an absent
  field and a present `undefined` both decode to `none`, and `none` encodes as
  an absent field. The comparator treats an optional field that is absent as
  equal to one holding `{"undef": true}`. Compared **without** a declared
  record (a value thrown under the opaque error carrier has no type to read the
  optional fields from), the same equivalence is read from the Lean side's
  encoding: Lean omits an optional field that is `none`, so a field holding
  `{"undef": true}` on the Node side that the Lean record lacks equals absent.
  The converse (a Lean `undef` the Node record lacks) and any other one-sided
  field are mismatches. What this admits that a typed comparison would not is
  a Node-only `undefined` field the Lean record does not declare at all: the
  same model value (`undefined` is absence, in JSON and in Lean).
  **A thrown dictionary** (§7.3) is such a `{rec}` too, and there the two rules
  are a blind spot of the gate: rows are compared by name, so a Lean answer with
  the keys in another order agrees, and so does one that lacks an entry which is
  `undefined` in Node. For a dictionary neither is the same model value. The
  exact JSON guards of `packages/translate/test/thrown-dictionary.test.ts` hold
  both instead.
- Two map keys or set members that are both fractions are not compared by
  the model; such an argument answers `{"fail": "input:nonIntegral"}`.
- An engine limit on the TS side (a `RangeError` for an exhausted call stack)
  is not ECMAScript semantics and is classified outside the model, like `div?`.
  So is a value that is too deep for Node to pass between the program's thread
  and the runner (`node-stack`, T-P6-598): the structured clone uses the stack,
  and bears some 1,200 to 2,400 records, each in the one before, by the version
  of Node. Our own walks over a value use no stack, so no depth is a
  divergence, a harness defect or a wait.
- **A value that has no end when it is written out** (T-P6-831). The encoding is
  a tree: an object that is there twice is written twice. So an object that holds
  itself has no encoding, at its type as without one, and a value of more than
  4,000,000 parts (`PART_LIMIT`: each number, text, key, list and record
  counts, wherever it stands) has none either: 40 levels that each hold the next
  one twice would be 2^40. As an argument such a value is no case. As what Node
  gave, a value that holds itself has left its declared type, which is a
  difference; one with too many parts is not known, and the case is `outside`
  (`node-size`). What is certain beside it stays a difference (`shape`): an
  argument that the function is not declared to write had an encoding when it was
  given, so one that is too large after the call was changed by it.
- Lean writes the first 10,000 levels of a value (`TslValue.toJson`), and
  `null` for what lies at the next one. That `null`, at that place only, says
  that the value there is not known; a `null` anywhere else is a protocol
  violation. The levels that Lean wrote are compared like any other value, so a
  difference in them, another channel or a different post-state is a
  divergence. Only a case with no difference there is outside the model, as
  `lean-depth`, since nothing is known of the rest.

### 7.5 The differential probe

`packages/drt/src/probe.ts` is the one operation "run one input on both
sides and classify the pair": the real TypeScript on the one runner
(`tsrunner.ts`) and the Lean oracle (one long-lived process per probe,
pipelined, with the timeout and restart rules of §7.2), compared by the §8
comparator. `run(fn, args)` takes the JS arguments the real call receives,
encodes the request line from them at the declared parameter types, and
never rejects. The Lean side is skipped, with its reason, when the function
has no oracle entry, when an argument has no `tsl-value/0` form (the
argument is named; the TS side still runs and returns) and when the oracle is
unavailable; `runCase(fn, c)` is the DRT form (one generated case, both sides
receiving its own encoding). The probe's isolation (`per-call`: a fresh
module for every call; `per-module`: calls share it) governs the TypeScript
module state; a run also reports an oracle process that wrote an answer line
with no request pending (§7.2: answers cannot be paired with requests), once,
on the call it was read with; a fresh oracle process is a fresh probe. DRT's confirmation,
shrinking and time-sensitive re-run (§8.5) open a probe with per-call
isolation and a fresh oracle process per re-run; SMT replay (EL-COMP-010 §7)
opens one probe for a run and maps its two sides onto its own port. A run of
the probe also carries the runner faults that surfaced while its call ran
(§8.3, with the limit stated there); they are never part of the verdict. An
oracle executable that cannot be started at all (missing, not executable) is
a `crash` answer whose detail begins `oracle could not start:`; the probe keeps
that answer, so DRT counts it as `outside: crash`, and a consumer that must tell
"the oracle never ran" from "the oracle died" (SMT replay, EL-COMP-010 §7) reads
the detail.

### 7.6 Effect functions

A function whose result is `Effect<A, E, R>` (a module constant of that type
alike) is `JsResult ε (TsLean.Lib.Effect.EffM R E A)` in the model
(EL-COMP-011 §2, §10): the call may throw before an Effect exists, and the
Effect is a function of the **services record** `R` (one field per port key,
each an operations record; `R = never` is `Unit`). Its oracle entry answers the
**run** of that Effect, not the Effect as a value (an Effect has no
`tsl-value/0` form). `translate().oracle` marks the entry with `effect`
(`success` = `A`, `failure` = `E`, and the ports of `R` with each operation's
parameter types and channels, and each port's data fields), which is what the
harness samples replies and data values from.

**Request.** The arguments as in §7.1, then one more value, the **services
script**: a record holding exactly the port keys of `R` (the empty record when
`R` is `never`); each port a record holding exactly its operations and its
required data fields (below); each operation a script `{rec: [["replies", {arr: [row…]}], ["default", r]]}` (both
fields optional), a row `{rec: [["args", {arr: [v…]}], ["reply", r]]}`. A reply
`r` is the Node stub's `StubReply` (`packages/drt/src/effect.ts`) as a value:
`{rec: [["k", "succeed"], ["value", v]]}` (at the operation's `A`), `{rec:
[["k", "fail"], ["error", e]]}` (at its `E`) or `{rec: [["k", "die"],
["defect", d]]}` (untyped). A port or an operation the script does not bind, an
undeclared one, a reply at a `never` channel and a row whose arguments do not
inhabit the operation's parameter types are malformed (`{"error"}`): on Node a
port the stubs do not bind is the runtime's own `Service not found` defect, so
the two sides would not run the same `R`. An operation is admitted only as a
required function returning `Effect<A, E>` with no requirement of its own;
any other port shape is refused (`{"error": "no oracle …"}`).

**Port data fields (T-P5-21).** A field of a port's operations record that is
not a required function is a **data field**. A required data field is part of
the script: the port's record carries its value under the field's name, encoded
at the field's type; the oracle decodes it into `R` (a value that does not
inhabit the type, or a missing one, is malformed), and the Node stub binds the
same value, decoded by the codec, in the port's record. The harness samples one
value per case, as for an argument; it is in every request, so it is judged
`outside` like an argument (§8.6). A data field with no value form (§7.3: a
function, an Effect, a `bigint`, …) refuses the entry, the reason naming the
field. An **optional** field (`name?: T`, a data field or an operation) is
**absent on both sides**: the oracle's `R` holds `none`, no Node stub binds it
(reading it gives `undefined`), and the script carries nothing for it (a script
that does is malformed, like an undeclared operation). Absence is one sound
point of the quantification over `R`: the model's proofs hold for every
handler, and a handler that leaves an optional field out is one of them; a
computation that reads the field sees `none` and `undefined` alike. Before
T-P5-21 every such port was refused ("not a required function"), so
`SignatureHistory.signaturesFor` and `signatureCount`
(`fixtures/apps/signature-history.ts`, the optional `name` of
`SignatureHistoryShape`) had no run.

**The pure `R`.** The oracle builds `R` from the script: an operation called
with an argument list encodes it at its parameter types and answers the reply
of the row with the same **model image** (a row's arguments are decoded at the
parameter types and encoded again, §2), else the
default. Two rows with one model image and different replies are outside the
model (`{"fail": "input:portReplyAmbiguous"}`). A call that no row and no
default scripts dies with a sentinel defect (a `variant` tagged
`tsl:unscripted-port-call`, which no translated thrown value has: those are
structural, §7.3) that no combinator catches (a defect propagates, EL-COMP-011
§2), and the run answers `{"unscripted"}` naming the call. The script's
decoding, the pure `R` and the classification of the run are
`TsLean.Lib.EffectOracle` (`decOpScript`, `callOp`, `observeEffect`); a
per-module oracle with an Effect entry imports it, any other does not.

**Answer.** `{"throw"}` when the call throws before an Effect exists (Node's
`threw`); else the run's `{"success"}`, `{"failure"}` or `{"defect"}` (§7.2),
never coerced into one another; a model failure or a returned `none` at either
stage is `{"fail"}` / `{"none"}` as in §7.2. A typed failure is encoded at `E`
like any value (a tagged error is the record of its fields plus `_tag`, as the
Node runner reads it, EL-COMP-011 §6).

**An Effect `Option` or `Result` on a channel (T-P5-18).** When the success
channel `A` or the failure channel `E` is an Effect `Option<T>` or
`Result<T, F>` (`Option T` and `TsLean.Lib.Effect.Either F T` in the model,
EL-COMP-011 §4), through aliases, the value is encoded as the **tagged
record** the Node runner reads the runtime value as: `{rec: [["_tag",
"None"]]}`, `{rec: [["_tag", "Some"], ["value", v]]}` (`v` at `T`), `{rec:
[["_tag", "Success"], ["success", v]]}` (at `T`) or `{rec: [["_tag",
"Failure"], ["failure", f]]}` (at `F`), the tag first. A payload that is itself
an Effect `Option`/`Result` is encoded the same way; any other payload by its
own value form (§7.3), a `never` payload by the empty carrier. The Lean
encoders are `TsLean.Lib.EffectOracle.encOption` and `encResult`. On Node an
`Option`/`Result` instance keeps its `_tag` on its prototype (effect
4.0.0-rc.117), so a structured clone would keep only the own key (`value`,
`success`, `failure`) and `Option.some(undefined)` would capture as
`Option.none()` plus one key; the runner therefore reads every `Option`/`Result`
inside an Effect outcome (the success, the failure, a defect value, an argument
after the call, a port call's argument) as its tagged record in the worker, at
any depth, and reports no erased fact for it. `encodeEffectChannel`
(`packages/drt/src/effect.ts`) encodes such a capture at the channel's declared
type and rejects (`TslValueError`) a value that is not exactly the tagged record
the type needs (an unknown tag, a missing or extra key). `Some(undefined)` and
`None` never encode alike: the tag differs.

**Decision 1: reply sequences (T-P5-14).** A Node stub answers a scripted
**sequence** of replies, the last repeating; a field of the model's `R` is a
pure function, which answers the same reply to the same arguments however
often and in whichever order it is called. A sequence of more than one reply
therefore has no faithful counterpart in the model, and the script answers one
reply per argument list's model image. A comparison runs Node with one-reply
sequences (or, when a reply must depend on the arguments, rows keyed by
argument) and the oracle with the same replies: the two `R` agree on every
call. The alternative, an `R` that threads a call counter, would change the
type of every translated port operation and the meaning the proofs are about.

**Decision 2: the port-call log (T-P5-14).** Node records `portCalls`; the
oracle keeps **no log**. In the pure model the calls a run makes to `R` are
not part of its meaning except through their replies (`EffM R E A = R → …`),
and the compiled oracle may share or reorder pure calls, so a log read from it
would compare compiler choices, not the model: a source of spurious
divergences, with no model statement to back it. The arguments of the calls
are observed through the script instead. An operation is **argument-checked**
in a case when its script has **no default** and its rows are exactly the calls
Node made to that operation in the same case (each row's arguments the call's
`portCalls` arguments, its reply the reply Node's stub gave; an operation Node
never called has no rows). A call the model makes to an argument-checked
operation with an argument list Node did not use is then `{"unscripted"}`
naming it, and that answer is a **divergence** of the arguments (§8.1
`divergence`), never skipped (when Node did not finish, a divergence of the
timeout, §8.1). An `{"unscripted"}` naming an operation that is
not argument-checked (it has no default, and its rows were not built from
Node's calls of the case) says only that the harness's script did not cover the
run: it is a **gap in the script**, a `harness` failure (§8.1), never an
agreement and never a silent skip. An operation with a default never answers
`{"unscripted"}`. A call Node made that the model does not make leaves that
reply unread (seen when its reply is varied). Call order and multiplicity stay
out of the oracle's reach, as they are out of the model's.

**Still refused.** An Effect value where it is not the run's result has no
form: an argument or a record field typed `Effect` (`codecOf`'s
`EFFECT_NO_CODEC`); an Effect `Option`/`Result` value inside another value on
a channel (an array, a tuple, a record field: those positions are read by the
value forms of §7.3, which have no `Option`/`Result` form) and on a port
operation's channel (a scripted reply would reach the Node program as a plain
record, not as an `Option`/`Result` instance), both `EFFECT_DATA_NO_CODEC`. A backward-mode
Effect function is refused too.

## 8. The comparator and the DRT gate

`ts-lean drt` (`packages/cli/src/commands/drt.ts`; engine
`packages/drt/src/run.ts`, comparator `packages/drt/src/compare.ts`) runs
every exported declaration that has an oracle entry on seeded inputs, in
Node (the real TypeScript module) and in the `tsl-oracle`, and puts each case
in exactly one bucket. A declaration that is not exported, has no oracle
entry (§7.3) or no generator is listed as not run, with the reason; it is
never counted. A member of a class (the front end names it `Class.member`: the
constructor `Class.constructor`, a method, a get accessor or a static, T-P6-09)
is not a module export, but Node reaches it through its class, by the name of the
class or as the default export, so it runs when the class is exported (T-P6-610):
`Class.constructor` is `new Class(…)`, and a static method is called on the class.
A method and a get accessor need an object. A caller has only those that the
constructor makes, so a case holds the arguments of the constructor followed by
those of the member, and both sides make the object from them. For that a method and
an accessor have a second oracle entry, under the key `<declaration id> on a new
object`, which runs the constructor and then the member; what stops the constructor
is the outcome of the call. A class that writes no constructor and extends one of the program takes the arguments of
its base's: `Class.constructor` calls that one and then runs the initialisers of the class in order (T-P6-657). The first entry, over a given `self`, stays for `analyze`,
whose counterexample is a record. Where `new` gives the fields no value (`readonly x!: number`; the TSIR says it with
`noConstruction`, EL-COMP-005 §3, T-P6-659), the second entry takes a record of the class in place of the arguments of a
constructor. In Node the object has the prototype of the class and the fields of the record as own properties, each defined and not assigned, in the order of
their declaration; no code of the class makes it. The report counts such a case under the situation `fields-filled`, never under
`class-member`, and says it beside each divergence. The model claims the member for every record of the type, so a divergence on one is a
divergence of the member, also where the program makes no such object. The second entry is refused, and the member is listed
as not run with the reason, where the model has no constructor and the TSIR does not say that `new` gives the fields no value (code that gives
them one is refused, or it is not known), where the constructor or the member writes an object that it is given, where the member gives an Effect, and where the two throw
values of two types.
Node compares what the object holds before and after the member, to its end: the own keys and their values, and the
entries of the maps and sets. A change is a `shape` divergence, since the model has no such write. A private
`#` field cannot be seen, and each case calls one member once on an object of its own.

Node calls a declaration through the module export named by its oracle entry's
`exportName`: its own name, except for a plain function declared `export default
function f(..)` (a TSIR function with `defaultExport`, `tsir/0.12`, EL-COMP-005 §2),
which the module exports only as `default`, so Node calls `default` (a member `C.m` of an `export default class C` is
`default.m`, since another class may be exported as `C`, T-P6-643); and except for a monomorphized instance `f__<key>`
(a TSIR function with `instanceOf`, `tsir/0.11`, EL-COMP-005 §2), which the
module never exports: Node calls the export of its generic, `f`, or `default`
when the module exports the generic as its default export, with the
instance's arguments, and the answer is compared with the instance's own
oracle entry (`v:<module>#f__<key>`). Type arguments are erased at run time, so
the generic called with arguments of the instance's types is the instance. An
instance is exported exactly when its generic's statement is; a generic
exported only through a list or under an alias (`export { f as g }`) leaves
its instances not exported, listed as not run like any such declaration.

### 8.1 Buckets

| Bucket | When | Gate |
| --- | --- | --- |
| `agree` | both sides completed the same way (`ok`/`ok`, `throw`/`throw`) with values equal under §8.2 and, for a backward-mode declaration, the post-state of every declared-mutated parameter equal under §8.2, and Node showed nothing §8.3 lists; for an Effect function, both runs on the same channel (`success`/`success`, `failure`/`failure`, `defect`/`defect`, or `throw`/`throw` before an Effect exists) with values equal under §8.2 (*Effect functions*, below) | counted |
| `outside` | the Lean answer is `fail`, `none`, no answer within the timeout (`div?`) or a dead process (`crash`), whatever Node did; or Lean answered with a value of more levels than it writes and nothing differs in those it wrote (`lean-depth`, §7.4); or Lean answered and Node exhausted its call stack (`RangeError: Maximum call stack size exceeded`, §7.4), or gave a value of more parts than are written out (`node-size`, §7.4); or Node's run read the host clock (`clock-read`, *Clock reads*, below) | counted, never a pass; a count above the outside pin fails (§8.6) |
| `divergence` | any other outcome pair: `ok`/`throw` either way; unequal values; a JavaScript `Error` object thrown by Node (the model has no Error value, so it equals no Lean value); a Node call that does not finish while Lean answers; a Node result, thrown value or post-state with no `tsl-value/0` form at its declared type; equal values whose post-state of a declared-mutated parameter differs (`post/ok`, `post/throw`, §8.2); equal values with a §8.3 observation; for an Effect function, the two runs on different channels, unequal values on one channel, or an `unscripted` answer naming a declared operation (below) | fails |
| `harness` | the oracle answered `error`, or a line that is not one of the §7.2 shapes; the Node runner could not run the call (module load, missing export), or gave up a call or a settle whose worker was not seen to use its budget (§8.5); the sample does not inhabit its declared types; an oracle answer whose post-state does not match what the declaration declares (below); an Effect run answer (`success`, `failure`, `defect`, `unscripted`) to a plain request; for an Effect function, the harness rows below | fails |

**An error without its message (T-P6-644).** `JSON.parse` throws a `SyntaxError`
whose message is the engine's own text. The model says which error it is and
not the message: the oracle answers
`{"throw": {"variant": ["TsLean.JsError.withoutMessage", {"rec": [["name", "SyntaxError"]]}]}}`,
a value that no translated program throws. Where Node throws an `Error` whose
constructor and `name` are that name, the post-state and the Node-side
observations (§8.3) are compared as for any throw, and a case in which they agree is
`outside` with the reason `error-message`: no agreement, and no difference.
Any other error, a thrown value or a returned one stays a divergence. The
reason is held by the outside pin (§8.6). A program that throws the text
`"SyntaxError"` itself is compared like any other.

**Clock reads (H-18, T-P6-60).** A declaration whose run can read the host clock
(`new Date()`, `Date.now()`; EL-COMP-007 §10) has `readsClock` in its oracle
entry. The oracle runs it with one fixed clock (`TsLean.JsDate.Clock.epoch`),
whose reads are not Node's, so a case is compared only when its run in Node read
no clock. The runner observes the reads (`TsRunnerOptions.observeClock`: the
worker's `Date` reports `new Date()`, `Date()` and `Date.now()`, and is the
engine's in every other respect the module can see). A case that made one is
`outside` with the reason `clock-read`, whatever either side answered (a throw
after the read included), before the other `outside` reasons; every other case
of the declaration is compared as usual. The rule applies only to a declaration
with `readsClock`: a clock read that the translation does not have is no reason
to exclude anything. The reason is held by the outside pin (§8.6): it depends
only on the inputs. An Effect function that reads the clock has no oracle.

**Effect functions (T-P5-11).** A function or constant whose oracle entry
carries `effect` (§7.6) is compared by what **running** its Effect produces,
never by the call's result (a lazy Effect has no `tsl-value/0` form); the
engine is `packages/drt/src/effect-gate.ts`. One case is the arguments,
sampled as for any declaration, one **reply** per port operation of `R`,
sampled from the operation's declared channels (`succeed` at its success type
and `fail` at its failure type, each only when that type is not `never`, and
`die` with a string defect; weighted 4, 2 and 1), and one value per required
data field of a port (§7.6). Node runs first, under `TsRunner.runEffect`, with
each reply as a one-reply stub and **no** Layer of the module (a Layer would
bind a port to code the oracle's `R` does not run), and records its port
calls. The oracle is then asked with the **argument-checked** script built
from those calls (§7.6 Decision 2): no operation has a default, an operation's
rows are the distinct argument lists Node called it with, each with the
operation's sampled reply, and an operation Node never called has no row. (The
request a case records, `DrtCase.request`, carries the script the case was
sampled as: every operation scripted by its reply as its default.)

The two runs are compared **channel by channel** (EL-COMP-011 §2: a failure is
never a defect, and neither is ever a success). Node's outcome is `throw` (the
call threw a value before an Effect existed), `error` (it threw a JavaScript
`Error` so), or the run's channel, `success`, `failure` or `defect`; Lean's is
`throw`, `success`, `failure` or `defect` (§7.2). After the harness rows below
(all but the last, an `unscripted` that names no declared operation) and the
`outside` row above (a Lean `fail`, `none`, timeout or crash; a Node
call-stack `RangeError`), in this order:

- `{"unscripted"}` naming an operation the services record declares is a
  `divergence` of kind **`unscripted`** (the model called that operation with
  an argument list Node did not use), whatever Node did, an `unencodable`
  outcome included; never an agreement, never a skip. One exception: when Node
  did not finish, its port calls are not known, the script has no rows, and any
  call of the model is answered so. The kind is then **`timeout/unscripted`**:
  what differs is that Node has no end, and the case is tried again as every
  `timeout/…` (§8.5).
- Node did not finish while Lean answered: **`timeout/<lean>`**. Node's channel
  value or one of its port-call arguments leaves its declared type, or a value
  cannot be copied between the runner and its worker (the runner's
  `uncloneable` cause): **`unencodable/<lean>`** (§8.3). `<lean>` is `throw`,
  `success`, `failure` or `defect`.
- The two outcomes on different channels: **`<node>/<lean>`**, `<node>` one of
  `throw`, `error`, `success`, `failure`, `defect` and `<lean>` one of `throw`,
  `success`, `failure`, `defect`, the two different (`throw/success`,
  `error/failure`, `success/throw`, `success/failure`, `failure/defect`,
  `defect/success`, …). A Node `throw` or `error` against a Lean `throw` is the
  same outcome (both threw before an Effect existed) and is compared as a plain
  thrown value (§8.2; `throw/throw`, `error/throw`, `shape`).
- Both on one channel: the value is compared under §8.2 at the channel's
  declared type, by the plain comparator, so every equivalence, the error rule
  and the §8.3 observations are those of a returned or thrown value: a
  `success` at `A` as a result, a `failure` at `E` as a thrown value at a
  declared thrown type, a `defect` untyped as an opaque thrown value (a
  JavaScript `Error` defect compared with the model's error record
  `{name, message}` exactly as a thrown one is, T-P6-43). An unequal value is
  the same-channel kind **`success/success`**, **`failure/failure`** or
  **`defect/defect`**; a §8.3 observation stays `shape`.

An agreement records its channel; the report counts a `success` agreement with
the agreeing `ok` cases and a `failure` or `defect` agreement with the agreeing
`throw` cases (§8.6), so TESTED(K, seed) counts them alike. The `…/ok` kinds
stay the plain call's.

*Harness rows of an Effect function* (each a `harness` failure, never a pass):
a sampled reply or data field that does not encode at its type, or that the
oracle's decoders reject (the case is ill-typed, a generator defect, as for an
argument); the run was **interrupted** (interruption is not modelled, EL-COMP-011 §2) or
failed with an **empty cause** (no reason): neither is one of the three
channels; a **runner cause**: the export is not callable or did not produce an
Effect, the run needs an asynchronous boundary (the admitted surface is
synchronous, EL-COMP-011 §7), the module or its `effect` runtime does not load,
the worker died (an `uncloneable` cause is `unencodable`, above); the runner
recorded a call of an operation no stub binds; the oracle answered `ok`,
`okPost` or `throwPost` to an Effect request (an Effect entry answers its run,
§7.6); and an `{"unscripted"}` answer that names no operation of the services
record (a gap in the script the harness built, §7.2). This last row alone is
judged after the `outside` row, with the `unscripted` kind above: when Node
exhausted its call stack or gave a value too large to be written out, the case is `outside` (`node-stack`, `node-size`), not `harness`.

*What is judged outside.* Whether the input is outside the model, which the
oracle must answer alike (`{"fail": "input:nonIntegral"}`, §7.4), is judged
over what the compared request carries: the arguments, the required data
fields (in every request), and the rows of the argument-checked script, their
argument lists and the reply of each operation that has a row. The reply of an
operation Node did not call is not in the request: the oracle never reads it,
and it is never judged. A disagreement either way is a `harness` failure, with
one exception: an oracle that timed out or crashed on an input the codec calls
outside gave no answer to disagree with, and the case is `outside` (`div?` or
`crash`).

### 8.2 Value comparison

Values are compared at the declared type (result, declared thrown record, or
none for an opaque thrown value). The only equivalences are those of §2 and
§7.4: `negZero` equals `int 0`; two fractions are equal
when they are one double; an
absent optional field equals one holding `{"undef": true}`. Everything else
is strict: NaN equals only NaN and each infinity only itself; integers are
exact; strings are compared by UTF-16 code unit (the plain and `{utf16}`
forms of one string are equal; a lone surrogate equals nothing else); map
entries and set members are compared in insertion order; record fields are
compared by name (both encoders emit declaration order, §4), an undeclared,
duplicated or one-sided field is a mismatch, and without a declared record
an absent field never equals `{"undef": true}`; a record value at a union
with a record member (`string | Options`) is compared at that record; a `{shared}` envelope is
compared by its resolved root and an unresolved `{ref}` never agrees.

**Post-state.** For a declaration whose effect summary declares the parameters
`M` mutated, a case agrees only if both sides completed the same way, the values
are equal, and for every `i ∈ M` the post-state of parameter `i` is equal under
the rules above, at that parameter's declared type. The post-state is compared
on the return path and on the throw path, after the value comparison (an
unequal value is `ok/ok` or `throw/throw` first). A difference is a
`divergence` of kind `post/ok` (both returned) or `post/throw` (both threw),
whose detail names the argument and the path below it (`post-state $arg1.n:
number …`). The comparison is the §8.2 one and nothing else: `-0` is not `0`,
two fractions are equal when they are one double, an absent optional field
equals one holding `undefined`. Three protocol defects are `harness` failures,
never agreement: the oracle answered **no** post-state for a declaration with
declared-mutated parameters ("the oracle answered no post-state for a
declaration with declared-mutated parameters"); the oracle answered a
post-state for a declaration with none ("… no declared-mutated parameter"); or
the oracle's or Node's post-state does not have one value per declared-mutated
parameter. A Lean `fail`, `none`, timeout or crash is outside the model with no
post-state comparison, whatever Node did. A Node post-state with no
`tsl-value/0` form at its parameter's type is an `unencodable` divergence (the
program left its declared type, as for a result).

### 8.3 Node-side observations

The model's records are exact and its values plain. A Node value (result,
thrown value, or argument after the call) that holds an own field its
declared record does not declare, an instance of a class, a function, a
symbol key, an accessor or an array hole is a `divergence` even when the
encoded values agree. The one own field that is not (CCR-EL-326): in the
result and in the thrown value, a plain object (no admitted instance, below)
at a declared record type is compared by its declared fields, and an own key
its record does not declare is not observed. TypeScript does not
excess-check a value that is not a fresh literal, so a value of a wider record
type flows to an interface, alias or object record type, and the translation
converts it to the record at the flow (D-02); the model claims no key set for
it: R-Exact (EL-COMP-007 §6) makes such a value not exact and refuses every
reflective read of it, so no verified code reads the keys the record drops (a
blind spot, §8.6). An argument after the call is still held to its declared
keys: a key there was written by the call, and no post-state holds it. The one exception is an instance of a class the front
end admitted as a record (CCR-EL-320): where the declared type, walked along
the value with the runner's own path spelling (`$`, `.<field>`, `[i]`,
`<key #i>`, `<value #i>`, `{#i}`, through options, arrays, tuples, maps, sets,
record fields, the variant a union's tag names and the record member of a
`string | Options`), reads a record whose name
is the instance's constructor name, the instance is the model's record, and
it is compared by its own enumerable data properties (what the structured
clone keeps; a getter or a method lives on the prototype, which the record
never holds) under §8.2. The walk starts at the result (`$`) on a return, at
the thrown value (`$<thrown>`) only at a declared thrown type, and at each
argument after the call (`$arg<i>`) at its parameter type. An extra own
property of such an instance is still an undeclared field, and its prototype is
checked by the class name only (a blind spot, §8.6). The runner reports an
instance and then looks inside it as inside a plain object (a typed array or
`DataView` excepted: the clone keeps its elements), so a nested instance, an
own accessor, symbol keys or an array hole inside an admitted instance is
still an erased fact at its own path, and a `shape` divergence (CCR-EL-323). Any other instance (another class
name, an anonymous class, a position typed by a record of another name, by a
non-record or opaque type, or not guided by the type) is still a `shape`
divergence. The front end maps a class type to a record exactly when it
admits the class, and translated code builds an instance only through an
admitted class's constructor, so the model's value at such a position is that
record. A place of type `void` may hold any value in Node, and the model holds none
of them (`TsLean.JsVoid`, EL-COMP-005 §4, T-P6-262). Such a value has no encoding: the
gate leaves it out of the comparison, with every fact at or inside it (a class instance, a
`bigint`, a function that cannot be copied out of the worker), in the result, the thrown value, an Effect channel
and the post-state, and compares everything beside it. An agreeing case in which one was left out is
counted (`dropped`, §8.6), so an agreement never stands for a value that nobody compared.
A value inside a larger result that cannot be copied out of the worker is still `unencodable`, a
`divergence`. Every argument the effect summary does **not** declare
mutated must be unchanged by the call (compared kind-exactly): the model has no
post-state for it, so a mutation of it is a `shape` divergence, as it always
was. A parameter the summary declares mutated is not unchanged by design: its
post-state is compared (§8.2) and its erased facts (an undeclared field, a class
instance, an accessor) are the same `shape` observations as for a result. A
module whose function mutates captured
state runs every call in a fresh worker; other modules share one worker per
module.

*Where code of the program runs* (T-P6-867). A file that who runs ts-lean has loaded first
(`node --require`, `--import`, `NODE_OPTIONS`) is no part of the program, and `--require` acts in
each worker too. So what runs code of the program or of its packages gets fixed options, and an
environment without `NODE_OPTIONS`. `tests/program-runs.test.ts` holds this table, and is red for a
place that is not in it.

| Place | What runs | Where | Options and environment |
|---|---|---|---|
| `packages/drt/src/tsrunner.ts`, `packages/drt/src/effect.ts` | the functions, constants and Effects of the program, for `drt`, for the replay of `analyze` and for the comparison of a library (`against-node.ts`) | a worker of ts-lean | `--no-warnings`, `--experimental-strip-types`, `--experimental-async-context-frame`, as far as the Node knows them; the environment without `NODE_OPTIONS` |
| `packages/cli/src/pipeline/own-calls.ts` | the tests of a library | a process of its own | the permission model of Node (§8.8); only `TZ` |
| `packages/cli/src/pipeline/emitted-form.ts` | the compiler that the project has | a process of its own | the command of `compiler-runs.ts`; the environment without `NODE_OPTIONS` |
| `packages/front/src/node-reads.ts`, `packages/front/src/node-reads-child.ts` | nothing: Node only reads the text | a thread of ts-lean that stays for all projects, and a process of its own for each answer that is not "every file is read" (T-P6-871) | fixed options; an empty `NODE_OPTIONS` |
| `packages/drt/src/schema.ts`, `packages/drt/src/schema-thread.ts` | the module of an Effect schema that inputs are drawn from, and its checks (T-P6-868) | a worker of ts-lean for each module | as for `packages/drt/src/tsrunner.ts` |

So no code of the program runs in the thread that compares and writes the report: a built-in that it
changes is changed in its own worker only.

*What the thread of a schema is trusted with* (T-P6-868). Only with what nobody else knows: which values the
schema gives, and which it takes. It answers on a port of its own: the module does not get it by `parentPort`,
`workerData`, an event or the handles of Node, and what it sends by `parentPort` is read by nobody. An answer counts once, for the part of the question
that is asked next. What ts-lean itself uses there after the module has loaded is taken before. A value comes
over as Node copies it, with each field that can be read of it, and is encoded at the type of the parameter in
the thread of ts-lean, which also decides whether it inhabits that type. Between two questions the worker sleeps,
so a timer of the module does not run any more.

Two limits stay. Effect itself draws and checks there, with the built-ins as the module leaves them, so a module can choose its
inputs, and can take each of them. One that opens a debugger on its own thread (`node:inspector`) finds the port of ts-lean there and can answer in place of its
schema, which gives it no more than that. So a `pass` with a parameter that is drawn from a schema holds for a module that does not work against ts-lean
on purpose: `blindSpots` of every such report says it, and so does `ts-lean drt`. §8.6 says what becomes of a schema that gives one value again and again.
A worker keeps memory apart, not the system: a file that the module writes is written, and a signal that it
sends to its process (`process.kill(process.pid)`) ends ts-lean without a report. The command then ends by that signal, which is no
success, and `drt` takes away the reports of an earlier run before code of the program runs, so that none of them stands
there as the report of this run; `verify` counts a missing report as not compared.

A module that leaves a **runner fault**, an unhandled promise rejection or an
uncaught exception from a timer (for example `Promise.reject(new Error(...))`
in a function that returns normally, or a `setTimeout` callback that
throws), is a `divergence` of kind `fault`, with the message as its reason.
The runner reports such a fault out of band (`TsRunner.faults()`, D-06 A1),
never as the outcome of a call, because it belongs to none: the model has no
stray asynchronous exception, so a module that raises one differs from its
translation even when every case's value agrees. The gate treats it like
every other observation here (a warning would let such a module pass).

*Whose fault it is (T-P6-604).* A fault belongs to the function of the call that raised it, or that
left behind the timer, promise or request which did, whenever it surfaces: a timer of `f` that fires
while `g` runs is a fault of `f`. Node says which call that is (`AsyncLocalStorage`; the runner starts the workers of a Node 22 or 23 with
`--experimental-async-context-frame`, which later ones have on, since without it an async recursion without end stops in Node's
own code and ends the worker). A fault of a
known call changes no other function, and no case of its own: the case counts are those of
a run without it.

Some faults belong to no known call: one that the module raises while it loads, or by a timer it
started then; any fault on a Node 22 whose process has an option that no worker takes (`--max-old-space-size`); the death or the block of a worker between two
calls of a shared worker. A fault of the first two kinds stands at the module's first case, a death or a block
at the case after the last reply, or at the module's last case. It may be the fault of any function of the module. So **no other function
of that module counts as agreeing**: one without a fault of its own is *not judged*, its agreeing cases
become `harness` failures, and one `harness` record with `caseIndex` -1 gives the reason. The same holds for a
declaration whose settle the runner gave up (§8.5).

A function counts as agreeing only when each timer and request that its calls left behind, and that Node lists as active, was seen to end, or was waited for up to the settle bound (§8.5).
A shared worker that is stopped, for whatever reason, while it still holds a timer or request of a call that it
answered takes with it a fault that this would have raised. The worker knows since which call it has held
something without a break, and what it holds is of that call or of a later one. So each function called from there on up to
the last answer, and without a fault of its own, is *not judged*, with this as the reason. A timer
that ended after the last answer counts as held too, and so does a fault that the worker sent and the runner had not read when it stopped it (T-P6-777):
from the call since which something was held, or, when nothing was held as the stopped call began, from that call on, and then no earlier function is meant.
What §8.5 names as not observable is not seen here either: a fault that comes of it later can be lost without a word.

The worker sends at most 64 faults of one call, and at most 64 of no call; past 1,000 of one module, the runner
keeps only the first of each call and of no call. So a limit never hides that a function has a fault.
A build of Node 22 without the start-up snapshot (Fedora's) reports each uncaught throw of a worker twice:
that is one fault.

The `fault` divergence is an additional record of the
function, confirmed under §8.5 (the re-run on a fresh worker reproduces a
fault the module raises on every run, which is `confirmed`, or does not, which
is `flaky` and fails the gate all the same).

*What is observed, and the limit.* The runner observes a fault when it is
raised before the reply of the call that left it, or by a timer, immediate or
I/O request that the module still holds when a call returns and that completes
within the runner's **settle bound** (100 ms, measured from the start of the
settle, time in which the machine did not run the worker left out, §8.5: a chain of timers is observed while its total stays within the bound
and is cut where the bound falls, so a 60 ms timer that arms another 60 ms
timer is not observed). A module whose function mutates captured state runs
every call in a fresh worker, which settles after the call's reply is
finished; a module that shares a worker is settled once, after its last case
(the fault of a timer is still that of the call which started it). **The settle never changes a
call's outcome**: the worker posts the finished reply first and the runner
holds it, so a timer of the module that exits the worker or blocks it during
the settle leaves the case as `returned` (or `threw`) exactly as without the
settle, and the death or the block (the module used the processor for a bounded
time beyond the settle bound, §8.5) is a runner fault, placed like every fault raised
while that call's worker settles; the same death or block during the one final settle of a shared worker is the same runner fault (placed on the last case), so a module that exits or spins from a timer after its last case fails the gate in both isolations. The gate asks for that final settle once
the oracle has answered too, so a shared worker can die **idle**, between its last reply and the settle: that death is the same runner fault
with the same text, placed on the last case before it, whatever the time the oracle took. A shared worker can also **block** then, or end or block after the next case was sent and before it began: that is the same fault,
and a fresh worker makes the case (T-P6-405). A block while an `async` case waits, in a worker that held a timer or request before that
case began, may be the work of either. The runner makes the case once more in a fresh worker with the same budget: with an answer there,
the answer is the case's outcome and the block is a runner fault; without one, the timeout is the case's own. Before, the time-sensitive
re-run (§8.5) gave such a case its answer and the block was reported nowhere. For the same reason the runner faults of a time-sensitive
re-run are faults of the declaration. A worker that *ends* while an `async` case waits is still that case's `harness` failure. The text of
a block names the settle bound, whichever limit found it. Where Node cannot tell a worker's processor time (§8.5), a block found by
the next case or by the repetition is a `harness` record: it may be the machine. A block by a socket or a child process that the module `unref()`s, while an `async` case
waits, stays hidden, as below.
A worker the runner stops itself (the end of the
run, a fresh worker per call, a timeout) leaves no fault. The settle waits for what the module left behind. The active resources of Node
(`process.getActiveResourcesInfo()`) name only a part of that: in a worker not `crypto.pbkdf2`, `crypto.subtle`, `zlib.gzip` and an open
`MessageChannel`, among others. So where they name nothing, the worker lets go of its own port for a moment: Node says `beforeExit` exactly when
nothing else holds the event loop. Some things throw late and do not hold it, and these are counted where the module starts them: a timer or an
immediate that it `unref()`s, also when `refresh()` starts the timer again, `AbortSignal.timeout`, and `Atomics.waitAsync`. A timer of
`node:timers/promises` with `ref: false` is made with `ref: true`, so Node lists it. They are counted at the moment of `beforeExit`: when none is left then, no code of
the module runs any more, except by what is not observable (below) (T-P6-777). The same question is asked after each call of a shared worker, so that what a
stopped worker held is known (T-P6-616). The module's own listeners for `beforeExit` do not run for it. The settle does not
depend on scheduling unless a timer's delay is within a few milliseconds of the
bound. What is **not** observable, and therefore not a failure of the gate: a
timer or request that completes later than the settle bound (for example
`setTimeout(() => { throw … }, 600)`), something other than a timer that the module `unref()`s (a socket, a server, a child process), what a program starts with
`_unrefActive` of `node:timers` (Node 22, deprecated), a callback of a `FinalizationRegistry`, and anything the module raises after its run ends (the
runner is closed). Only the first of these gives a warning. A module that still holds a pending timer or I/O request
when the settle gives up (an interval, an open server) is **reported**: the
report's `warnings` carry one deterministic line for it, `<module>: still holds
N pending timer(s)/request(s) after the 100 ms settle bound; a fault they raise
later is not observable` (N is the largest count any settle of that module
saw; a shared worker accumulates the timers of every case), and the `drt:`
summary line says how many modules do. This is a warning, not a verdict: the
gate and every count are those of a run without it, and no corpus module holds
a pending resource, so the committed reports do not carry it. What Node does not list counts as one, an `unref()`ed timer as itself. The same limits apply to SMT replay (EL-COMP-010 §7). "The
gate fails on a runner fault" therefore means a runner fault the runner
observes.

*An Effect run (T-P5-11).* The channel value of an Effect run is captured
where a result (`success`) or a thrown value (`failure`, `defect`) is, so the
observations above apply to it unchanged, and every argument is still held to
being unchanged by the call. Three more are the run's own. A **port call**
whose arity is not the operation's declared parameter count, or one of whose
arguments does not encode at, or does not inhabit, the parameter's declared
type, is the program leaving its declared types: an `unencodable` divergence
(§8.1, `unencodable/<lean>`). A wrong arity is named `$port<i>` (the `i`-th
call of the run, from 0; no argument index), an argument `$port<i>.arg<j>`
(its `j`-th argument, from 0). An **erased fact** under a port-call argument
(an instance of a class, an accessor, symbol keys, a hole, at
`$port<i>.arg<j>…`) is a `shape` divergence, except an instance of a class
admitted as a record where the parameter's type reads that record (the same
walk as for an argument, above). A **function** under a port-call argument (the
argument itself, a field, an element) is no erased fact: the structured clone
refuses it, so the outcome cannot be copied out of the worker (the runner's
`uncloneable` cause) and the divergence is `unencodable/<lean>`, with no
`$port` name. Such a run leaves no record of its port calls, so the
argument-checked script has no row, and a model that calls a port answers
`unscripted`, which is judged first (§8.1). A **cause that holds more reasons** than the
first (a cause that combines several failures or defects) is a `shape`
divergence naming the count: the model's run ends at its first fault, so the
further reasons have no counterpart. An Effect `Option`/`Result` inside the
outcome is read as its tagged record (§7.6) and is no erased fact.

### 8.4 The sentinel spellings

The canonical encoding (§3) spells a string whose units are `NaN`, `+Inf`
or `-Inf` as `{ "utf16": … }`, so every JSON value has one reading. The
harness sends inputs as `toJson` writes them and the comparator reads Lean
answers without a type: a bare `"NaN"` is only ever the number, and a Node
string `"NaN"` against it is a `divergence` at every position, an opaque
thrown value included. There is no harness bucket for encoding ambiguity.
Node values are encoded from their JavaScript types, never re-read from JSON.

### 8.5 Timeouts, confirmation and shrinking

A case whose first verdict involves a timeout or a crash on either side is
re-run once, on fresh processes, with six times the per-call budget, and
that verdict is the case's: machine load does not change a report, and a
program that does not terminate times out again. Each `(declaration,
divergence kind)` is confirmed by re-running its first case on a fresh
worker and oracle process (a confirmation that times out or crashes is
re-run once with six times the budget, like a case); a divergence that does
not reproduce is `flaky` and fails the gate. A confirmed divergence is shrunk by fast-check replay of
its case (the declaration's seed and the case index as the replay path)
under a property that fails exactly when the same divergence kind recurs, so
every accepted shrink step is itself a re-run divergence; the minimal input
is re-run once more before it is reported.

*Time the machine withholds (T-P6-281).* A budget (a call's, or the settle's
bound and its slack, §8.3) is time the worker is **given**, not time on the
clock. When it has passed by the clock on the wall, the runner reads what the
worker was given since the call or the settle started: the processor time it
used and, while an `async` call or a settle waits, the time its event loop
waited. The worker looks at its clocks every 10 ms while it waits, and of a
longer gap without processor time only 20 ms count: the machine withheld the
rest. A module that was given its budget is at fault, exactly as before (a
loop, a promise that never settles, a timer that spins in the settle); one that
was not gets the rest of it. A second limit, the budget and 60 s more on the
wall, ends every wait. A worker that was not seen to use its budget by then is
one the machine did not run, or one whose module blocks without the processor
(`Atomics.wait`), or one inside a single native call that answers no question,
and the runner cannot tell which. The text of the report names this limit, and
nothing in it is a measured time. It is a failure of the run and no statement about
the module: a call given up so is a `harness` case; a settle given up so is a
`harness` record of the declaration it is placed on (like a fault, §8.3), which
fails the gate and leaves the declaration not judged: its agreeing cases count as `harness` failures. Neither is a
divergence, and neither passes. The reading is `Worker.cpuUsage`, which Node
has from 24.6; on an older Node the clock on the wall is the only measure and a
worker the machine does not run is still reported as a timeout or a fault. The
budget on the Lean side is measured on the process, as follows.

*A thread that does not stop (T-P6-292).* A worker that is stopped while its
module works is not always gone: V8 of Node 26.13 loses the request in a loop
over `JSON.parse` of a large text, however often it is made. So the runner
starts no other worker of that module before the old one has ended, and waits
for that at most 60 s. After that nothing more of the module is run in this
process, unless the thread ends after all: each case left, of whatever function
of the module, is a `harness` failure that says it was not run and names the
call (or the import, or the timer) that goes on. The loop may also begin when no
call runs, from a timer of the module: so a worker that has none is asked, before
it is stopped, whether it waits (the idle time of its event loop, which another
thread can read), and one that uses 20 ms of processor time without waiting is
remembered like the others; so is one that was not seen to wait for 2 s because
the machine did not run it. Such a healthy worker ends as soon as it is run. So
`drt` and `analyze`, once their reports are written, wait for the threads they
stopped, until one of these has itself used 1 s of processor time or 60 s have
passed: a healthy run does not end by a signal. The time is that of the thread,
from the system (Linux) or from the worker, not that of the process, in which
other threads work too. Where neither says it, the wait ends when the process
has used 10 s. The process that has a thread that goes on
ends all the same. When it exits, it becomes a program that only gives its exit code
(`process.execve`, Node 22.15, not on Windows). Where that is missing it ends
itself with SIGKILL and says so on stderr: never a success, and its reports are
complete. A shard of `--jobs` that ends so has written its exit code to a file
beside its report, as the last thing it does, and the run takes that code for
the shard's own. Without that file a shard that was ended by a signal fails the
run by its number, and so does one that leaves no whole report. `analyze`
(EL-COMP-010 §7) has the same runner and the same rule: a replay that was not
run is `failed`, and confirms nothing.

*The time of the oracle (T-P6-408).* The per-call budget of the oracle is the
processor time, user and system, that its process uses from the moment the
request is at the head of the queue, summed over all its threads and all its
descendants (`/proc/<pid>/stat` and `task/*/children`), those that ended
included when their parent awaited them. So the load of the machine takes
nothing from it, and the oracle may be a script that starts the real one. An
oracle that used its budget and gave no answer is `div?`: `outside`, never a
divergence. An oracle of which no process runs or waits for a processor for 60 s in all (it was stopped, or waits
for the disk or for memory) is one the machine failed: the case is a `harness`
failure, never `div?`. Time spent waiting for a processor does not count towards
those 60 s, and they are read from a clock that nobody sets. A command that has
its work done by a process it did not start (a service, a container) ends so
too, since its time cannot be seen; the failure names this cause. On
a system with no `/proc` the clock on the wall is the only measure.

*The start of the oracle (T-P6-527).* What an oracle uses until it is ready is no request's time, whatever limit the request has: not a
case's, and not that of the request that closes a chunk. Each new process is first asked for a declaration that no oracle knows, with a
limit of its own (60 s, measured as above, and no option changes it). One that has not answered then *did not start in time*: this is a
`harness` failure of every request, and no other process is started. One that ends at this request is started
again and asked for the cases at once; only then does its start count for the first of them. No answer to this request is one to a case:
a case that is asked alone (a confirmation, a shrink step, a replay of `analyze`) is followed by a synchronization request of its own, as a
chunk is (§7.1), and is a `harness` failure when that gets another answer, or when a line came meanwhile that answers no request.
The end of an oracle is judged when all that it wrote has been read (or 2 s after it, if something that it started keeps its
output open): it is the crash of the first request without an answer, not of one whose answer was still on its way.

*Cases that have no end (T-P6-408).* A case with no answer costs its budget and
then six times that. When three cases of one declaration were confirmed by the
second try to have the same verdict of no answer (`div?`, or one kind of
`timeout/…`), the declaration's other cases with that verdict keep it with no
second try, and once three of its cases had no answer on one side at the first
try, the next ones get a tenth of the budget on that side. A case that ends
within it is compared as every other. The three are counted in the order of the
cases, so lanes and `--jobs` change nothing. A case with the tenth of the budget has no second try to correct its verdict,
so that verdict depends on the time the case took and not on when the gate looks: an answer that took the
budget or more counts as none, also when it has arrived already. For this the oracle gets such a request alone, and its time is read again with the answer. The
TypeScript worker states with its reply what the call was given. An oracle or a worker that
ended and was not stopped by the gate has crashed, whatever time was read, and has its second try: no crash is hidden by a time. *How exact this is.* A verdict can differ between two runs only for a case near the budget and in two cases that are said below. The time of the
same work varies from run to run on any machine. On the Lean side the system counts in units of 10 ms, for user and for system
time and for each process, so a reading is at most 20 ms off for one process, and what the oracle does right after its answer counts
as far as it is done when the answer is read. The time of the worker is counted in microseconds. The one: an `async` call that waits. Its waiting
is counted in steps of the worker's clock (above), so under load it counts for less, and a call that waits for about the
short budget or longer can be compared in one run and cut in another. The other: a side that would crash between
the short budget and the full one is normally stopped before and has no answer in time; if the gate is kept from looking until
after the crash, the crash is reported. This errs towards the finding. With fewer than three, every such
case has its second try. The report gives the number of cases that kept the
verdict so as `cutShort` of the declaration (absent: none) and says it in a
warning. They count as `div?` or as a divergence as well: a case that would have
ended later than the short budget is among them, so the number is part of the
result. The example of a divergence is always a confirmed case, and the
confirmation and the last run of the shrunk input of a `timeout/…` divergence
have the six-fold budget. `--full-limits` gives every case the full limits.

### 8.6 Seeds, report and verdict

Each declaration's inputs are drawn from its own seed, derived from the run
seed and the declaration id, so they do not depend on which declarations ran,
in which order or on how many lanes. The report `<profile>.json`
(`tsl-drt-report/2`) states the TSIR it tested (`modules`, below), the seed,
cases per declaration, the per-declaration counts (cases, distinct inputs, agreeing `ok` and `throw`,
of these the cases where a value at a place of type `void` was not compared, `dropped`, absent for 0,
outside by reason, the out-of-model ratio, divergences, harness failures, and `situations`: for each situation of §8.7 the
cases in it and how many of those are outside the model; `totals.situations` has a line for every situation, with 0 where no case was in it),
the declarations not run (each with its reason and whether it is `exported`), warnings (an out-of-model ratio above 50 %, or
nothing compared) and the blind spots (among them: "post-state is compared only
for the parameters the effect summary declares mutated; any other argument
mutation is a shape divergence", since a backward-mode declaration's post-state is
compared and nothing else of an argument is; "argument aliasing": which objects of a call are never shared, §8.7; "functions that a caller hands in": what
none of them does, §8.7; "class members", those that no case can call, §8; and "an instance
of a class admitted as a record is compared by its own enumerable data
properties … the prototype is checked by the class name, not by identity", §8.3; and "an extra own property of a plain
object at a declared plain record type … in the result or the thrown value is not compared", §8.3; and "Effect functions run under sampled port
stubs, never the module's own Layers; each port operation answers one reply per case, whatever its arguments; the
arguments of the model's port calls are checked against Node's, but their order and multiplicity, and a call Node
made that the model does not make, are not compared", §8.1 and §7.6 Decisions 1 and 2, T-P5-11; and "a function or a port
operation that answers two equal calls differently", since a function that is handed in answers by its arguments and a
port stub answers one reply: no run tests the reliance `a:function-input.<name>.<n>` of EL-COMP-013 §3, T-P6-91; and "a value at a place of type void", §8.3, T-P6-262).

**The program that runs (T-P6-627).** A project whose manifest lists files in `notEs` runs as the output of its own TypeScript (the nearest
`node_modules/.bin/tsc` above its `tsconfig.json`, else that of ts-lean) with its options and the files that `tsc --showConfig` names; only where the output goes and that
it is written is set, and each option of the project that is not about what the JavaScript does is taken away, so nothing else is written. A `.ts` import ending is
rewritten from TypeScript 5.7 on. Every run of the compiler on a project of the user gets its command from one place, by what the run is for
(`packages/front/src/compiler-runs.ts`, T-P6-867), and none writes into the project: each output goes to its whole path below a temporary folder, also that of a file outside of the folder of the project. A schema that inputs are drawn from (EL-COMP-011 §6) is loaded from the output too, and `analyze` replays a counterexample in it.

The output is made in a temporary folder. Beside it lie copies of the scripts and JSON files that the compiler leaves out, links to the other files, and the `package.json`
files, in which `imports`, `exports` and `main` name the output where they named a source. A script stays in its own folder, as a link, where the copy would have
another module form (`type: module` under `module: commonjs`). A package that is a link to a folder of the sources leads to its output, so no file is loaded in two
forms. The exports are read from the object that the file has at each call, so that a later write shows; `require.cache` says whether a module is such a file.

A project without `notEs` runs from its sources and nothing is compiled. The whole project runs from its sources where a file of the program has no output, where an older TypeScript would leave
`.ts` in the imports of the output, or where a file lies outside of the folder of the sources, since only that folder gets beside its output what is not compiled. The report then has `sourcesRan`, with the reason (`why`) and the files
of `notEs` (`files`); `analyze` has the same field in its report, for its replays. A merged report of shards has it when one shard has it. The next blind spot holds.

One blind spot is of the project and not of every run (T-P6-626): Node takes a `.ts` file with `import` or `export`
for an ES module when no `package.json` states a type, where TypeScript takes it for a CommonJS module (EL-COMP-005 §2.1). Nobody can write the exports of an ES module, so
such a run cannot refute the entry `a:unwritten` of an export. The report names each file that the run loaded in that form and that the manifest lists in `notEs`
(EL-COMP-005 §8.2), in `ranAsEs` and in a last entry of the blind spots; without such a file it has neither. What decides is the form in which Node loaded the file, also when
only a call loads it: a file that `require` loads and that states no form is an ES module where it does not compile as a CommonJS module, as Node decides it. A Node
before 22.15 does not say the form; then `mayHaveRunAsEs` has each listed file, and an entry of the blind spots says that the run may have loaded them so. `divergences.json` lists each
divergence with its kind, status, occurrences, first input, minimal input,
both sides' outcomes and a replay command (the run seed, the cases per
declaration and the declaration: a declaration's cases per profile are
computed over the whole corpus, so `--only` re-runs exactly them). Neither file holds a timing, so
both are byte-identical for one seed and corpus (`--bench` writes timings to
`bench.json`). The gate passes only with zero divergences, zero flaky
divergences and zero harness failures; the nightly profile also requires at
least 10⁶ cases.

**What was compared (T-P6-411).** No divergence in a function that never ran is
no agreement. A function is **compared** when at least one of its cases has an
answer on both sides, equal or not. `totals.exported` counts the exported
functions of the run, those of `notRun` with `exported: true` included, and
`totals.compared` those that were compared. The last line of a run gives both
numbers ("compared n of N extracted exported functions"), a line before it names
the modules in which nothing was compared, and each declaration that did not run
is printed with its reason. A function that the front end refused is in no TSIR
and so in neither number: a line says how many functions and constants are
missing for that reason, exported or not. When nothing failed, `exported` is not 0 and `compared`
is 0, the verdict is `nothing-compared`: the run does not say PASS, and `ts-lean
drt` exits 3. A failure is a failure whatever was compared (exit 1), and with
`--zones matrix` it outweighs a zone in which nothing was compared. Without
an extracted exported function the verdict is `nothing-compared` too when `--only`
names a declaration (whoever names one asked for its comparison) or when the front
end refused a function or constant of the selection (it may be exported; when it
refused all of the selection, no report is written). Only a run over whole modules
that export nothing has nothing to compare: it says NOTHING TO COMPARE, not PASS,
and exits 0.
A declaration that is not exported is compared only where a compared function
calls it, and its reason in `notRun` says that.

**The ceilings (T-P6-411).** `.reports/tsl/drt/ceilings.json`
(`tsl-drt-ceilings/1`) holds, for the corpus, the names of the exported functions that
are not compared and of the modules in which nothing is, and three counts of mutants that no
comparison caught (§8.7): those not compared, those seen only as cases that lost
their answer (`outside-only`), and those of a definition that the corpus does not use (`unreachable`).
Check-step 80 holds the names and check-step 86 the counts. A new name or a higher
number fails: something that was compared or caught no longer is. A name that is
compared now or a lower number fails too, until the file is changed in the same
commit. Names, since one function won would hide one lost.

**The outside pin.** An outside case is not compared (§8.1), so a translation
defect whose only effect is a model failure where the translator used to
answer (a negated tag test whose fall-through is `getDM (failModel
unsupported)`, an index read past the end that fails `unsupported`) would
pass the gate. The report is deterministic for one seed and corpus, so a
committed report is a baseline: `ts-lean drt --pin <report>` holds the run to
it, and the PR gate (check-step 80) pins `.reports/tsl/drt/pr.json`. The pin
must have the run's `profile`, `seed`, `casesPerFunction` and `timeoutMs`
(otherwise it is refused, exit 2). A declaration is **held** when the pin
lists it at the same case count and its module's `tsirHash` is the pinned
one; it is **unpinned** otherwise (new, or its module's TSIR changed, so it
draws other inputs, or its case count differs), and the run lists it as such.
The pin is **fresh** only when its `modules` are the run's, path for path and
`tsirHash` for `tsirHash` (T-P4-14). A module whose TSIR changed since the
pin, a module the pin does not have and a module the pin has and the run
does not are each **stale**: the run names each (`STALE PIN <path>`) and
fails the gate (exit 1). No flag waives it. `modules` is the corpus scope
whatever `--only` selects (below), so `--only` never makes a pin stale. For a held declaration,
an outside count of any reason above its pinned count (a missing reason
counts 0) is **outside drift** and fails the gate. A count that falls is not
drift. `div?`, `crash` and `node-stack` are not held: they depend on the
machine's load and on engine limits, not only on the seed and the corpus.
**Re-pinning** is regenerating the PR report (`ts-lean drt --profile pr`) and
committing it; it is required with any change that legitimately raises an
outside count (a documented model change, a generator change: inputs depend
on the generators, §8.7), and the change states each rise and its reason. It
is also required with any change that changes the TSIR of a corpus module
(a TSIR golden regeneration that moves a module of the scope, a new or a
removed corpus module): the pin is then stale, so the change re-pins after it
regenerates the TSIR goldens, the Lean corpus and the digest, and states the
outside counts that rose in the modules it changed. `pr.json` is not a
regenerated artifact (D-11: its outside counts of the exempt reasons depend
on the machine's load), so a change that re-pins lists it in its `touches`,
and two changes that re-pin are ordered; on a rebase onto a `main` that
re-pinned, the pin is regenerated on the rebased tree, never merged by hand.
A case that was cut short (§8.5) might have been outside the model for a held
reason. A held declaration with more such cases than its pin has is therefore
**not decided** and fails the gate: the line (`PIN NOT DECIDED <id>`) has both
numbers and names `--full-limits`, which decides. With no more than the pin has,
the declaration is held, and a count above the pinned one by more than the cases
the pin cut is a rise; the run says how many those are.
The pin is checked by `outsideDrift` (`packages/drt/src/report.ts`). Blind spots of the pin: a defect that turns an
outside case of one reason into another reason whose pinned count was
higher; a defect whose only effect is a timeout; and a defect made in the
same change that moves its module's TSIR: that change re-pins (the stale pin
fails it otherwise), and the re-pin takes the defect's outside counts as the
baseline, so its outside counts are held from the next change on, and the
change's own rises in its modules are caught only by the review of the
re-pinned report against the previous one. (Until T-P4-14 a declaration of a
module whose TSIR changed stayed unpinned across every later change until
someone re-pinned; a stale pin now fails the gate, so it is unpinned only in
the change that moves it.)

**Clock paths (T-P6-60).** For each declaration with a `clock-read` count the
report's `warnings` say how many of its cases read the host clock and that those
paths are PROVEN-only: a theorem over every clock can cover them, this run does
not. They are no agreeing cases, so TESTED(K, seed) never counts them.

**The modules.** `modules` is `[{path, tsirHash}]`, sorted by `path`: one entry
for each TSIR module the run read, whose `tsirHash` is `moduleHash` of that
module (EL-COMP-005, `packages/tsir/src/canonical.ts`). The scope is the
corpus scope (`apps/`, every module of `fixtures/golden/tsir` below it), the
same whatever `--only`, `--jobs` or `--shard` selects: `--only` narrows the
declarations run, never the scope, so a replay records the list of the full
run. `mergeReports` refuses shards whose `modules` differ, like any other
difference of run parameters. A consumer that combines the report with
evidence about other TSIR (EL-COMP-013 §7, `claims.freshness`) compares the
hashes per module path, so a path in one list and not the other is a scope
difference, never a stale hash.

**The input domains (T-P5-12).** A parameter declared with an Effect schema's
decoded type has a narrower domain than the TSIR type the model keeps (the
schema's checks are dropped, EL-COMP-011 §6); the manifest lists each one
(`schemaDomains`, EL-COMP-005 §8.2). The report's `inputDomains` holds one
record `{ decl, param, schemaId, drawn, cases, outside }` per such domain of a
declaration the run read, run or not run, sorted by `decl` (code-unit order)
then `param`: `schemaId` is `<module>#<name>` of the schema const; `drawn` is
`schema` when the harness loaded the schema (the const is exported and
`Schema.isSchema` holds of it, `SchemaModules.load`) and drew the parameter from it
(§8.7), `type` when it did not and drew it from its TSIR type; `cases` is the
number of cases whose argument at `param` was checked against the schema's
validator (`Schema.is`, refinements and brands included; the argument is the
value Node is called with, an ill-typed case's placeholder `undefined`), and
`outside` how many of them the validator rejected. A domain drawn from its
type, and every domain of a declaration that was not run, records `cases: 0`
and `outside: 0`. A schema whose module or check gives no answer (it does not load, it ends its
thread, it throws, it gives up, or its thread works or stands still for 60 s without an answer; the
first is processor time, and a thread that waits for a processor does not stand still, so a busy machine takes nothing from it, and 10 minutes end every wait) leaves nobody who can say what the domain
is. Then no case of the declaration runs: it stands in `notRun` with the reason, and in `harness` with
`caseIndex: -1`, so the verdict is `fail` (T-P6-868); the other declarations run. A schema that gives one
value in at least 95 % of its draws, at a parameter whose type has more than one, leaves too few inputs for a comparison. It is judged by the 200 draws of the PR profile or more: a
shorter run whose cases look so draws 200 values for this question only, so that it does not fail an honest schema by chance. Whether there is one value only is asked of the TSIR type (a literal, a
record of literals), never of the schema, since a module could say it. The cases run and are
counted, and a record in `harness` with `caseIndex: -1` says how often the value came and how many different ones there were, so the verdict
is `fail` too. A narrow schema with more values is no fault; `distinctInputs` of the declaration says how many different
inputs were compared. The record is raw evidence and names no level (D-08):
whether it discharges the input-domain assumption is judged where the report
is read (`claims.judgeInputDomain`, EL-COMP-013 §4). `mergeReports` keeps one
record per `(decl, param)`. The records are not held by the pin (§8.6, *The
outside pin*), and a report written before T-P5-12, without the key, records
no domain. `ts-lean drt` prints one line per record (`drt: input domain <decl>
#<param>: drawn from <schemaId> | its TSIR type (…), <cases> argument(s)
checked by Schema.is, <outside> outside`).

**TESTED(K, seed).** The claim a DRT run supports for one declaration, judged
by `claims.judgeFidelity` (`packages/cli/src/claims.ts`; the level is defined
in EL-COMP-013 §3 and §7 and ADR-EL-015): K is the declaration's agreeing cases
(`ok + throw`), never its out-of-model ones (those are printed as a
parameter of the claim); the seed is the run seed; it requires K ≥ 1 and no
confirmed or flaky divergence and no harness failure for that declaration. A
confirmed divergence makes the declaration's fidelity REFUTED. The report
itself names no claim level: it holds the counts, `modules` and the gate
verdict (`pass`/`fail`, which is about the health of the harness), and the
judgement is made where the evidence is combined (EL-COMP-013 §7).

### 8.7 Generator power and the harness mutation check

A translation defect is visible only on an input that reaches it: a
boundary operator (`<` emitted as `<=`) differs from its sibling only where
its operands are equal, a literal-guarded branch only where a field holds
that literal. Independent draws almost never meet either, so the inputs of
every declaration (`argumentsArbitrary`, `packages/drt/src/arbitrary.ts`)
are drawn as follows, under the declaration's seed (§8.6), and every sample
still inhabits its declared types (a sample that does not is a `harness`
failure, §8.1):

- **Types whose values are too large** (T-P6-448). Every sample is a tree, so a
  type that mentions the next one twice has a value for each path: 30 levels
  of `readonly [T1, T1]` have one of 2^31 parts. A generated value keeps to
  about 100,000 parts, by an estimate that counts an optional value as present
  and a list at its mean length. A parameter that would have more is drawn to a
  smaller depth, at the least with its smallest values: `shallower` of the
  declaration's report holds the parameter and the depth (-1 for the smallest
  values only; absent when there is none), and a warning says it. A declaration
  whose smallest input has more is not run: it is listed under `notRun` with
  "not compared with Node beyond 100000 parts of a value" and the size.
- **Types whose values are too deep** (T-P6-496). A generated value has at most
  200 levels: a number has one, a record or a list one more than its deepest
  part. The type decides it before a value is drawn, by the same rule: such a
  parameter is drawn to a smaller depth, with `shallower` and a warning, and a
  declaration whose smallest input is deeper is listed under `notRun` with "not
  compared with Node beyond 200 levels of a value" and its depth. A tie that
  would copy a structure to a place where the value gets more levels is not
  made. The limit is the most, and not what is reached: behind three references
  to a declaration only its smallest value stands, so a type that holds itself
  has far fewer levels, and no warning says it but the blind spot of the report.
  A parameter drawn from its Effect schema is as deep as Effect draws it; the
  limit does not count there, and the blind spot says that too. What the ports
  of an Effect function give keeps to both limits too: `shallowerReplies` and a
  warning. So the free stack of the engine does not decide which values are
  drawn, encoded or shrunk. If it is full all the same, the report says so: in
  the reason under `notRun`, or in `shrinkEnded` of the divergence.
- **Dates and `null`** (T-P6-632). One drawn `Date` in eight is the invalid one. Others are the
  two ends of the range and the values beside them, days around the epoch, a
  change of the year, a leap day and both changes of the clock in Europe and in
  America, to the millisecond on either side of a day, any moment from 1970 to 2040, and any moment
  at all. Two dates of a case are made the same moment, or one millisecond apart, as two numbers are made equal
  or adjacent. In every second case dates of the same moment are one object in Node, as equal
  objects are; the model has no identity of a `Date`. An absent `T | null` is `null`.
- **Directed literal pools.** For every comparison in a declaration's
  module of a record field or a parameter with a literal (`self.tag ===
  "compare"`, `op === "Eq"`, `t.level >= 3`), the literal joins that field's
  pool (by field name) or that parameter's pool; a number joins with its
  neighbours ±1, and a string pool also holds one string equal to none of
  its literals (the fall-through branch). A `string`/`number` position with a
  directed pool draws from it in 85 % of the samples; every other leaf keeps
  the module pool (every literal of the module, 25 %; for strings, half of
  those are composites: one or two literals and a last part, mostly a literal
  the module compares anything against, joined by a one-character
  punctuation literal of the module, e.g. `"a.b.*"` for `split(".")` and
  `=== "*"`) and the random draw. An optional value is present in two
  samples out of three.
- **An optional record field.** The key is absent, or there with a value of
  the field's type. A key that is there holds `undefined` only where the
  declared type admits it (`admitsUndefined`, EL-COMP-005 §3: `k?: T |
  undefined`, or `exactOptionalPropertyTypes` off), then in one sample out of
  three. Elsewhere such an input is ill-typed, and a spread of the record
  would report a divergence no typed caller sees. Where the type admits it the
  draw stays: the front end refuses each construct that tells a present
  `undefined` from an absent key (`TSL-E216`, `TSL-E246`), and these inputs
  check that it refuses all of them.
- **A union with a record member** (`string | Options`). Each member is drawn
  equally often; at the depth bound, only a member other than the record, so a
  record that holds the union has a smallest value. A record member with no
  finite value is never drawn.
- **A value typed `unknown` (T-P6-412).** What a caller may pass and the wire can
  carry (§4), JSON or not: `undefined`, `null`, booleans, the numbers and strings
  above with `NaN`, the infinities and `-0`, and lists and objects of them,
  empty ones included, to the depth bound. The keys of an object are short
  names, the names the module reads, `__proto__`, `constructor` and the other
  members of `Object.prototype`, integer keys, and random strings. A function, a
  symbol, a `bigint` and an instance of a class are not drawn: they have no
  form, and no run compares them.
- **Strings that name a key (T-P6-412).** A function that reads an object at a
  string from its caller almost never finds the key. In most cases of a
  declaration with both a value typed `unknown` and strings, a string outside
  that value takes the name of a key in it, or, where the module has a separator
  as a literal, a path of such names. A second string may share the start of the
  path and end in a literal the module compares with (`"a.b"` and `"a.*"`).
  The other way round (T-P6-696), a key of the outermost object becomes such a
  literal, with an object behind it, and the string asks for it, alone or with a
  second literal (`"*"` and `"*.*"` of `{ "*": … }`); or the string is the
  literal alone, with a `null` among the values of the object in half of these cases.
  Or the string asks an object of the outermost one for a name that it has not, and
  no literal is asked for. Each of these three stands alone in its case, together in
  45 % of the cases of such a declaration.
- **What the source asks together (T-P6-696).** Literals that one branch asks of
  several fields of one value (`self.op === "Gte"` below `self.tag ===
  "compare"`) are written into one record of the case in 35 % of the cases of
  such a module, and so is the set whose last literal is none that is asked: what
  follows the last question. Only what stands below a question or beside it with
  `&&` counts: `if (s.tag !== "a") return` before the second question gives no
  such set. Of a longer chain the last eight are taken. Where a module asks whether a number is finite,
  `NaN` or an integer, 30 % of the cases with two numbers have one that is not
  finite while the others keep their values.
- **A string that is read as JSON (T-P6-696).** A parameter that the source gives
  to `JSON.parse` is, in 4 % of the samples for each text and at most 40 %, JSON of the type that the result is
  taken for: each field once in each of its forms (`null`, absent, empty) while
  the others are plain, at most twelve texts. Where the result is `unknown`, it is
  one text of each kind of value that JSON has.
- **Two values typed `unknown` (T-P6-412).** A tie between them copies one, or
  writes the value next to it that a wrong comparison confuses: `null` for
  `undefined` and back, `"1"` for 1.
- **Correlated values (ties).** In 75 % of the cases, one to four ties are
  applied to a copy of the drawn arguments: a tie picks a group of
  positions of one type across all parameters, fields and elements (numbers
  weigh most), and gives a target the value of a source in the group, a
  number shifted by 0 or ±1, where the copy of a zero is mostly the other zero
  (T-P6-683: `a >= b ? a : b` answers another number than with `>` there
  only); a broadcast tie gives every position of a leaf
  group the source's value. A tie never writes a literal-typed position, a
  union's tag, a map key, a set member, or a string field with a directed
  pool.
- **Numbers and strings.** Numbers mix the special and boundary values
  (30 %), small integers (30 %: a random double is almost never integral,
  and the model compares no fraction with an integer), fractions between -5
  and 5 (10 %: a random double is almost never one of them) and doubles; strings
  mix ASCII, astral, lone-surrogate and high-BMP characters (a code-unit
  and a code-point order disagree only where an astral character meets one
  above the surrogate block, EV-11).
- **Schema-drawn parameters (T-P5-12).** A declaration with at least one
  input domain whose schema the harness loaded (§8.6, *The input domains*)
  draws its argument tuple with `schemaArgumentsArbitrary`
  (`packages/drt/src/schema.ts`; `caseArbitrary` in `packages/drt/src/run.ts`
  chooses it): each such parameter from its schema (`schemaArbitrary`: Effect's
  schema arbitrary sampled under a seed fast-check draws, so the case stays
  reproducible from the declaration's seed; the worker of the schema makes the
  value, `drawnFrom`), every other parameter from its TSIR type with the module's
  literal pools. Neither the parameter-directed pools nor the ties apply to
  that declaration, since either would replace a schema-drawn value by one the
  schema never produced. A declaration whose domains all failed to load draws
  as every other declaration does.
- **Aliases (T-P6-313).** A request is a tree, and the model has no identity
  of objects, so it answers a request in one way. A caller of TypeScript can
  still pass one object in two places. So `calledWith`
  (`packages/drt/src/as-called.ts`) makes the arguments of the Node call in
  two ways, by the number of the case: in an even case every object is its own,
  in an odd case the equal objects of the arguments are one object, across
  parameters, fields, elements and map values. The answers must be the same,
  since a runnable declaration writes no parameter and compares no identity
  (EL-COMP-007: `TSL-E313`, `TSL-E314`, `TSL-E300`, `TSL-E301`, `TSL-E307`;
  `TSL-E303`, `TSL-E304`). Where those refusals miss a program, the case
  is a divergence. An argument that the declaration writes (`mutatesParams`)
  stays apart, for its caller owes it unshared (R-UniqueParam). A confirmation,
  a replay and the shrinker keep the number of the case, and so the way of the
  call. The input in a report does not show it, so the divergence and its
  minimal input name it (`calledWith`). What a port stub answers is not shared.
- **Key orders (T-P6-313).** A type says nothing of the order of the keys, a
  request has each record in the order of its declaration, and the model knows
  no other. In two of every four cases the arguments of the Node call have every
  second object of a declared record type (counted from the inner ones out) with
  its own keys the other way round: the first, third and so on in one half of
  these cases, the others in the other half. So a record stands in both orders,
  and beside an equal one of the other order. A dictionary keeps the order that
  the request states, which the model has too. An answer is encoded in the order
  of the declaration, so an order in it is not compared (§8.6).
- **Unions of records with no tag (T-P6-610).** Such a union is one open record (`exact: false`)
  with the fields of all members, and the TSIR does not say which member has which: two
  unions with the same fields are one record. It is drawn field by field, so a value may belong to no
  member, as `{}` does at `{ a: string } | { b: string }`, and no typed caller passes it. `untagged-union` in
  `situations` counts the cases that hold such a record, and a divergence of one says so (`calledWith`): a
  reader has to ask first whether the input belongs to a member.
- **What an input holds is counted (T-P6-313).** `situations` also has the cases
  whose arguments hold a fraction, `-0`, a subnormal number, an integer that is
  not safe, or a key that holds `undefined`. Most fractions are outside the
  model; the counts show it.
- **Own keys that no request says (T-P6-839).** In one of five cases every list among the arguments has the further own keys `index`, `input`
  and `groups` in Node, as a match has (`list-with-keys`); in another one every dictionary and every plain object typed `unknown` has hidden ones,
  each text that the module writes or the call is given (`hidden-key`). The model has neither (EL-COMP-007 §10), so an answer that depends on
  one is a divergence. A case has the first only where the declaration, and the constructor that makes its object, have no entry `a:own-keys.<name>.<n>`, and the
  second where they have no `a:prototype.<name>.<n>` either: a declaration that should have an entry and has none is found. The worker adds the
  hidden keys, since no copy keeps one. Not for an argument that an Effect schema draws, a member that is called on an object of the program, and, of hidden
  keys, an Effect function and a dictionary whose values are objects.
- **A value of another kind (T-P6-843).** In one of five cases each record among the arguments, and each dictionary that a parameter is or holds in a list, is handed in as
  a function or a list with the same fields (`other-kind`), where TypeScript gives the type to such a value. A record whose one field is `length` is a list of that length, or
  a text where the result is a primitive, and a dictionary without a key is the empty text there. The model answers questions about the kind by the type (EL-COMP-007 §6), so an answer that depends on it is a divergence. Only where
  the declaration has no entry `a:realm.6.<name>.<n>` about a kind, its own or that of a declaration which it uses: one that should have an entry and has none is found. An entry about
  the fields of a record alone (a first-position spread) excludes no such value, so the case is run. The worker makes the value, since no copy
  keeps a function, and gives back the record wherever the result holds it. Not for a record with a field that functions or lists have themselves, and not for a declaration that
  writes an argument or is given a function, an Effect function, and a member that is called on an object of the program.
- **Library objects are ordinary ones (T-P6-846).** A `Map`, a `Set` and a `Date` among the arguments is made by the constructor of the realm, without a
  member of its own. No case hands in an object of a subclass or one made by hand, and none a value that contains itself. Node answers such
  a value otherwise, and the report says so by the entries that exclude it: `a:realm.7.<name>.<n>` at each place that asks a library object
  (EL-COMP-007 §10), and `c:callers` for a list and for a value that contains itself (EL-COMP-013 §4).
- **No member `then` is a function (T-P6-844).** Where a case hands in a function or a list in the place of a record, a record that stands under a key
  `then` stays a record if the function is async: Node would call the function (EL-COMP-007 §10). So no case breaks an entry `a:then.<name>.<n>`, and a
  missing one does not show here. The rows of `packages/front/test/thenable.test.ts` run Node on such objects.
- **Functions that a caller hands in (T-P6-610).** A function value has no form (§7.3). For
  a parameter that is a function, or a function or `undefined`, the request holds three answers and a text,
  which are an ordinary value (a tuple). Both sides call the declaration with a function that gives one of them.
  Which one, a number says that stands for the text and all arguments of the call: each argument is encoded at its
  declared type (§1), a rest list as one list, and FNV-1a over 32 bits reads the encodings one after the
  other (`digest` in `packages/drt/src/handed.ts`, `TsLean.Oracle.digest`; one list of numbers in
  `lean/TsLean/Tests/Oracle.lean` holds both). So a call with another argument, another place in a list, another
  order or another field gets another answer in some cases, in about two of three for most arguments, where the answers differ. The
  text is there for this: only the rest of the number by three picks the answer, so without a part that is drawn for each case
  two arguments with one rest (`"asc"` and `"desc"`) would share their answer in every case. What the model holds as one
  has one number: a field that is absent and one that holds
  `undefined`. The order of the keys of a record and what it holds beyond its type have no part in it.
  An argument with no form, such as a `bigint`, is left out; a function with no other argument has one
  answer. An argument that Node gives and that is not of its type is a `shape` divergence. The answers are drawn, shrunk and
  replayed as every other argument, and a divergence shows them and the first calls that Node made.
  In Node the function also does what its type allows and the model does not have. Each has its
  line in `situations`:
  - it gives a number where its type says `void` (`callback-value-for-void`);
  - in one of three cases it gives another answer when it gets more arguments than its type
    shows (`callback-reads-more`);
  - in one of three cases it writes the objects that it is given, a list that is not `readonly` or the
    number, string and boolean fields of a record (`callback-writes`).

  The last two are left out where an entry `a:function-input.<name>.<n>` (EL-COMP-013 §3) of
  the declaration, of the constructor that makes its object, or of one that either reaches, assumes that the function does not do it.
  Some differences no case can show, since only what comes back from a call is seen: how often and in which order the function is
  called, what one that gives `void` is given, and that it throws, or keeps an object and writes it later. The row
  of each such declaration names them (`notCompared` of its report), and a line before the number of compared functions
  names the declarations. A function inside a record, a list or another value, one that an Effect
  function takes, and one in an answer have no table: such a declaration is listed under `notRun` with the form's
  refusal. This and what is not shared are blind spots of every report (§8.6; ADR-EL-014,
  amended by CCR-EL-284, CCR-EL-613 and CCR-EL-610).

`node scripts/drt-mutation.mjs` measures whether the gate catches the
defects it exists to catch (TSL-S3, the P4 harness mutation score). It
seeds one defect at a time into a scratch copy of the Lean tree — never the
repository —, rebuilds `tsl-oracle` there and runs the chosen profile
(§8.6; by default the PR profile) on every declaration of the modules that
can reach the defect; a confirmed divergence kills the mutant, and so does
outside drift against the unmutated run of the same profile (§8.6, kind
`outside-drift`). **Nightly escalation.** TSL-S3 is the nightly
configuration (KPI-GATES P4 row 1), so under the PR profile a corpus mutant
that survives the PR run is run again under the nightly profile: the same
seed, each declaration's case stream extended to the nightly case count,
judged by the same rules against an unmutated nightly run of the modules of
the escalated mutants (the scratch oracle is rebuilt from the unmutated
sources first; if that rebuild fails, or the unmutated oracle fails the
nightly gate, the run is a baseline error, exit 2). A mutant killed there,
or whose nightly run is an error, takes its nightly record, marked
`profile: "nightly"`, with the PR run kept as `pr`; the totals count the
nightly kills apart (`killedNightly`, included in `killed`). A mutant that
the nightly run does not kill keeps its PR status, `survived`, with the
nightly status and run recorded as `nightly`. Registered equivalent mutants
(below) survive the PR run and are escalated like any survivor, so a claim
the nightly run refutes is a killed registered mutant and fails the run.
Translator mutants rewrite one site of the
generated corpus: a relational operator flipped to its strict/non-strict
sibling and reversed, an integer literal ±1, one `if` negated, a number
`===` emitted as `!==`, a string `==` outside an `if` condition as `!=`, one
operand of `&&`/`||` dropped. Model mutants redirect every corpus reference
of one `TsLean` definition to a buggy copy: number as `Nat` (subtraction,
addition and negation saturating at 0, EV-04), code-point string order
(EV-11), `Int.emod` for `%`, an off-by-one `slice` end, `includes` with
strict NaN, `includes` of `unknown` values that misses NaN or takes `null` for
`undefined`, `??` lowered like `||`, right-to-left `find`. The report
`.reports/tsl/drt/mutation.json` (`tsl-drt-mutation/1`, no timings) states
each mutant's status: `killed` (with the first divergence and the case
index that found it), `survived`, `uncompared` (in the unmutated run no
case of the modules that can reach it is compared: every case is outside
the model, e.g. `none:external`, or the module has no runnable
declaration; and, for a translator mutant, also when no case of the
declarations that can reach its declaration is compared: the declaration
itself and every corpus declaration whose generated body names a reaching
one, transitively, by whole-word match, which over-approximates the calls,
so a declaration the gate does not run and that no compared declaration
calls leaves its mutants `uncompared`; every other corpus mutant is judged at the
module level only), `outside-only` (it changed only which cases fall outside the
model and no held outside count rose: a count fell, or a `div?`/`crash`
count rose; a model failure where the original answered is outside drift and
kills; a result of this status or of `survived` whose run cut cases short, §8.5,
states their number, since the difference may be in one of them), `unreachable` (its target does not occur in the
corpus) or `stillborn` (it does not compile). A survivor fails the
run unless the script's equivalence register gives the argument that no
input distinguishes it; a registered mutant that is killed, or a register
entry that names no current mutant, fails the run. The summary
names every status with its count, which add up to all mutants, and then the
kill rate over all of them (T-P6-411): a mutant that was not compared was not
caught. There is no score over the compared ones alone. The number of
`uncompared` mutants has a ceiling (§8.6).

**What a result holds for (D-35).** Each result has a `key` of three hashes:
`mutation` (the edit, and the modules and declarations of its run), `program`
(what differs by module: the generated Lean of those modules and of the modules
they import, their oracles, their TSIR without its assumptions, their
declarations as the gate sees them, their TypeScript) and `shared` (what all results have: the modules of
`lean/TsLean` that are imported, the frame of the oracle, the Lean version and
the lake files, the harness with this codec, its npm packages, Node, the seed,
the profile and the case count). `inputs` names every input behind each hash. A
result is what the default run gives its mutant under the inputs its key names;
the results need not come from one run. `claim` says so in the report, and
`olderThanShared` lists the results that a run with `--scope program` kept
although an input all results share had changed, with those inputs. The default
run repeats the mutants whose key changed and those that ended in `error`, and
keeps the others; `--all` repeats every one. An input that changes during a run
stops it, and nothing is written.

The gate of such a run MUST NOT read the committed goldens. It gets a copy, and
the TSIR in the key is the digest of the text of that copy. The copy leaves out
the `assumptions` of a module, which `ts-lean verify` reports and no run
evaluates, and what the manifest says of the project beside its versions, its
modules and the schemas an argument is drawn from. It names what is left out
and not what is kept, so a field that the TSIR gets later is in the key.

`--check-fresh` compares the key of every result with the current one, and
fails on each that differs, on a report that is partial, failed or not of the
default run, and on a report of another format. With `--scope program`, as
check-step 86 runs it, a result that is older only than a shared input is
counted and named and does not fail; before a phase exit and before a release
the check without `--scope` MUST pass.

### 8.8 A foreign project against Node

A declaration that goes end to end (TSL-C3) is extracted, translated and
type-checked. That says nothing of whether its Lean gives what Node gives. So
the generality census runs every end-to-end value of the scored libraries in
both, and says beside the end-to-end number how many were compared (T-P6-314).

`compareProjectWithNode` (`packages/cli/src/pipeline/against-node.ts`) extracts
the project, builds its oracle, and calls the DRT run of this section with a
fixed seed, 1000 cases for each declaration with parameters, and a stated zone (below). Node
runs a private copy of the project, emitted as CommonJS. The copy also exports
each module-level name that its module does not export, under the name
`tsl:inner:<module>:<name>`, which no source has. So a declaration is compared whether or
not its module exports it. The copy exports a class so too, for its members (§8.6);
a member of a class whose constructor the model does not have stays `not-run`, with that reason.

**The drawn inputs are those of the declared types** (T-P6-678). Where a type is narrower than that of the
TSIR (`1 | 2`, a template type), a drawn argument that it does not have is replaced by one that it has
(`declaredValues` of the front end, EL-COMP-010 §7): each number of a small union, a text of the template.
The arguments of the constructor that makes the object of a member are those of the constructor's types. Where nobody can say which values a type has
the drawn one stays, so a difference there may be one that no caller sees. The same holds for the
replies of an Effect port, and for the corpus of this repository, whose goldens do not hold these facts.

**The library's own calls** (T-P6-632). A drawn string is hardly ever an offset or a version, so a
function that wants one would only throw. The library's own tests say what it is
given: `ownCalls` (`packages/cli/src/pipeline/own-calls.ts`) runs every test file
(`*.test.ts`, `*.spec.ts`, `*_test.ts`) once over an instrumented copy, in a
process of its own with a fixed clock and a test framework that only calls what
it is given. It keeps the arguments of each call of a module-level function, by the
test or by another function of the library: the first 200 different lists, in the order of the files
and of the calls. Two lists are the same when their values are, whatever bytes Node writes for them, so two recordings give the same calls. The recording ends when nothing is left that could still go on, never by a clock; a test that
does not come to rest is an error. Of Node's modules a test gets those that only compute (`path`, `util`, ...). Of packages it
gets `effect` and `fast-check` as the project has them, since the arguments are made with them, and for any other a stand-in that answers
everything; an argument that holds it is no input of a caller. What a test of `effect` returns only says what to do, so it is run, under the test clock of
`effect`, where no sleep waits (T-P6-831). Nobody chooses among them, and what a test expects is not
read. The run takes them as cases beside the drawn ones (`DrtOptions.given`). A call is no case, and is **left out**
with its reason and counted for its function (`own.left`, T-P6-831), when it does not have the types of the parameters, when a value in
it holds itself, when it or the calls of its function together are too large to be written out (§7.4; 64,000,000 characters of requests), when the
run makes a part of the function's inputs itself (a function that is handed in, the replies of a port), and when it could not be copied out
of the test (a function, a symbol, a stand-in, a value of more than 1,000 levels: where Node's own copy ends depends on the code around it and on its release, at some 2,400 to 4,800, and in a worker earlier), and when it came
after the first 200 different ones or the first 10,000 of its function, two numbers that the reason names. The report has the sum of each reason (`totals.left`), and the last
lines of a run say it. One that is equal to another case was compared with it and is counted as such (`own.same`). Node's structured clone drops
without a word the class of an object, a symbol key, a hidden property, an accessor, the fields of an error, that an object or a property cannot be changed,
and the rest of the memory that a view shows a part of. The encoding at the parameter's type leaves out a field that the type does not declare, a key of a list that is no place of it
(a result of `match` has `index`), and that a place of a list is empty. Both sides
get the same rest, so the comparison holds, for the copy: such a call is counted as **compared on a copy that is not exactly the input**
(`own.inexact`, `totals.inexact`), unless the tests make the same call exactly too. A function of whose own calls none was compared
is equal **on drawn values only**, and the report names it with that. The modules that got the stand-in are named too, with how many functions that
were handed to the test framework ended with an error, since what they would have called after it is not known. Node runs the tests without
the right to write any file but the result, to start a program or a worker, or, from Node 25 on, to open a connection, which holds for the
packages too. A test file that cannot be loaded to its end is named in the report.

**The zone** (T-P6-632). A project that reads local time (realm.8, EL-COMP-007 §10) is
run three times: in UTC, in `Europe/Paris`, which has summer time, and in `Asia/Kolkata`,
which is half an hour off the whole ones. Node and the model have the same zone in each
run, and each run is a process of its own (`scripts/tsl-census-against-node.mjs`). In a
zone that changes its clock, two dates in five are drawn within three hours of one of its last four
changes before 2041, to the millisecond on either side of a quarter of an hour. The
worst zone decides the verdict, and the page names the zones: the result holds for those
and for no other. A project that reads no local time is run in UTC only. What a
program asks of the locale has no model, so such a case is outside it.

Each end-to-end value has one verdict:

| Verdict | Meaning |
|---|---|
| `equal` | At least 30 cases gave a value on both sides, in every zone that was run, and no case differs, and these values are not all one and the same answer. One case is enough for a constant and for a function without parameters, which have no other |
| `weak` | Some case gave an equal value and none differs, but in some zone fewer than 30 did, or all of them gave one and the same answer: weakly compared, and not counted as compared |
| `threw` | Every case inside the model threw the same on both sides: nothing says what it does when it does not throw |
| `different` | At least one case differs. The smallest input found is named |
| `outside` | It ran, and every case is outside the model (§7.4, §8.1), with the count for each reason |
| `not-run` | It cannot be run, with the reason: a type without a form (§1, §7.3) or no oracle entry |

- **Why 30.** When a function is wrong on one input in ten of those that are
  drawn, 30 equal cases in a row come up in about 4 of 100 runs (0.9^30). With fewer,
  equality says too little. The number was set before it was applied, and it is
  not moved to win or lose a function.
- **One answer is no comparison.** A function that answers `false` in every equal
  case agrees with a model that always says `false`. So the page gives the number of
  different answers (the result, and what the call wrote into its arguments), and with one
  only the function is `weak`. The exception is a result type that has only one value
  (`null`, `undefined`, one literal, or a record of such fields).
- **`equal` is a comparison of some inputs and no proof.** So the report gives for
  each function the cases, how many gave an equal value, how many of the
  library's own calls did, how many threw the
  same on both sides, and how many are outside the model. These parts make up
  all the cases, in each zone; the census fails when they do not. It gives their sums
  over the `equal` functions too.
- **Functions and constants are counted apart.** A constant has one case.
- **A type has nothing to run.** Type-only declarations are in the end-to-end
  number and in none of these counts.
- **The numbers cannot move unseen.** `COMPARED_WITH_NODE`
  (`scripts/lib/census-against-node.mjs`) holds, for each library, how many
  functions and how many constants are `equal`. The census fails when a library
  has fewer, and when it has more until the number is raised. A library that is
  refused or missing has none. It also fails on a
  `different` value in any zone, on a failure of the harness, on a module that
  fails outside of a call, on a difference that a second
  run does not show, and when a library was not compared.
- **Every run compares every value.** No result is stored for a later run: the
  sources of the libraries are pinned, so only this repository changes, and
  nearly every part of it can change a verdict.

The counts are in `.reports/tsl/census/generality/report.md` and `census.json`
(`againstNode`), and each value by name in `against-node.md` beside them.
