# EL-COMP-009 — `tsl-value/0` canonical value encoding

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-009 |
> | Revision | 1.1 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.1 (2026-09-29): §7 — the Lean oracle protocol (request line, the five outcome shapes, the codec obligations and what the model cannot represent) is established by CCR-EL-153 (T-P4-02). 1.0 (2026-09-27): The `tsl-value/0` value forms, the number/string/comparison alignment with EL-COMP-006 and EL-COMP-014, the shared-reference envelope, and the comparator signed-zero rule are established by CCR-EL-109. |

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
| `{ "int": "<digits>" }` | an integral number, exact base-10 digits with optional leading `-` |
| `{ "negZero": true }` | negative zero |
| `{ "frac": "<decimal>" }` | a finite non-integral number, shortest decimal |
| `"NaN"`, `"+Inf"`, `"-Inf"` | the IEEE sentinels |
| `true`, `false` | booleans |
| `{ "undef": true }` | `undefined` |
| a JSON string | a string with no lone surrogate |
| `{ "utf16": [units…] }` | a string containing a lone surrogate, as UTF-16 code units |
| `{ "arr": [v…] }` | an array / list |
| `{ "rec": [[k, v]…] }` | a record, fields in declaration order; `k` is a JSON string |
| `{ "map": [[k, v]…] }` | a `Map`, insertion-ordered entries |
| `{ "set": [v…] }` | a `Set`, insertion-ordered distinct values |
| `{ "variant": [tag, v] }` | a discriminated-union value, dispatched by tag |
| `{ "ref": n }` | a shared reference to slot `n` of the nearest enclosing `{ "shared": … }` envelope |
| `{ "shared": { "slots": [v…], "root": v } }` | a captured root with shared identity slots |

`null`, bare JSON numbers, and bare JSON arrays are not modeled values and
MUST be rejected by both decoders. JSON numbers occur only for UTF-16 code
units and slot indices — never for modeled values — so no encoding depends on
float precision. A tagged object MUST hold exactly one key; an unknown tag is
rejected.

## 2. Numbers, negative zero, and `frac`

Integral numbers travel as exact base-10 digit strings, so values beyond the
safe-integer range (for example `2^70`) survive byte-exact. Non-integral
numbers carry their shortest decimal. On the TS side both decode back to the
identical double.

Both ECMAScript zeros decode as `int 0` in the Lean value model (EL-COMP-006
§2). The TS encoder therefore emits `{ "negZero": true }` where a captured
value is `-0`, and **the comparator treats `negZero` as equal to `int 0`**:
sign-observing operations (`Object.is`, division by a zero divisor,
`Math.atan2`, `Math.sign` feeding a sign observation) are outside the verified
model per EL-COMP-006 §2 and are refused before they can produce a value whose
comparison would need a zero's sign. A `frac` is a value whose magnitude is
deliberately erased on the Lean side; the TS side keeps the decimal so its own
decoding is exact, and a golden `frac` case uses the empty decimal so the
canonical forms agree on both sides.

## 3. Strings

A string without lone surrogates encodes as a plain JSON string (any valid
Unicode scalar content, including astral characters). A string containing an
unpaired surrogate encodes as `{ "utf16": … }` with one JSON number per
UTF-16 code unit, because JSON tooling cannot be relied upon to carry a lone
surrogate intact. The unit values MUST be integers in `[0, 0xFFFF]`. Decoding
the plain form yields a scalar-value string view; decoding the `{utf16}` form
yields the exact code-unit sequence (EL-COMP-014 §1).

## 4. Records, maps, and sets

Records keep declaration order; the type-guided TS encoder omits an optional
field that is absent and encodes a present `undefined` field as
`{ "undef": true }`, so absence and `undefined` remain distinct. Map entries
and set members keep insertion order. Map and set keys are primitive values
encoded with the same value forms (ADR-EL-012's identity rule: primitives
only). Keys that decode to `-0` fold to `int 0` in the Lean key vocabulary
(EL-COMP-006 §2, EL-COMP-015 SameValueZero).

## 5. Shared references

A `{ "shared": … }` envelope resolves identity: `slots` are decoded and
resolved left to right, and a `{ "ref": n }` names the `n`-th resolved slot.
A slot MAY reference earlier slots only; a forward or out-of-range reference
MUST fail the decode on both sides. After resolution the root carries the
values with references substituted; the comparator compares the resolved root.

## 6. Round-trip and validation obligations

Both decoders MUST reject malformed encodings (wrong payload shapes,
out-of-range units, unknown tags, multi-key tagged objects, invalid
references) instead of guessing. The golden corpus MUST keep both decoders
aligned: every case decodes and re-encodes to the same canonical form on each
side, and the committed Lean mirror `lean/TsLean/Tests/Value.lean` is checked
against the corpus by `pnpm check` (vitest freshness plus `lake build`).

