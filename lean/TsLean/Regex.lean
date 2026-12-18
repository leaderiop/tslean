import TsLean.Num
import TsLean.Result
import TsLean.String
/-!
The model of ECMAScript regular expressions (ECMA-262 §22.2; T-P6-07,
EL-COMP-012 §6.1, ADR-EL-009).

A regular expression literal is compiled by the translator into a
`Regex.Node` (`@ts-lean/tsir/builtins` parses the pattern; the front end refuses
what the model does not carry, `TSL-E247`): a backtracking matcher written in
the continuation style of ECMA-262 §22.2.2 (`step` is the spec's *Matcher*,
its `k` argument the *MatcherContinuation*). Inputs are UTF-16 code units
(ADR-EL-009); under the `u` flag a surrogate pair is read as one code point
(`readChar`), exactly as the spec's `fullUnicode` reading.

What the compiler resolves before Lean sees the pattern: the `i` flag (each
character set is closed under the spec's *Canonicalize*, so the matcher
compares code units only; a back-reference under `i` is refused), the `s` flag
(`.` is the set it denotes), negated classes (complemented over the code units,
or the code points under `u`). What stays a runtime flag: `g` (the global
loops of `replace`), `m` (`^`/`$` at line terminators) and `u`.

The matcher is total: `step` recurses on a fuel bound computed from the input
and the pattern (`RegExp.fuel`). A run that exhausts it — never observed on the
DRT inputs — is the model failure `unsupported`, never a wrong answer.
-/
namespace TsLean

namespace Regex

/-- A compiled pattern (ECMA-262 §22.2.2). Character sets are lists of
inclusive ranges over code units, or code points under `u`. A capture group
`group i` writes capture `i` (1-based); `rep` clears captures
`capFrom … capTo - 1` at each iteration (RepeatMatcher step 4). -/
inductive Node where
  | empty
  | set (ranges : List (Nat × Nat))
  | seq (first rest : Node)
  | alt (left right : Node)
  | group (index : Nat) (body : Node)
  | rep (min : Nat) (max : Option Nat) (greedy : Bool) (capFrom capTo : Nat) (body : Node)
  | lineStart
  | lineEnd
  | wordBoundary (negated : Bool)
  | look (negated : Bool) (body : Node)
  | backref (index : Nat)
  deriving Repr, DecidableEq, Inhabited

/-- The captures of a match state: index `i` holds capture `i` as its start
and end positions, `none` while undefined (index 0 is unused). -/
abbrev Captures := Array (Option (Nat × Nat))

/-- A matcher outcome: `some` end position and captures, `none` no match;
`Except.error ()` when the fuel ran out. -/
abbrev Outcome := Except Unit (Option (Nat × Captures))

/-- The input of a match: the code units and the two flags the matcher reads. -/
structure Input where
  units : Array UInt16
  unicode : Bool
  multiline : Bool

/-- ECMA-262 §12.3 LineTerminator. -/
def isLineTerminator (u : UInt16) : Bool :=
  u == 0x0A || u == 0x0D || u == 0x2028 || u == 0x2029

/-- ECMA-262 §22.2.2.9.3 WordCharacters (without `u` and `i` together, which
the front end refuses): `[A-Za-z0-9_]`. -/
def isWordUnit (u : UInt16) : Bool :=
  (0x61 ≤ u && u ≤ 0x7A) || (0x41 ≤ u && u ≤ 0x5A) || (0x30 ≤ u && u ≤ 0x39) || u == 0x5F

/-- Whether `c` lies in one of the inclusive ranges. -/
def inRanges (c : Nat) : List (Nat × Nat) → Bool
  | [] => false
  | (lo, hi) :: rest => (lo ≤ c && c ≤ hi) || inRanges c rest

/-- The character at `p` and the position after it: a code unit, or under `u`
the code point of a surrogate pair (a lone surrogate reads as itself). -/
def readChar (inp : Input) (p : Nat) : Option (Nat × Nat) :=
  match inp.units[p]? with
  | none => none
  | some unit =>
    let u := unit.toNat
    if inp.unicode && 0xD800 ≤ u && u ≤ 0xDBFF then
      match inp.units[p + 1]? with
      | some next =>
        let v := next.toNat
        if 0xDC00 ≤ v && v ≤ 0xDFFF then some ((u - 0xD800) * 0x400 + (v - 0xDC00) + 0x10000, p + 2)
        else some (u, p + 1)
      | none => some (u, p + 1)
    else some (u, p + 1)

