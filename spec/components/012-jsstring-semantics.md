# EL-COMP-012 — `JsString` semantics

> **Document Control**
>
> | Property | Value |
> | --- | --- |
> | Document ID | EL-COMP-012 |
> | Revision | 1.12 |
> | Effective Date | 2026-09-27 |
> | Status | Effective — normative component specification |
> | Author | Effect Lean Engineering |
> | Change History | 1.12 (2026-12-23): CCR-EL-372 — T-P6-99 (ADR-EL-005; TSL-C3) §6: `s.trim()`, `s.trimStart()` and `s.trimEnd()` are the call forms `String.trim`, `String.trimStart` and `String.trimEnd`, emitted as the total functions of the same names, where each call was an opaque external that may throw anything. A receiver that is not a string value stays the opaque external. §9 cites the clauses of the edition the built-in catalogue cites. The white space set is unchanged. |
> | Change History | 1.11 (2026-12-18): CCR-EL-340 — T-P6-73 (ADR-EL-001, ADR-EL-009, ADR-EL-015) §6.1: `String#matchAll` and a function replacement of `replace`/`replaceAll` run the engine. `s.matchAll(re)` is the form `String.matchAll:regexp` (`TsLean.JsString.matchAllRegExp`: the list of every match array) only where its iterator is consumed at once, as the iterable of a `for…of` or the operand of a spread in an array literal, and only for a literal with `g` at the call; there the front end types the call `REGEXP_MATCH_LIST_TYPE` (`(string | undefined)[][]`). Every other use (the iterator as a value, `Array.from`, a spread argument, no `g`, a `const` with `g`) keeps the iterator type, refused `TSL-E102`/`TSL-E305`/`TSL-E214`. `s.replace(re, fn)` and `s.replaceAll(re, fn)` are `String.replace:regexp:fn` / `String.replaceAll:regexp:fn` (`TsLean.JsString.replaceRegExpFn` / `replaceAllRegExpFn`): every match found first, then the replacer called per match with `TsLean.JsString.ReplacerCall` (the match array, the position, the string); each declared parameter is read at its kind (`replacerParamKind`: `string`, `string | undefined`, `number`), and a wrong one fails the model. The two `:fn` forms are `LASTINDEX_FREE_FORMS`; `matchAll` writes no argument (it matches on a clone). |
> | Change History | 1.10 (2026-12-17): CCR-EL-335 — T-P6-44 (ADR-EL-001, ADR-EL-009, ADR-EL-015) §6.1: the match array and three more call forms of the engine. The TypeScript lib's `RegExpMatchArray` and `RegExpExecArray` map to `(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE`, Lean `List (Option JsString)`): the lib types the elements `string`, but a capture that did not participate is `undefined`, so every producer (a call form, a parameter, an opaque external) carries it; an element read at the lib's `string` type is a narrowing that fails the model on `undefined`, and a read of the array's own `index`, `input`, `groups` or `indices` is refused `TSL-E214`. New forms: `RegExp.exec` (`TsLean.RegExp.exec`, `test`'s receiver rule), `String.match:regexp` (`TsLean.JsString.matchRegExp`: `exec`'s array without `g`, every matched substring with `g`), `String.search:regexp` (`TsLean.JsString.searchRegExp`) and `String.replaceAll:regexp` (`TsLean.JsString.replaceAllRegExp`, only for a literal with `g` at the call: without `g` JavaScript throws a `TypeError`); all are `LASTINDEX_FREE_FORMS`. The module-state scan (EL-COMP-005 §2.1, `TSL-E244`) reads a `test`/`exec` call on a fresh literal or a `const` literal without `g` as writing nothing, through the lowering's own reading of the source (`regexSourceAt`). `matchAll` and a function replacement of `replace` stay the opaque external. A symbol-keyed member is no record field (`TSL-E102`, `symbolKeyOf`). |
> | Change History | 1.9 (2026-12-13): CCR-EL-308 — T-P6-07 (ADR-EL-001, ADR-EL-009, ADR-EL-015) adds §6.1: a regular-expression literal is the modelled value `TsLean.RegExp` (the call form `RegExp.literal`, its pattern compiled by `compileRegex` of `@ts-lean/tsir/builtins`), matched by a backtracking engine over UTF-16 code units (code points under `u`) that follows ECMA-262 §22.2.2 (`lean/TsLean/Regex.lean`); the call forms `RegExp.test`, `String.replace:regexp` (a string replacement, GetSubstitution with `$n`) and `String.split:regexp` (RegExp.prototype[@@split], captures spliced in) are emitted to it. `RegExp.test` and `String.replace:regexp` are selected only on a fresh literal or a `const` literal without `g` (`lastIndex` unobservable), `String.split:regexp` on a literal or any `const` literal; every other receiver stays the opaque external (`TSL-E313`), every other pattern of `replace`/`split` too (a parameter may be sticky or a subclass), and a `replace`/`replaceAll`/`match`/`search` given a regular expression records the `lastIndex` write on it. Under `u` a back-reference compares characters, and a `\B` or negative lookahead that can match between the halves of a surrogate pair (a position V8 tries) is refused. What the engine does not carry is `TSL-E247` (EL-COMP-008); §6's regex sentence and §14's list narrow accordingly. |
> | Change History | 1.8 (2026-12-13): CCR-EL-306 — T-P6-20 (ADR-EL-009; EL-COMP-005 revision 1.31, `tsir/0.13`) §2: `s < t`, `s <= t`, `s > t`, `s >= t` on two strings are extracted (the TSIR node `rel`, where the front end refused `TSL-E212`) and emitted as `TsLean.JsString.lt` / `le` / `gt` / `ge`, `gt` and `ge` the swapped `lt` and `le` (`gt_iff_lt`, `ge_iff_le`, `gt_irrefl`, `ge_refl`, `le_eq_not_gt`); a comparison of a string with a number, or with a union of string and number members, is ECMA-262 IsLessThan, `TsLean.JsStrNum.lt` / `le` / `gt` / `ge` (two strings by code units, otherwise StringToNumber, EL-COMP-006 §5, and the number order, NaN false). `scripts/grids/relational.mjs` checks both against Node over non-BMP characters, lone surrogates, proper prefixes and numeric strings. |
> | Change History | 1.7 (2026-12-13): CCR-EL-305 — T-P6-17 (ADR-EL-001, ADR-EL-007) §6 names the call form `Error.new` (a `FormId`): `new Error(s)` and the six NativeErrors with one string message keep the message as its code units, unchanged (ToString of a string is the string, ECMA-262 §20.5.1.1 step 3), and with no message the message is the empty string; the constructor's name is the record's `name` (`TsLean.JsError`, EL-COMP-008 revision 1.75). No other row changes. |
> | Change History | 1.6 (2026-12-12): CCR-EL-303 — T-P0-78 (ADR-EL-005) gives `s.includes(t)` and `s.includes(t, position)` their own translator row: the call form `String.includes` (§6, a `FormId`), emitted as `TsLean.JsString.includes` (§8: a search over UTF-16 code units, the position clamped to `[0, len]`, an empty needle always found, a `frac` position fails `nonIntegral`), where the call was the opaque external. A needle that is not a string, a position that is not a plain number and a receiver that is not a string value stay the opaque external. The §8 row is unchanged. |
> | Change History | 1.5 (2026-12-12): CCR-EL-299 — T-P5-09 §6 names the call form `JSON.parse` (the JSON adapter, EL-COMP-011 §12) and its string rows: the text is read as UTF-16 code units, a string's units from `0x20` up other than `"` and `\` stand for themselves (a lone surrogate too), `\u` plus four hex digits of either case is one unit, the short escapes are `\" \\ \/ \b \f \n \r \t`, and whitespace is tab, line feed, carriage return and space only (`TsLean.Json.parse`). No other row changes. |
> | Change History | 1.4 (2026-11-30): CCR-EL-248 — T-P5-06 §6 names the call form `JSON.stringify` (the JSON adapter, EL-COMP-011 §12) and its string row: `QuoteJSONString` over code units, a lone surrogate escaped as lowercase `\uXXXX`, a surrogate pair copied (`TsLean.Json.quote`). No other row changes. |
> | Change History | 1.3 (2026-10-08): CCR-EL-223 — T-BLT-14 (C03.15; D-03) gives `s.at(i)` its own translator row: the call form `String.at` (§6, a `FormId`), emitted as `TsLean.JsString.atIdx` (§4; fallible: a `frac` index fails `nonIntegral`), where the call was the opaque external. The bracket read `s[i]` stays `get`; the two are tested side by side on the same inputs. |
> | Change History | 1.2 (2026-10-06): CCR-EL-218 — T-BLT-09 (C03.2; D-03) §6 names the call form of the `split` row, the `FormId` `String.split` (`libCall.form`, EL-COMP-005 §6.2), so that `scripts/check-builtin-ids.mjs` (check-step 83) can hold the catalogue's form list and this specification in agreement. Documentation only: no behaviour changes. |
> | Change History | 1.1 (2026-09-30): CCR-EL-171 — T-P2-29 completes the order laws of §2 in the library: `lt_trans`, `le_trans` and `le_antisymm` join `lt_irrefl`, `lt_asym`, `lt_total` and `le_iff_lt_or_eq`, so the code-unit order is a strict total order by theorem, and the comparator-less `sort()` of a string array (EL-COMP-014 §7, `TsLean.Array.sortDefaultStr`) is proved a unique sorted permutation. |
> | Change History | 1.0 (2026-09-27): CCR-EL-103 — The `JsString` domain, UTF-16 code-unit representation, scalar-value construction boundary, code-unit total order, the `ToIntegerOrInfinity` index model with its `frac` failure policy, indexing and slicing, string search with the empty-pattern rows, `split` with the code-unit separator, the `trim` whitespace set, `repeat`/padding with the engine-length boundary, GetSubstitution for string-pattern replacement, and the ASCII-only case-mapping model are established. |

This document is the normative string contract shared by the TypeScript
front-end, `TsLean`, the translator, and differential tests. It implements
[ADR-EL-009](../decisions/009-jsstring-utf16-code-units.md) against
[ECMA-262 String objects](https://tc39.es/ecma262/#sec-string-objects)
(§22.1) and the string-expression evaluation rules (§13). Where this
deliberately partial model cannot determine the JavaScript result, it fails
explicitly; it MUST NOT guess or silently narrow the input domain. Every
normative row below is exercised by a Node-derived grid
(`lean/TsLean/Tests/GridString.lean`, generated by `scripts/grids/string.mjs`);
a disagreement between this document and Node is a specification defect and
requires a new CCR, with Node authoritative for the observable JavaScript
result.

## 1. Value domain and construction

```lean
structure JsString where
  units : Array UInt16
deriving Repr, DecidableEq, Hashable
```

A JavaScript string is a sequence of UTF-16 code units (ECMA-262 §6.1.4).
`units` holds exactly those code units, so lone surrogates are first-class
values and `"😀".length` is 2. Lean `String` stores Unicode scalar values and
cannot represent lone surrogates; it is therefore not the runtime
representation.

| JavaScript form | Model | Notes |
| --- | --- | --- |
| literal `"…"` without lone surrogates | `JsString.ofString "…"` | encodes scalar values to UTF-16 (ECMA-262 §11.8.4): values up to `0xFFFF` become one unit, astral values the pair `0xD800 + (v − 0x10000) / 0x400`, `0xDC00 + (v − 0x10000) % 0x400` |
| literal containing a lone surrogate | `JsString.ofUnits #[…]` | the translator chooses this form; the units are the literal's code units |
| valid scalar-value view | `JsString.toString? : JsString → Option String` | `none` exactly when a lone surrogate occurs; exists for proof ergonomics, never the runtime representation |
| `s.length` | `units.size` as `JsNum.int` (§2; ECMA-262 §22.1.4.1) | `"😀".length` is `2` |

## 2. Equality and ordering

| JavaScript form | Normative result |
| --- | --- |
| `s === t`, `s !== t` | equality of the unit arrays (`strictEq`, §2; ECMA-262 §22.1.3.15); the derived `DecidableEq` decides it |
| `s < t`, `s <= t`, `s > t`, `s >= t` | lexicographic comparison over code units with a proper prefix ordered first (`lt`/`le`, §2.1; ECMA-262 §7.2.13 step 3); `>` and `>=` are `gt`/`ge`, the swapped `lt`/`le` |
| `x < y` … where `x` or `y` is a number, or a union of string and number members | ECMA-262 IsLessThan (§7.2.13) on `JsStrNum` operands (`TsLean.JsStrNum.lt`/`le`/`gt`/`ge`): two strings by the code-unit order above, otherwise each operand by ToNumeric (`JsNum.ofJsString` for a string, EL-COMP-006 §5) and the two numbers by `JsNum.lt`/`le`, which are `false` on NaN (`"10" < 9` is `false`, `"10" < "9"` `true`, `"abc" < 1` and `1 < "abc"` both `false`) |

The code-unit order is a strict total order. `lt_total` proves every pair is
ordered one way or equal, `lt_irrefl` and `lt_asym` its irreflexivity and
asymmetry, `lt_trans`/`le_trans` its transitivity, `le_antisymm` the
antisymmetry of `le`, and `le_iff_lt_or_eq` relates `le` to `lt` and equality;
`gt_iff_lt` and `ge_iff_le` state that `>` and `>=` are the swapped `<` and `<=`,
and `le_eq_not_gt` that `<=` is the negation of `>` (no pair of strings is
unordered, unlike numbers with NaN).
This is what makes JS `sort()` on strings deterministic (the stable sort of a
string array is its unique `le`-sorted permutation, EL-COMP-014 §7), and it fixes EV-11: JavaScript orders `"😀"` before `"！"`
because the comparison sees the leading surrogate `0xD83D < 0xFF01`, while
Lean's code-point `String` order says the opposite. Proofs about sorted string
lists MUST use `JsString.lt`/`le`, never Lean's `String` order.

## 3. Index model

Every operation taking an index applies
[ToIntegerOrInfinity](https://tc39.es/ecma262/#sec-tointegerorinfinity)
(ECMA-262 §7.1.21) to a `JsNum`: `nan` folds to `+0`, integers are already
integral, `±Infinity` participates in clamping. A **`frac` index has no
normative row**: JavaScript would truncate a value the `JsNum` domain
deliberately erases, so the operation fails `nonIntegral` — the same policy as
EL-COMP-006 §1. The grids assert each such failure and check that the argument
really is non-integral, so the boundary is differential, not decorative.

Clamping follows the per-operation ECMA algorithm: `slice` clamps relative
indices (negative counts from the end); `substring` and the search positions
clamp absolutely; positions are validated against `[0, len]` before access.

## 4. Indexing and code access

| JavaScript form | Model | Notes |
| --- | --- | --- |
| `s[i]` | `get`: a one-unit string for an exact integer `i` with `0 ≤ i < len`, otherwise `none` (undefined) | a property lookup, never an error; `s[1.5]`, `s[-1]`, `s[NaN]`, `s[Infinity]` are `undefined` |
| `s.at(i)` | `atIdx`: like `get`, but a negative `i` counts from the end; out of range is `none` | `nan` folds to `+0`; `frac` fails `nonIntegral` |
| `s.charAt(i)` | the one-unit string at `i`, or `""` when out of range | `nan` folds to `+0` (`"abc".charAt(NaN)` is `"a"`) |
| `s.charCodeAt(i)` | the code unit at `i` as `JsNum.int`, or `nan` when out of range | a lone surrogate returns its own unit value |
| `s.codePointAt(i)` | the code point whose encoding starts at `i` — decoding a valid surrogate pair — the unit itself for a lone surrogate, `none` (undefined) when out of range | `"😀a".codePointAt(1)` is `0xDE00`, `codePointAt(0)` is `128512` |

## 5. Concatenation

| JavaScript form | Normative result |
| --- | --- |
| `s + t`, template-literal assembly | `append`: concatenation of the unit arrays (§5); numbers and booleans convert through the EL-COMP-006 §5 `String()` row first, never through implicit coercion |

`append_assoc` and `length_append` are provided as spec lemmas for proofs.

## 6. `split`

`s.split(sep, limit)` (ECMA-262 §22.1.3.22) with a string separator; a regular-expression
separator is §6.1's call form.

- The limit goes through `ToUint32` (reusing the EL-COMP-006 §6 conversion, so
  `NaN` gives `0`, a negative wraps modulo `2^32`, `Infinity` gives `0`); a
  limit of `0` yields `[]`; an absent limit is `2^32 − 1`. A `frac` limit fails
  `nonIntegral`.
- An absent separator returns `[s]`.
- `sep = ""` splits into **code units**, breaking surrogate pairs exactly like
  JS (`"a😀b".split("")` is `["a", "\uD83D", "\uDE00", "b"]`), truncated by the
  limit.
- Otherwise the result is the segments between successive non-overlapping
  matches, scanned left to right; empty segments are kept (`",".split(",")` is
  `["", ""]`, `"".split(",")` is `[""]`).

The translator row of `split` is the call form `String.split` (a `FormId`, recorded on the
`libCall` as `form`, EL-COMP-005 §6.2).

The translator row of `at` (§4) is the call form `String.at`, recorded the same way: exactly one
argument of type `number` over a string value. It emits `atIdx`, the only function the translator reaches for
`s.at(i)`; the bracket read `s[i]` is `get`, never `atIdx` (a negative index is `undefined` for `s[i]` and counts from
the end for `s.at(i)`). A receiver that is not a string value and an index that is not a plain number stay the opaque
external.

The translator row of `includes` (§8) is the call form `String.includes`, recorded the same way: a string needle (a
string or string-literal type) and an optional position of type `number`, over a string value. It emits `includes`, a
search over UTF-16 code units, so a surrogate half matches inside a pair (`"😀".includes("\uDE00")` is `true`) and an
empty needle is found at every clamped position (`"".includes("")` is `true`). A needle of another type (JavaScript
converts it with `ToString`, and a RegExp needle throws a `TypeError`), a position that is not a plain number and a
receiver that is not a string value stay the opaque external.

The translator rows of `trim`, `trimStart` and `trimEnd` (§9) are the call forms `String.trim`, `String.trimStart` and
`String.trimEnd`, recorded the same way: no argument, over a string value. Each emits the function of its name, which is
total: the call throws nothing and cannot fail the model. A receiver that is not a string value stays the opaque external,
and so do the Annex B aliases `trimLeft` and `trimRight`.

A string serialized by the call form `JSON.stringify` (the JSON adapter, EL-COMP-011 §12) is quoted by
`QuoteJSONString` (ECMA-262 §25.5.2.3, well-formed since ES2019) over its **code units**: a surrogate pair is copied,
a lone surrogate and every other unit below `0x20` become `\u` plus four lowercase hex digits, and `\b \t \n \f \r \" \\`
keep their short escapes (`TsLean.Json.quote`). The call form's other rows (numbers, booleans, `null`, arrays, tuples)
are EL-COMP-011 §12's.

A string read by the call form `JSON.parse` (the JSON adapter, EL-COMP-011 §12, T-P5-09) is read as its **code units**
against the JSON text grammar: a unit from `0x20` up other than `"` and `\` stands for itself inside a string (a lone
surrogate too), `\u` with four hexadecimal digits of either case is one code unit (`"\uD800"` is the lone surrogate), the
short escapes are `\" \\ \/ \b \f \n \r \t`, and whitespace is tab, line feed, carriage return and space only
(a leading no-break space is a `SyntaxError`). Its numbers, objects and thrown error are EL-COMP-011 §12's
(`TsLean.Json.parse`).

A string passed as the message of the call form `Error.new` (`new Error(s)`, and `new EvalError(s)`, `new RangeError(s)`,
`new ReferenceError(s)`, `new SyntaxError(s)`, `new TypeError(s)`, `new URIError(s)`; ECMA-262 §20.5.1.1, §20.5.6.1,
T-P6-17) is kept as its code units, unchanged: ToString of a string is the string, so the constructor runs no user code
and never throws. With no message the error's `message` is the empty string (the prototype's, §20.5.3.2), and its `name`
is the constructor's (`"TypeError"`, …). The value is the error record `{ name, message }` (`TsLean.JsError.construct`,
`TsLean.JsError.constructEmpty`), carried as its `tsl-value/0` view; a message that is not a string and an `options`
argument stay refused (`TSL-E205`, EL-COMP-008).

### 6.1 Regular expressions (T-P6-07)

A regular-expression literal `/p/f` evaluates to a new `RegExp` object (ECMA-262 §13.2.7.3). The front end lowers it to
the call form `RegExp.literal` of the `RegExp` constructor row, its two arguments the pattern and the flags as written;
the TSIR type of the value is the opaque `es/RegExp`, carried by the translator as `TsLean.RegExp` (the TypeScript
type `RegExp` maps to it; a literal is its only producer, `new RegExp(…)` stays refused). The pattern is compiled once,
by `compileRegex` (`@ts-lean/tsir/builtins`), the same function for the front end's refusal and the translator's
emission, into a `TsLean.Regex.Node` (`lean/TsLean/Regex.lean`):

- The matcher is the continuation-passing Matcher of ECMA-262 §22.2.2 over the **code units** of the input; under the
  `u` flag a surrogate pair is read as one code point (a lone surrogate as itself), and AdvanceStringIndex steps a code
  point. Alternatives are tried left to right, quantifiers greedy or lazy as written, an iteration past the minimum that
  matches the empty string fails, the captures of a quantified atom are reset at each iteration, a lookahead is matched
  once and never backtracked into, a back-reference to an undefined capture matches the empty string. Under `u` a
  back-reference compares characters (§22.2.2.7.4 over the code-point list): the captured code units must not end on
  the lead half of a surrogate pair of the input, so `/(.)\1/u` does not match `"\uD83D🐀"`.
- Character sets are ranges. A negated class, `.` (without `s`: everything but the line terminators) and the class
  escapes `\d\D\s\S\w\W` are complemented by the compiler over the code units (code points under `u`). Under `i` every
  set is closed under Canonicalize (§22.2.2.7.3, without `u`: the single code unit `toUpperCase` gives, kept unless it
  takes a non-ASCII unit into ASCII), so `/k/i` does not match the Kelvin sign and `/s/i` not the long s.
- `^`/`$` match at line terminators under `m`; `\b`/`\B` read `[A-Za-z0-9_]`.
- The engine is total: it runs on a fuel bound computed from the input and the pattern, and a run that exhausts it is
  the model failure `unsupported`, never an answer.

Refused, `TSL-E247` (EL-COMP-008), naming the construct and its offset in the literal: lookbehind, named groups and
`\k`, `\p{…}`, group modifiers, the flags `d`, `y` (sticky matching reads and writes `lastIndex`) and `v`, `i` together
with `u` (simple case folding), a back-reference under `i`, and the Annex B spellings the subset does not read (a
legacy octal escape, an identity escape of a letter or a digit, a lone `{`, a quantified lookahead, a class range with
a class escape at one end). Also refused under `u`: a `\B` or a negative lookahead on a path through the pattern that
reads no character, when no such path avoids them. V8 (the DRT oracle) also tries a match between the two halves of a
surrogate pair, a position ECMA-262 never tries (RegExpBuiltinExec advances by AdvanceStringIndex), and there no
character can be read and `^`, `$`, `\b` fail, while `\B` and a negative lookahead succeed (`/\B/u.test("a😀b")` is
`true` in Node); a pattern with a path made only of the empty pieces (`(?:)`, `x*`, a back-reference, a positive
lookahead over them) already matches at the pair's lead and never reaches the middle, so it is admitted.

The call forms that run the engine (all fallible: the fuel bound):

| Call | Form | Emitted |
| --- | --- | --- |
| `re.test(s)` | `RegExp.test` | `TsLean.RegExp.test`: a match at some position from 0 |
| `s.replace(re, r)` | `String.replace:regexp` | `TsLean.JsString.replaceRegExp`: the first match, every match under `g`, replaced by GetSubstitution of the string `r` (`$$`, `` $` ``, `$&`, `$'`, `$n`/`$nn`, a two-digit index naming no capture read as one digit, an undefined capture as the empty string) |
| `s.split(re)`, `s.split(re, limit)` | `String.split:regexp` | `TsLean.JsString.splitRegExp`: RegExp.prototype[@@split], sticky matches, an empty match never splitting at the previous piece's end, the captures spliced in, the limit through `ToUint32` |
| `re.exec(s)` | `RegExp.exec` | `TsLean.RegExp.exec` (T-P6-44): the match array of the first match from 0, `null` when none |
| `s.match(re)` | `String.match:regexp` | `TsLean.JsString.matchRegExp` (T-P6-44): without `g` the `exec` array; with `g` every matched substring (an empty match advancing one character, a code point under `u`), `null` when none |
| `s.search(re)` | `String.search:regexp` | `TsLean.JsString.searchRegExp` (T-P6-44): the position of the first match from 0, or -1 (`g` changes nothing: `lastIndex` is saved and restored) |
| `s.replaceAll(re, r)` | `String.replaceAll:regexp` | `TsLean.JsString.replaceAllRegExp` (T-P6-44): `replace` under `g`, for a literal with `g` at the call only |
| `for (const m of s.matchAll(re))`, `[...s.matchAll(re)]` | `String.matchAll:regexp` | `TsLean.JsString.matchAllRegExp` (T-P6-73): the match array of every match from 0, in order (an empty match advancing one character, a code point under `u`), for a literal with `g` at the call only |
| `s.replace(re, fn)` | `String.replace:regexp:fn` | `TsLean.JsString.replaceRegExpFn` (T-P6-73): the first match, every match under `g`, found first; then `fn` called per match, in order, its result replacing the match |
| `s.replaceAll(re, fn)` | `String.replaceAll:regexp:fn` | `TsLean.JsString.replaceAllRegExpFn` (T-P6-73): `replaceRegExpFn` under `g`, for a literal with `g` at the call only |

`RegExp.test` is selected only where the receiver's `lastIndex` is unobservable: a literal at the call (fresh), or a
`const` binding whose initializer is a literal without `g`; `exec` and `test` read and write `lastIndex` only under `g`
or `y`. Any other receiver (a parameter, a `let`, a `const` with `g`) keeps the catalogue's receiver write and stays the
opaque external, refused `TSL-E313` on a value that is not fresh. The `:regexp` string forms read only a regular
expression the model represents: a literal at the call, or a `const` bound to a literal. Any other source (a parameter,
a field, a call result, a `let`) may be a sticky or `v` regex, a subclass overriding `[Symbol.replace]`,
`[Symbol.split]` or `exec`, or an instance with its own `exec`, so the call stays the opaque external (its parameter
type is the lib's protocol record, refused `TSL-E305`). `split` never writes its separator (it matches on a new
splitter object), so a `const` with `g` is admitted there. `replace` under `g` writes `lastIndex := 0` on its pattern
(§22.2.6.11 step 11.c, and RegExpBuiltinExec's final failed match), which a frozen regular expression would make throw:
`String.replace:regexp` is selected, like `RegExp.test`, only for a fresh literal or a `const` literal without `g`
(where the write lands on an object nothing else reaches, or does not happen), and its `libCall` writes nothing
(`LASTINDEX_FREE_FORMS`). Every other `replace`, `replaceAll`, `match` or `search` given a regular expression records
the write on `args[0]` (`builtinCallOf`), so a `const` with `g` given to `replace` is written module state. A
string pattern of `replace` stays the opaque external (a function replacement: T-P6-73 below); a `split` capture that is undefined
fails the model `unsupported` (a `string[]` holds no `undefined`). The value has no `tsl-value/0` codec (the wire format has no regular expression): a
record field that holds one gets no codec, nor does any declaration holding that record, an oracle parameter or result
of that type is refused, and a thrown regular expression is `TSL-E509`.

**Match arrays (T-P6-44).** The lib's `RegExpMatchArray` and `RegExpExecArray` map to the TSIR type
`(string | undefined)[]` (`REGEXP_MATCH_ARRAY_TYPE` of `@ts-lean/tsir/builtins`; Lean `List (Option JsString)`), and
`RegExpMatchArray | null` to its option with `null` absent. The lib types the elements `string`, but a capture that did
not participate is `undefined` (RegExpBuiltinExec step 33.a), so the carrier keeps the absent value whoever produced the
array (a call form, a parameter, an opaque external): `m[i]` at the lib's `string` type is a narrowing of the joined
option (a wrong one, an undefined capture or an index past the end, fails the model, never a wrong value), and `m[i]` at
`string | undefined` (with `noUncheckedIndexedAccess`) is the joined option itself. The array's own properties `index`,
`input`, `groups` and `indices` are not carried; a read of one is refused `TSL-E214`. `RegExp.exec` takes `test`'s
receiver rule; `String.match:regexp`, `String.search:regexp` and `String.replaceAll:regexp` take the `:regexp` argument
rule, and all four are `LASTINDEX_FREE_FORMS` (a fresh literal or a `const` literal without `g`: `match` under `g` sets
`lastIndex` to 0, `search` saves and restores it). `replaceAll` with a regular expression without `g` throws a
`TypeError` (§22.1.3.20 step 2.b), which the model does not throw: the form is selected only for a literal at the call
whose flags hold `g` (a `const` with `g` is shared `lastIndex` state), and the Lean function fails the model on any
other value. `matchAll` and a function replacement: T-P6-73 below. The module-state scan (EL-COMP-005 §2.1, `TSL-E244`) counts the catalogue's
receiver write of `test` and `exec` except on a fresh literal or a `const` literal without `g`, read by the lowering's
own function (`regexSourceAt`), so the call the lowering selects as writing nothing is the call the scan counts as
writing nothing. A member keyed by a symbol is no record field (the lib's protocol records `{ [Symbol.match](…) }`,
`{ [Symbol.split](…) }` that type a non-form argument, `Iterable`'s `[Symbol.iterator]`, a program's `unique symbol`
key): every record path of the type mapper refuses it `TSL-E102` (`symbolKeyOf`), and the checker's name for it, which
carries a symbol id that changes from run to run, reaches no declaration name and no message. A non-form argument of
`replace`, `match` or `search` therefore keeps the catalogue's write (`TSL-E313`), and one of `split` is the opaque
external.

**`matchAll` and a function replacement (T-P6-73).** `s.matchAll(re)` returns an iterator (RegExp.prototype[@@matchAll]
§22.2.6.9, %RegExpStringIteratorPrototype%.next §22.2.9.2.1), which TSIR has no value for, and an iterator is spent by
its one pass. The front end therefore types the call as the list of its match arrays (`REGEXP_MATCH_LIST_TYPE`,
`(string | undefined)[][]`, Lean `List (List (Option JsString))`) only where the call itself is that one pass: the
iterable of a `for…of` or the operand of a spread in an array literal, through parentheses. There the list and the
iterator yield the same match arrays, in order, from `lastIndex = 0` (the iterator's clone of a fresh literal starts
there), an empty match advancing one character (a code point under `u`); the call writes no argument (it matches on a
clone, §22.2.6.9). The form `String.matchAll:regexp` takes a
literal with `g` at the call only: without `g` the call throws a `TypeError` (§22.1.3.14 step 2.b.iii), which the model
does not throw (the Lean function fails the model on such a value), and a `const` with `g` is shared `lastIndex` state
its clone would start from. Every other use keeps the checker's iterator type: the iterator as a value, a second pass,
`Array.from(s.matchAll(re))` (no `Array.from` form), a spread into a rest parameter. The iterator type is refused
(`TSL-E102`, its `[Symbol.iterator]` member), or its relation to a parameter (`TSL-E305`, `TSL-E214`).

`s.replace(re, fn)` and `s.replaceAll(re, fn)` with a function replacement (§22.2.6.11 step 14.k) are
`String.replace:regexp:fn` and `String.replaceAll:regexp:fn`, under the regular-expression rules of the string
replacements (`replaceAll` a literal with `g` at the call; both `LASTINDEX_FREE_FORMS`). JavaScript finds every match
first, then calls `fn` once per match, in order, with the match, each capture (`undefined` when it did not
participate), the position and the string; the Lean functions do the same, so an engine model failure comes before
any call, and a replacer that throws makes the call throw its error. The model passes one value,
`TsLean.JsString.ReplacerCall` (the match array, the position, the string), and the translator adapts the program's
replacer to it: each declared parameter `i`, a prefix of the arguments, is read at its own kind (`replacerParamKind` of
`@ts-lean/tsir/builtins`, the decision the form and the `FACADE` row share): a `string` parameter reads the match, a
capture that participated or the string, and fails the model on an undefined capture, the position or a missing
argument; a `string | undefined` parameter reads a capture (`undefined` when it did not participate) or `undefined` for
a missing argument, and fails on the position; a `number` parameter reads the position and fails on anything else. A
replacer of no parameter is applied to `()`. Any other parameter type (`boolean`, a rest parameter, the untyped `any`
of an unannotated parameter), and a result that is not carried as a string, is no form's call: the call stays the
opaque external with its write (`TSL-E313` on a fresh literal). Named groups (the `groups` argument) are refused at the
literal (`TSL-E247`).

Validation: `packages/translate/test/regex-match-all.test.ts` runs `matchAll` and the replacers in Node and as `#guard`s
in Lean on generated inputs (undefined captures, astral characters, lone surrogates, empty matches under `g` and `gu`, a
replacer that throws). `packages/translate/test/regex-match.test.ts` runs the match forms the same way (undefined captures shown
in the answer, astral characters, lone surrogates, empty matches under `g` and `gu`).
`packages/translate/test/regex-literal.test.ts` runs every row in Node and as a `#guard` in Lean on
generated inputs (astral characters, lone surrogates, line terminators, case variants) and the generality corpus's
patterns; `packages/tsir/test/regex.test.ts` compares every compiled pattern with Node's own matcher at every start.

## 7. `slice` and `substring`

| JavaScript form | Normative result |
| --- | --- |
| `s.slice(b, e)` | relative indices (ECMA-262 §22.1.3.30): a negative index counts from the end, everything clamps to `[0, len]`, an absent or `+∞` `e` means `len`, an absent or `NaN` `b` means `+0`, and an empty range yields `""` |
| `s.substring(b, e)` | absolute clamp without the relative interpretation (ECMA-262 §22.1.3.28): `NaN` and negatives fold to `0`, values clamp to `[0, len]`, and the bounds swap when `b > e` (`"abc".substring(2, 1)` is `"b"`); an absent `e` means `len` |

Both fail `nonIntegral` on a `frac` argument. Both take absent arguments as
`Option.none`; `undefined` at the JavaScript level maps to `none`.

## 8. Search

`indexOf`/`lastIndexOf` return the position as `JsNum.int`, or `-1` when
absent. `includes` returns a `Bool`. `startsWith`/`endsWith` return a `Bool`
over the prefix/suffix at a clamped position.

| Operation | Normative position rule (ECMA-262 §22.1.3) |
| --- | --- |
| `s.indexOf(t, from)` | `from` absent or `NaN` means `+0`; the search starts at `min(max(from, 0), len)`; **an empty `t` matches at `min(max(from, 0), len)`** — `"abc".indexOf("", -5)` is `0` and `"abc".indexOf("", 100)` is `3` (§22.1.3.8) |
| `s.lastIndexOf(t, from)` | `from` absent or `NaN` means the whole string; negative values search from position `0`; the scan starts at `min(max(from, 0), len − t.len)` (§22.1.3.9) |
| `s.includes(t, from)` | as `indexOf` (§22.1.3.12) |
| `s.startsWith(t, pos)` | `pos` absent or `NaN` means `+0`, clamped to `[0, len]` (§22.1.3.20) |
| `s.endsWith(t, e)` | `e` absent means `len`, clamped to `[0, len]`; it names the cut position, not a start index — `"abc".endsWith("bc", 2)` is `false` (§22.1.3.21) |

A `frac` position fails `nonIntegral` in every row of this section.

## 9. `trim`

`trim` / `trimStart` / `trimEnd` (ECMA-262 §22.1.3.32, §22.1.3.34, §22.1.3.33) strip
exactly the WhiteSpace ∪ LineTerminator set of TrimString (§22.1.3.32.1; the sets are
§12.2 and §12.3): `0x09 0x0A 0x0B 0x0C 0x0D 0x20 0xA0 0x1680
0x2000–0x200A 0x2028 0x2029 0x202F 0x205F 0x3000 0xFEFF`. Notably `0x200B` is
**not** whitespace, while `0xFEFF` and `0xA0` are. The grids pin both sides of
this boundary.

## 10. `repeat` and the engine-length boundary

`s.repeat(n)` (ECMA-262 §22.1.3.15):

- `n` integral and `≥ 0`: `n` copies of `s`.
- `n` negative or `+Infinity`/`−Infinity`: `throwJs` `RangeError` — a real
  JavaScript exception on the `thrown` channel, catchable by translated
  `try`/`catch`. The thrown value is a parameter of `repeatStr` because the
  built-in error model is owned by the front-end's throw lowering.
- `n` = `NaN`: `+0` copies, i.e. `""`.
- `n` = `frac`: fails `nonIntegral` (JS truncates an erased value).

A result longer than `2^29 − 24` units (V8's maximum string length,
`MAX_STRING_LENGTH`) fails `unsupported` instead of succeeding. This is a
documented **engine-dependent** boundary, distinct from the portable
`RangeError` row above: ECMA-262 leaves the maximum implementation-defined,
so proofs may not assume the exact limit, and DRT may not generate rows beyond
it and expect success.

## 11. Padding

`s.padStart(n, fill)` / `s.padEnd(n, fill)` (ECMA-262 §22.1.3.18 /
§22.1.3.17): `n` goes through `ToIntegerOrInfinity`; a target `≤ len` returns
`s`; `fill` defaults to `" "` and is repeated then truncated to exactly the
missing units at the **unit level** (a `"😀x"` fill truncates to `"😀"`). A
target of `+Infinity` or any result beyond `MAX_STRING_LENGTH` fails
`unsupported` (Node throws `RangeError` there; §10's engine boundary). A
`frac` target fails `nonIntegral`.

## 12. Replacement with string patterns

`s.replace(pattern, replacement)` (ECMA-262 §22.1.3.17) and
`s.replaceAll(pattern, replacement)` (§22.1.3.19) with string patterns model
[GetSubstitution](https://tc39.es/ecma262/#sec-getsubstitution) (§22.1.3.17.1):

- `$&` expands to the matched text, `` $` `` to the text before the match,
  `$'` to the text after it (all in original-string coordinates), `$$` to a
  literal `$`; any other `$` — including a trailing one — stays a literal `$`
  (`"abc".replace("b", "$&$&")` is `"abbc"`).
- `replace` replaces the first occurrence; with no match it returns `s`.
- `replaceAll` replaces every non-overlapping occurrence, scanning left to
  right and resuming **after the matched text**, so replacements containing the
  pattern are never rescanned (`"aaa".replaceAll("aa", "b")` is `"ba"`).
- An empty pattern inserts the substitution at every unit boundary, each
  insertion seeing its own position: `"abc".replaceAll("", "-")` is
  `"-a-b-c-"`, and ``"abc".replaceAll("", "$`")`` inserts each position's
  prefix.

Replacement is total (no failure rows); regex patterns are refused by the
front-end and have no row here.

## 13. Case conversion — v0 ASCII-only

`toUpperCase` / `toLowerCase` map `a–z` ↔ `A–Z` and leave every other unit
unchanged. Any unit `≥ 0x80` fails `unsupported`: full Unicode case mapping
needs locale- and context-dependent tables and can change string length
(`"ß".toUpperCase()` is `"SS"`, `"İ".toLowerCase()` produces two units), which
v0 deliberately does not approximate. Regex- and `Intl`-based case operations
are refused entirely (§14).

## 14. Refused operations

The following are outside v0 and MUST be rejected by the front-end, not
silently approximated:

- regex-method forms beyond §6.1 (a `matchAll` iterator used as a value, a replacer parameter of another kind); a
  regular expression outside §6.1's subset (`TSL-E247`);
- `localeCompare`, `normalize`, and every `Intl.*` string operation;
- non-ASCII case conversion beyond the §13 model (refused at the value level
  by `unsupported`, not silently narrowed);
- `String.fromCharCode`/`fromCodePoint` constructors beyond the literal
  lowering of §1 (v0 lowers literals, not constructor calls);
- `String.raw`, template tags, `valueOf`, and `locale`-sensitive methods;
- string indexing with a non-number key (the front-end refuses the construct;
  `get` itself only admits `JsNum` indices).

## 15. Justification and validation obligations

The representation is forced by EV-11 and ADR-EL-009: length, indexing,
slicing, and ordering differ between UTF-16 code units and Lean's scalar-value
`String` on astral input. Implementations and reviews MUST include the grid
values of `scripts/grids/string.mjs` — the empty string, ASCII, an astral
character, lone high and low surrogates, mixed text with `U+FF01`, out-of-range
and negative indices, `NaN`/`Infinity`/fractional indices, the empty
separator, the empty pattern, and both sides of the `trim` whitespace
boundary — and keep the EV-11 ordering rows green. Where JavaScript truncates
fractional indices, the model's `nonIntegral` failure is a deliberate boundary
in the sense of EL-COMP-006 §8: Node wins for observable results inside the
admitted domain, and the failure boundary is governed by this document and
ADR-EL-009.
