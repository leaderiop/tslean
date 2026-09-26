# JsString, Array, Map/Set semantics (draft for `spec/components/012-jsstring-builtins.md`)

> **Status:** planning reference, made normative by T-P1-06/07/08. It implements ADR-EL-009 and ADR-EL-012 (identity only on primitives). Every row gets a Node-derived grid test.

## JsString

```lean
structure JsString where
  units : Array UInt16      -- UTF-16 code units; lone surrogates are representable (Lean `String` can't hold them)
deriving DecidableEq, Hashable, Repr
```

| JS | Model | Notes |
|---|---|---|
| literal `"…"` | `JsString.ofString "…"` when the literal has no lone surrogates, else `⟨#[…units…]⟩` | the translator chooses |
| `s.length` | `units.size` as `JsNum.int` | `"😀".length = 2` |
| `s === t`, `!==` | `units == units` | |
| `s < t` etc. | lexicographic on **code units**; a proper prefix is smaller | **Fixes EV-11** (Lean `String <` compares code points) |
| `s + t`, template literal | `units ++ units` | numbers are converted via the JsNum `String()` row |
| `s[i]` | `some ⟨#[units[i]]⟩` when 0 ≤ i < length, else `none` (undefined) | non-int or negative i → `none` |
| `s.charAt(i)` | the one-unit string, or `""` when out of range | |
| `s.charCodeAt(i)` | `int unit`, or `nan` when out of range | |
| `s.codePointAt(i)` | decodes a surrogate pair starting at i; a lone surrogate returns itself; out of range → `none` | |
| `s.at(i)` | negative i counts from the end | |
| `s.slice(b, e)` | ECMA §22.1.3.25: relative indices, clamp to [0, len], `e` defaults to len, empty if e ≤ b | |
| `s.substring(b, e)` | NaN → 0, clamp, swap if b > e | |
| `s.indexOf(t, from)` / `lastIndexOf` / `includes` / `startsWith` / `endsWith` | unit-wise search per ECMA; `indexOf("", from)` returns `min(max(from, 0), len)` (`"abc".indexOf("", -5) === 0`) | |
| `s.split(sep)` | string separators only; `""` splits into **code units** (JS does too); limit arg supported | regex separators refused |
| `arr.join(sep)` | default `","`; `undefined`/`null` elements become `""` | |
| `s.trim()` / `trimStart` / `trimEnd` | WhiteSpace ∪ LineTerminator: 0x09 0x0A 0x0B 0x0C 0x0D 0x20 0xA0 0x1680 0x2000–0x200A 0x2028 0x2029 0x202F 0x205F 0x3000 0xFEFF | |
| `s.repeat(n)` | n int ≥ 0; negative or ∞ → `throw RangeError` (a real JS throw); a result longer than the engine limit (V8: 2^29 − 24 units; `"a".repeat(2**29)` throws) → `fail unsupported` (engine-dependent) | |
| `s.padStart/padEnd(n, fill)` | per ECMA; the fill is truncated to fit | |
| `toUpperCase` / `toLowerCase` | **v0: ASCII-only model.** Any unit ≥ 0x80 → `fail unsupported` | full Unicode case mapping later |
| `localeCompare`, `normalize`, `Intl.*`, regex methods (`match`, `replace` with regex, `test`) | **refused** (`TSL-E2xx`) | `replace` / `replaceAll` with string patterns are allowed, but the replacement string's `$&`, `` $` ``, `$'`, `$$` are **expanded** (`"abc".replace("b","$&$&") === "abbc"`): model GetSubstitution or refuse `$` in replacements |

## Array (Tier 1, value semantics; mutation only on owned arrays, P3)

Model: `List α` (proof-friendly). Indexes are `JsNum`. A non-int or negative index → `none`.

| JS | Model / rule |
|---|---|
| `a.length` | `int (List.length)` |
| `a[i]` | `a[i]?` → `Option` (undefined), matching `noUncheckedIndexedAccess` |
| `a.at(i)` | negative from the end |
| `map/filter/find/findIndex/findLast/findLastIndex/some/every/flatMap` | callbacks lowered as `α → JsResult ε β`; pure callbacks use the pure variants. **Monotone lemmas** (`@[partial_fixpoint_monotone]`) are provided for every monadic variant used inside `partial_fixpoint` definitions |
| `reduce(f, init)` | `foldlM`; **without `init` on an empty array → `throw TypeError`** (a real JS throw) |
| `includes(x)` | primitive `x` only; **SameValueZero** (`NaN` is found) |
| `indexOf(x)` / `lastIndexOf` | primitive `x` only; **strict equality** (`NaN` never found). *Differs from `includes`* |
| `slice(b, e)`, `concat`, `flat()` (depth 1), `join`, `toReversed`, `toSorted(cmp)`, `with(i, v)` | non-mutating; ECMA index rules |
| `sort(cmp)` | mutating → owned arrays only (P3). **Stable merge sort** (ES2019 requires stability). A comparator result `nan` or `0` means equal, negative less, positive greater; a **`frac`** result has no sign in the model → `fail nonIntegral`; an inconsistent comparator → `fail unsupported` |
| `sort()` with **no comparator** | **ToString each element, then compare UTF-16**: `[10, 9, 1].sort()` → `[1, 10, 9]`. Elements must be string/number-typed; `undefined` goes last |
| `push/pop/shift/unshift/splice/reverse/fill` | mutating → owned arrays only (P3); `pop`/`shift` on empty → `undefined` |
| `Array.isArray(x)` | type-directed (static) |
| `for…of a` | iterates a **snapshot** in the model. JS iteration is **live**, so the front-end refuses loops whose body mutates the iterated array (ADR-EL-010) |

## Map / Set (primitive keys only, ADR-EL-012)

- Model: an insertion-ordered association list (`List (K × V)` / `List K` without duplicates).
- Key equality is **SameValueZero** on the JsNum/JsString/Bool model (NaN equals NaN; ±0 are equal, which is consistent with −0 folding).
- `new Map(entries)`: a later duplicate key **overwrites the value but keeps the first position**. `set` on an existing key keeps its position.
- `delete` then `set` moves the key to the end.
- Iteration (`keys`, `values`, `entries`, `for…of`) follows insertion order.
- `map.size` is `int`.
- Object keys, `WeakMap`, `WeakSet` and `forEach` on Map/Set are refused in Tier 1.
