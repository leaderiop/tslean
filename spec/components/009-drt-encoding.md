# EL-COMP-009 — `tsl-value/0` canonical value encoding

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-009 |
> | Revision | 1.0 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.0 (2026-09-27): The `tsl-value/0` value forms, the number/string/comparison alignment with EL-COMP-006 and EL-COMP-014, the shared-reference envelope, and the comparator signed-zero rule are established by CCR-EL-109. |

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