## 7. The Lean oracle protocol

The Lean side of a DRT comparison is the executable `tsl-oracle`
(`lake build tsl-oracle`, root `lean/TsLeanCorpus/Oracle.lean`). It runs the
**generated definitions themselves** — the constants the proofs are about, with
no `implemented_by` substitute and no re-implementation — on decoded
`tsl-value/0` arguments. The per-module oracles
`lean/TsLeanCorpus/<Module>/Oracle.lean` and the root are generated with the
corpus by `scripts/gen-corpus-lean.mjs` (`packages/translate/src/oracle.ts`);
the shared runtime is `lean/TsLean/Oracle.lean`.

### 7.1 Requests

One process serves many requests. Each stdin line is one JSON object
`{"fn": "<id>", "args": [v…]}` where `<id>` is the TSIR declaration id of a
function or module constant (`v:<module path>#<name>`) and each `v` is a
`tsl-value/0` value (§1), one per declared parameter (none for a constant). The
oracle answers every request line with exactly one stdout line and flushes it;
blank lines are ignored and end of input ends the process.

### 7.2 Outcomes

An answer line is exactly one of:

| Answer | Meaning | Compared? |
| --- | --- | --- |
| `{"ok": v}` | normal completion with the encoded result | yes |
| `{"throw": v}` | a JavaScript exception (`JsFault.thrown`) with the encoded thrown value | yes |
| `{"fail": "<reason>"}` | execution left the verified model (`JsFault.model`): `unsafeNumber`, `nonIntegral`, `signOfZero`, `unsupported`; or `input:<reason>` when an argument cannot enter the model faithfully (§7.4) | no — outside the model |
| `{"none": "external" \| "divergence"}` | the run returned `none`: `external` when the function's call closure reaches an unmodelled library operation (an `opaque` whose compiled default is `none`; the model leaves the value undetermined), `divergence` otherwise (the model denotes ⊥) | no — outside the model |
| `{"error": "<message>"}` | the request itself is wrong (unknown id, wrong arity, a malformed or ill-typed argument, a declaration with no oracle and why); nothing ran | never — a harness defect |

These shapes MUST stay distinct: a model failure, a returned `none` or a
request error is never reported as a value. A divergence that the compiled
code performs (a `partial_fixpoint` recursion that never returns) produces no
answer; the runner's per-call timeout classifies it `div?` (outside the model)
and restarts the process. A process that dies (an exhausted native stack)
answers nothing for that request and is classified and restarted the same way.
A function that cannot throw is run at `ε := Empty`, so no `throw` answer can be
fabricated for it.

### 7.3 Codecs

Decoding is guided by the TSIR types of the declaration, not by the Lean type:
numbers, strings, booleans and `undefined` decode into `JsNum`, `JsString`,
`Bool` and `Unit`; arrays, tuples, `T | undefined`, `Map` and `Set` into
`List`, products, `Option`, `JsMap` and `JsSet`; string-literal unions and
literal types accept only their members; a record decodes from `{rec}` with
declared fields only, each at most once and every required field present; a
discriminated union decodes from `{variant}` by tag; a `lib`/`opaque` value
passes through as `TslValue`. Encoding is the exact inverse and emits a record
in the declaration's field order (§4). Because two record declarations of one
structural shape are one Lean type (the canonical record shapes of `lean/TsLeanCorpus/Shapes.lean`) while
their field orders may differ, the codecs are named per declaration, not
type-class instances per Lean type. A declaration whose type has no
`tsl-value/0` form (`null`, `bigint`, function values, an option whose `none`
is `null`) has no oracle: its entry answers `{"error": "no oracle for <id>:
<reason>"}`, and the generated dispatch table reports the reason.

### 7.4 What the model cannot represent

The comparator applies these equivalences, and only these, when it compares an
`ok`/`throw` answer with the TypeScript capture:

- `{"negZero": true}` equals `{"int": "0"}` (§2).
- A Lean `frac` answers `{"frac": ""}`: a fraction on the TS side agrees with
  it whatever its decimal (the model erased the magnitude; EL-COMP-006 §1).
- An optional record field (`name?: T`) is one `Option` in Lean: an absent
  field and a present `undefined` both decode to `none`, and `none` encodes as
  an absent field. The comparator treats an optional field that is absent as
  equal to one holding `{"undef": true}`.
- Two map keys or set members that are both fractions cannot be told apart in
  the model; such an argument answers `{"fail": "input:nonIntegral"}`.
- An engine limit on the TS side (a `RangeError` for an exhausted call stack)
  is not ECMAScript semantics and is classified outside the model, like `div?`.