/-- AdvanceStringIndex (ECMA-262 §22.2.7.3): one code unit, or one code point
under `u`. -/
def advance (inp : Input) (p : Nat) : Nat :=
  if inp.unicode then
    match readChar inp p with
    | some (_, next) => next
    | none => p + 1
  else p + 1

/-- Captures `lo … hi - 1` reset to undefined. -/
def clearCaptures (caps : Captures) (lo hi : Nat) : Captures :=
  (List.range (hi - lo)).foldl (fun acc i => acc.set! (lo + i) none) caps

/-- Whether the units `s … e - 1` occur again at `p` (BackreferenceMatcher). -/
def sameUnits (units : Array UInt16) (s e p : Nat) : Bool :=
  p + (e - s) ≤ units.size && (List.range (e - s)).all (fun i => units[s + i]! == units[p + i]!)

/-- Whether position `q` falls between the lead and the trail of a surrogate pair. -/
def splitsPair (units : Array UInt16) (q : Nat) : Bool :=
  match units[q - 1]?, units[q]? with
  | some lead, some trail => q > 0 && 0xD800 ≤ lead && lead ≤ 0xDBFF && 0xDC00 ≤ trail && trail ≤ 0xDFFF
  | _, _ => false

/-- The Matcher of `node` (ECMA-262 §22.2.2), in continuation-passing style:
match `node` at `p` with captures `caps`, then run `k`. The first argument is
the fuel. -/
def step (inp : Input) : Nat → Node → Nat → Captures → (Nat → Captures → Outcome) → Outcome
  | 0, _, _, _, _ => .error ()
  | fuel + 1, node, p, caps, k =>
    match node with
    | .empty => k p caps
    | .set ranges =>
      match readChar inp p with
      | some (c, next) => if inRanges c ranges then k next caps else .ok none
      | none => .ok none
    | .seq first rest => step inp fuel first p caps (fun q caps' => step inp fuel rest q caps' k)
    | .alt left right =>
      match step inp fuel left p caps k with
      | .ok none => step inp fuel right p caps k
      | other => other
    | .group i body => step inp fuel body p caps (fun q caps' => k q (caps'.set! i (some (p, q))))
    | .rep min max greedy lo hi body =>
      if max == some 0 then k p caps
      else
        -- RepeatMatcher (§22.2.2.3.1): an iteration that matched the empty string after the minimum fails.
        let again : Nat → Captures → Outcome := fun q caps' =>
          if min == 0 && q == p then .ok none
          else step inp fuel (.rep (min - 1) (max.map (· - 1)) greedy lo hi body) q caps' k
        let cleared := clearCaptures caps lo hi
        if min != 0 then step inp fuel body p cleared again
        else if greedy then
          match step inp fuel body p cleared again with
          | .ok none => k p caps
          | other => other
        else
          match k p caps with
          | .ok none => step inp fuel body p cleared again
          | other => other
    | .lineStart =>
      if p == 0 || (inp.multiline && isLineTerminator (inp.units[p - 1]?.getD 0)) then k p caps else .ok none
    | .lineEnd =>
      if p == inp.units.size || (inp.multiline && isLineTerminator (inp.units[p]?.getD 0)) then k p caps else .ok none
    | .wordBoundary negated =>
      let before := p > 0 && isWordUnit (inp.units[p - 1]?.getD 0x20)
      let after := isWordUnit (inp.units[p]?.getD 0x20)
      if (before != after) != negated then k p caps else .ok none
    | .look negated body =>
      -- A lookahead is matched once, never backtracked into (§22.2.2.4 steps for `(?=` and `(?!`).
      match step inp fuel body p caps (fun q caps' => .ok (some (q, caps'))) with
      | .error e => .error e
      | .ok (some (_, caps')) => if negated then .ok none else k p caps'
      | .ok none => if negated then k p caps else .ok none
    | .backref i =>
      match caps[i]? with
      | some (some (s, e)) =>
        -- Under `u` the spec compares characters (§22.2.2.7.4 over the code-point list): the captured units must not
        -- end on the lead half of a pair of the input (a captured lone lead surrogate is not the pair's code point).
        let q := p + (e - s)
        if sameUnits inp.units s e p && !(inp.unicode && splitsPair inp.units q) then k q caps else .ok none
      | _ => k p caps

/-- A pattern's weight: its size, a repetition counted once per mandatory
iteration plus one. Only the fuel bound reads it. -/
def Node.weight : Node → Nat
  | .seq a b => a.weight + b.weight + 1
  | .alt a b => a.weight + b.weight + 1
  | .group _ b => b.weight + 1
  | .rep min _ _ _ _ b => (min + 1) * (b.weight + 1) + 1
  | .look _ b => b.weight + 1
  | _ => 1

/-- Match `node` exactly at `p` (the sticky reading). -/
def matchAt (node : Node) (groups : Nat) (inp : Input) (fuel p : Nat) : Except Unit (Option (Nat × Captures)) :=
  step inp fuel node p (Array.replicate (groups + 1) none) (fun e caps => .ok (some (e, caps)))

/-- The first match at a position `≥ p` (RegExpBuiltinExec's loop, §22.2.7.2):
its start, its end and its captures. `count` bounds the positions tried. -/
def search (node : Node) (groups : Nat) (inp : Input) (fuel : Nat) : Nat → Nat → Except Unit (Option (Nat × Nat × Captures))
  | 0, _ => .ok none
  | count + 1, p =>
    if p > inp.units.size then .ok none
    else
      match matchAt node groups inp fuel p with
      | .error e => .error e
      | .ok (some (e, caps)) => .ok (some (p, e, caps))
      | .ok none => search node groups inp fuel count (advance inp p)

end Regex

/-- A regular expression value (ECMA-262 §22.2.3): its `source` and `flags`
as written, the compiled pattern, the number of capture groups, and the flags
the operations read at run time. A literal is its only producer. -/
structure RegExp where
  source : JsString
  flags : JsString
  pattern : Regex.Node
  groups : Nat
  global : Bool
  multiline : Bool
  unicode : Bool
  deriving Repr

instance : Inhabited RegExp := ⟨⟨⟨#[]⟩, ⟨#[]⟩, .empty, 0, false, false, false⟩⟩

namespace RegExp

/-- The matcher input for `s`. -/
def input (re : RegExp) (s : JsString) : Regex.Input := ⟨s.units, re.unicode, re.multiline⟩

/-- The fuel bound of a run over `s`. -/
def fuel (re : RegExp) (s : JsString) : Nat := 2 * (s.units.size + 2) * (re.pattern.weight + 2) + 64

/-- The first match at a position `≥ start`, or a model failure when the fuel ran out. -/
def execFrom (re : RegExp) (s : JsString) (start : Nat) : JsResult ε (Option (Nat × Nat × Regex.Captures)) :=
  match Regex.search re.pattern re.groups (re.input s) (re.fuel s) (s.units.size + 1 - start) start with
  | .error _ => failModel .unsupported
  | .ok found => pure found

/-- A match exactly at `p`, or a model failure when the fuel ran out. -/
def matchAt (re : RegExp) (s : JsString) (p : Nat) : JsResult ε (Option (Nat × Regex.Captures)) :=
  match Regex.matchAt re.pattern re.groups (re.input s) (re.fuel s) p with
  | .error _ => failModel .unsupported
  | .ok found => pure found

/-- `re.test(s)` (ECMA-262 §22.2.6.16): a match at some position from 0. The
front end admits it only on a fresh literal or a regular expression without
`g` (and `y` is refused at the literal), where `lastIndex` is neither read nor
observably written. -/
def test (re : RegExp) (s : JsString) : JsResult ε Bool := do
  return (← re.execFrom s 0).isSome

/-- Every match of a global replace (RegExp.prototype[@@replace] steps 11–12,
§22.2.6.11): from `lastIndex = 0`, an empty match advancing one character. -/
def allMatches (re : RegExp) (s : JsString) : Nat → Nat → JsResult ε (List (Nat × Nat × Regex.Captures))
  | 0, _ => pure []
  | count + 1, lastIndex => do
    match ← re.execFrom s lastIndex with
    | none => pure []
    | some (pos, e, caps) =>
      let next := if e == pos then Regex.advance (re.input s) e else e
      return (pos, e, caps) :: (← re.allMatches s count next)

end RegExp

namespace JsString

private def isDigitUnit (u : UInt16) : Bool := 0x30 ≤ u && u ≤ 0x39

private def slice' (units : Array UInt16) (a b : Nat) : List UInt16 := (units.toList.drop a).take (b - a)

/-- The text of capture `i`, the empty string when it is undefined. -/
private def captureText (units : Array UInt16) (caps : Regex.Captures) (i : Nat) : List UInt16 :=
  match caps[i]? with
  | some (some (s, e)) => slice' units s e
  | _ => []

/-- GetSubstitution (ECMA-262 §22.1.3.19.1) of a regular-expression match:
`$$`, `` $` ``, `$&`, `$'`, `$n`/`$nn` (a two-digit index that names no
capture falls back to one digit; an index naming no capture stays literal; an
undefined capture is the empty string); `$<` stays literal (no named groups). -/
private def substitute (units : Array UInt16) (pos e groups : Nat) (caps : Regex.Captures) : List UInt16 → List UInt16
  | [] => []
  | u :: rest =>
    if u != 0x24 then u :: substitute units pos e groups caps rest
    else
      match _h1 : rest with
      | [] => [u]
      | v :: rest2 =>
        if v == 0x24 then 0x24 :: substitute units pos e groups caps rest2
        else if v == 0x26 then slice' units pos e ++ substitute units pos e groups caps rest2
        else if v == 0x60 then slice' units 0 pos ++ substitute units pos e groups caps rest2
        else if v == 0x27 then units.toList.drop e ++ substitute units pos e groups caps rest2
        else if isDigitUnit v then
          let one := (v - 0x30).toNat
          match _h2 : rest2 with
          | w :: rest3 =>
            if isDigitUnit w && one * 10 + (w - 0x30).toNat ≤ groups then
              let two := one * 10 + (w - 0x30).toNat
              -- `$00`: index 0 is not above the capture count, so no one-digit fallback; it stays literal.
              if two == 0 then u :: v :: w :: substitute units pos e groups caps rest3
              else captureText units caps two ++ substitute units pos e groups caps rest3
            else if 1 ≤ one && one ≤ groups then captureText units caps one ++ substitute units pos e groups caps rest2
            else u :: v :: substitute units pos e groups caps rest2
          | [] =>
            if 1 ≤ one && one ≤ groups then captureText units caps one
            else [u, v]
        else u :: substitute units pos e groups caps rest
termination_by template => template.length
decreasing_by all_goals (subst_vars; simp; try omega)

/-- `s.replace(re, replacement)` with a regular expression and a string
replacement (ECMA-262 §22.1.3.19, RegExp.prototype[@@replace] §22.2.6.11):
the first match, or every match under `g`, replaced by its GetSubstitution. -/
def replaceRegExp (s : JsString) (re : RegExp) (replacement : JsString) : JsResult ε JsString := do
  let units := s.units
  let template := replacement.units.toList
  let found ←
    if re.global then re.allMatches s (units.size + 2) 0
    else do
      match ← re.execFrom s 0 with
      | none => pure []
      | some hit => pure [hit]
  let (acc, next) := found.foldl
    (fun (acc, next) (pos, e, caps) =>
      (acc ++ slice' units next pos ++ substitute units pos e re.groups caps template, e))
    (([] : List UInt16), 0)
  return ⟨(acc ++ units.toList.drop next).toArray⟩

/-- The match array of a match (RegExpBuiltinExec, ECMA-262 §22.2.7.2 steps 22–33): the matched substring, then each
capture in order, `none` for a capture that did not participate (JavaScript `undefined`). T-P6-44. -/
private def matchArray (units : Array UInt16) (pos e groups : Nat) (caps : Regex.Captures) : List (Option JsString) :=
  some ⟨(slice' units pos e).toArray⟩ ::
    (List.range groups).map (fun i =>
      match caps[i + 1]? with
      | some (some (a, b)) => some ⟨(slice' units a b).toArray⟩
      | _ => none)

/-- `s.match(re)` with a regular expression (ECMA-262 §22.1.3.13, RegExp.prototype[@@match] §22.2.6.8; T-P6-44):
without `g` the match array of the first match (`RegExp.exec`'s), with `g` the list of every matched substring (from
`lastIndex = 0`, an empty match advancing one character), `none` (JavaScript `null`) when nothing matches. -/
def matchRegExp (s : JsString) (re : RegExp) : JsResult ε (Option (List (Option JsString))) := do
  if re.global then
    let found ← re.allMatches s (s.units.size + 2) 0
    if found.isEmpty then return none
    return some (found.map (fun (pos, e, _) => some ⟨(slice' s.units pos e).toArray⟩))
  else
    match ← re.execFrom s 0 with
    | none => return none
    | some (pos, e, caps) => return some (matchArray s.units pos e re.groups caps)

/-- `s.search(re)` (ECMA-262 §22.1.3.21, RegExp.prototype[@@search] §22.2.6.12; T-P6-44): the position of the first
match from 0, or -1. `lastIndex` is saved and restored by the call, so `g` changes nothing. -/
def searchRegExp (s : JsString) (re : RegExp) : JsResult ε JsNum := do
  match ← re.execFrom s 0 with
  | none => return .int (-1)
  | some (pos, _, _) => return .int pos

/-- `s.replaceAll(re, replacement)` with a regular expression and a string replacement (ECMA-262 §22.1.3.20; T-P6-44):
`replace` under `g`. Without `g` the call throws a `TypeError` (step 2.b), which the model does not throw: the front
end selects the form only for a literal with `g`, and any other value fails the model `unsupported`. -/
def replaceAllRegExp (s : JsString) (re : RegExp) (replacement : JsString) : JsResult ε JsString :=
  if re.global then s.replaceRegExp re replacement else failModel .unsupported

/-- `s.matchAll(re)` (ECMA-262 §22.1.3.14, RegExp.prototype[@@matchAll] §22.2.6.9, %RegExpStringIteratorPrototype%.next
§22.2.9.2.1; T-P6-73): the match array of every match, in order, from `lastIndex = 0`, an empty match advancing one
character; the list the iterator yields. Without `g` the call throws a `TypeError` (§22.1.3.14 step 2.b.iii), which the
model does not throw: the front end selects the form only for a literal with `g`, and any other value fails the model
`unsupported`. -/
def matchAllRegExp (s : JsString) (re : RegExp) : JsResult ε (List (List (Option JsString))) := do
  if re.global then
    let found ← re.allMatches s (s.units.size + 2) 0
    return found.map (fun (pos, e, caps) => matchArray s.units pos e re.groups caps)
  else failModel .unsupported

/-- The arguments RegExp.prototype[@@replace] calls a replacer function with (ECMA-262 §22.2.6.11 step 14.k; T-P6-73):
the match array (the matched substring, then each capture, `none` for one that did not participate), the position of
the match and the string searched. Argument `i` is the match for `0`, a capture for `1 … n`, the position for `n + 1`,
the string for `n + 2`, and JavaScript `undefined` beyond (a missing argument). -/
structure ReplacerCall where
  matched : List (Option JsString)
  position : Nat
  input : JsString

namespace ReplacerCall

/-- Argument `i` read at a `string` parameter: the match, a capture that participated or the string. An undefined
capture, the position (a number) or a missing argument is no string: the model fails `unsupported`. -/
def str (c : ReplacerCall) (i : Nat) : JsResult ε JsString :=
  match c.matched[i]? with
  | some (some v) => pure v
  | some none => failModel .unsupported
  | none => if i == c.matched.length + 1 then pure c.input else failModel .unsupported

/-- Argument `i` read at a `string | undefined` parameter: a capture (`none` when it did not participate), the match,
the string, or `none` for a missing argument. The position (a number) fails the model `unsupported`. -/
def opt (c : ReplacerCall) (i : Nat) : JsResult ε (Option JsString) :=
  match c.matched[i]? with
  | some v => pure v
  | none =>
    if i == c.matched.length then failModel .unsupported
    else if i == c.matched.length + 1 then pure (some c.input)
    else pure none

/-- Argument `i` read at a `number` parameter: the position. Any other argument fails the model `unsupported`. -/
def num (c : ReplacerCall) (i : Nat) : JsResult ε JsNum :=
  if i == c.matched.length then pure (.int c.position) else failModel .unsupported

end ReplacerCall

/-- `s.replace(re, fn)` with a regular expression and a function replacement (ECMA-262 §22.1.3.19, RegExp.prototype[@@replace]
§22.2.6.11; T-P6-73): every match is found first (the first one, or all of them under `g`), then `f` is called once per
match, in order, and its result replaces the match. A model failure of the engine therefore comes before any call. -/
def replaceRegExpFn (s : JsString) (re : RegExp) (f : ReplacerCall → JsResult ε JsString) : JsResult ε JsString := do
  let units := s.units
  let found ←
    if re.global then re.allMatches s (units.size + 2) 0
    else do
      match ← re.execFrom s 0 with
      | none => pure []
      | some hit => pure [hit]
  let mut acc : List UInt16 := []
  let mut next := 0
  for (pos, e, caps) in found do
    let replacement ← f ⟨matchArray units pos e re.groups caps, pos, s⟩
    acc := acc ++ slice' units next pos ++ replacement.units.toList
    next := e
  return ⟨(acc ++ units.toList.drop next).toArray⟩

/-- `s.replaceAll(re, fn)` with a regular expression and a function replacement (ECMA-262 §22.1.3.20; T-P6-73):
`replaceRegExpFn` under `g`; without `g` the call throws a `TypeError`, which the model does not throw (the front end
selects the form only for a literal with `g`): the model fails `unsupported`. -/
def replaceAllRegExpFn (s : JsString) (re : RegExp) (f : ReplacerCall → JsResult ε JsString) : JsResult ε JsString :=
  if re.global then s.replaceRegExpFn re f else failModel .unsupported

/-- The captures of a split match, in order; `none` when one is undefined
(a JavaScript `undefined` element, which a `string[]` result cannot hold). -/
private def splitCaptures (units : Array UInt16) (caps : Regex.Captures) (groups : Nat) : Option (List JsString) :=
  (List.range groups).foldr
    (fun i acc => match caps[i + 1]?, acc with
      | some (some (s, e)), some rest => some (⟨(slice' units s e).toArray⟩ :: rest)
      | _, _ => none)
    (some [])

/-- RegExp.prototype[@@split]'s loop (§22.2.6.14 steps 19–22): `p` the end of
the last piece, `q` the position tried; a sticky match at `q`. The fuel bounds
the positions tried; running out of it is the model failure `unsupported`,
never a partial answer. -/
private def splitGo (re : RegExp) (s : JsString) (lim : Nat) : Nat → Nat → Nat → List JsString → JsResult ε (List JsString)
  | 0, _, _, _ => failModel .unsupported
  | fuel + 1, p, q, acc => do
    let size := s.units.size
    if q < size then
      match ← re.matchAt s q with
      | none => splitGo re s lim fuel p (Regex.advance (re.input s) q) acc
      | some (e, caps) =>
        let e := min e size
        if e == p then splitGo re s lim fuel p (Regex.advance (re.input s) q) acc
        else
          let acc := acc ++ [⟨(slice' s.units p q).toArray⟩]
          if acc.length == lim then return acc
          match splitCaptures s.units caps re.groups with
          | none => failModel .unsupported
          | some captured =>
            let acc := acc ++ captured
            if acc.length ≥ lim then return acc.take lim
            splitGo re s lim fuel e e acc
    else
      return acc ++ [⟨(s.units.toList.drop p).toArray⟩]

/-- `s.split(re, limit)` with a regular expression separator (ECMA-262
§22.1.3.23, RegExp.prototype[@@split] §22.2.6.14): pieces between sticky
matches, an empty match never splitting at the last piece's end, the captures
spliced in; the limit through ToUint32. A capture that is undefined is the
model failure `unsupported` (the `string[]` result has no `undefined`). -/
def splitRegExp (s : JsString) (re : RegExp) (limit : Option JsNum) : JsResult ε (List JsString) := do
  let lim ← match limit with
    | none => pure 4294967295
    | some v => JsNum.toUint32 v
  if lim == 0 then return []
  if s.units.size == 0 then
    match ← re.matchAt s 0 with
    | some _ => return []
    | none => return [s]
  splitGo re s lim (2 * s.units.size + 4) 0 0 []

end JsString

namespace RegExp

/-- `re.exec(s)` (ECMA-262 §22.2.6.2, RegExpBuiltinExec §22.2.7.2; T-P6-44): the match array of the first match at a
position from 0, `none` (JavaScript `null`) when there is none. The front end admits it only on a fresh literal or a
regular expression without `g` (the receiver rule of `test`): `lastIndex` is then 0 when read and its write
unobservable. -/
def exec (re : RegExp) (s : JsString) : JsResult ε (Option (List (Option JsString))) := do
  match ← re.execFrom s 0 with
  | none => return none
  | some (pos, e, caps) => return some (JsString.matchArray s.units pos e re.groups caps)

end RegExp

end TsLean
