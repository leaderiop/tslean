import TsLean

/-!
The regular-expression engine (`lean/TsLean/Regex.lean`, T-P6-07) on hand-compiled
patterns; each expected value is what Node answers for the same literal (the
generated DRT rows are `packages/translate/test/regex-literal.test.ts`).
-/

namespace TsLean.Tests.Regex

open TsLean TsLean.Regex

private def s (t : String) : JsString := JsString.ofString t
private def ch (c : Char) : Node := .set [(c.toNat, c.toNat)]
private def mk (node : Node) (groups : Nat := 0) (g m u : Bool := false) : RegExp :=
  ⟨s "", s "", node, groups, g, m, u⟩
private def ok? (r : JsResult Empty α) : Option α :=
  match r.run with
  | some (.ok v) => some v
  | _ => none

-- /a+b/
private def aPlusB : RegExp := mk (.seq (.rep 1 none true 1 1 (ch 'a')) (ch 'b'))
#guard ok? (aPlusB.test (s "xaab")) == some true
#guard ok? (aPlusB.test (s "xb")) == some false
#guard ok? (aPlusB.test (s "")) == some false

-- /^(a|ab)(c|bcd)(d*)$/ backtracks into the first alternative
private def alts : RegExp :=
  mk (.seq .lineStart (.seq (.group 1 (.alt (ch 'a') (.seq (ch 'a') (ch 'b'))))
    (.seq (.group 2 (.alt (ch 'c') (.seq (ch 'b') (.seq (ch 'c') (ch 'd')))))
      (.seq (.group 3 (.rep 0 none true 3 3 (ch 'd'))) .lineEnd)))) 3
#guard ok? (alts.test (s "abcd")) == some true
#guard ok? (alts.test (s "abcdd")) == some true
#guard ok? (alts.test (s "abce")) == some false

-- "aaa".replace(/a*?/g, "-") === "-a-a-a-"
private def lazyStar : RegExp := mk (.rep 0 none false 1 1 (ch 'a')) (g := true)
#guard ok? (JsString.replaceRegExp (s "aaa") lazyStar (s "-")) == some (s "-a-a-a-")
-- "baaac".replace(/a*/g, "X") === "XbXXcX"
private def greedyStar : RegExp := mk (.rep 0 none true 1 1 (ch 'a')) (g := true)
#guard ok? (JsString.replaceRegExp (s "baaac") greedyStar (s "X")) == some (s "XbXXcX")
-- "abc".replace(/(b)/, "[$1$&$`$'$$$2$0]") === "a[bbac$$2$0]c"
private def capB : RegExp := mk (.group 1 (ch 'b')) 1
#guard ok? (JsString.replaceRegExp (s "abc") capB (s "[$1$&$`$'$$$2$0]")) == some (s "a[bbac$$2$0]c")

-- "ab".replace(/(?:(a)|b)+/, "[$1]") === "[]": a quantified atom's captures are reset at each iteration
private def resetCaps : RegExp := mk (.rep 1 none true 1 2 (.alt (.group 1 (ch 'a')) (ch 'b'))) 1
#guard ok? (JsString.replaceRegExp (s "ab") resetCaps (s "[$1]")) == some (s "[]")
-- "ab".replace(/(?=(a))a/, "[$1]") === "[a]b": a lookahead keeps the captures it made
private def lookCap : RegExp := mk (.seq (.look false (.group 1 (ch 'a'))) (ch 'a')) 1
#guard ok? (JsString.replaceRegExp (s "ab") lookCap (s "[$1]")) == some (s "[a]b")
-- "b".replace(/(a)?\1b/, "X") === "X": a back-reference to an undefined capture matches the empty string
private def undefRef : RegExp := mk (.seq (.rep 0 (some 1) true 1 2 (.group 1 (ch 'a'))) (.seq (.backref 1) (ch 'b'))) 1
#guard ok? (JsString.replaceRegExp (s "b") undefRef (s "X")) == some (s "X")
-- "😀".replace(/(?:)/gu, ".") === ".😀.": under u an empty match advances by a code point
#guard ok? (JsString.replaceRegExp (s "😀") (mk .empty (g := true) (u := true)) (s ".")) == some (s ".😀.")
#guard ok? (JsString.replaceRegExp (s "😀") (mk .empty (g := true)) (s ".")) == some (JsString.ofUnits #[46, 0xD83D, 46, 0xDE00, 46])

-- "a1b22c".split(/\d+/) is ["a", "b", "c"]; "abc".split(/(?:)/) is ["a", "b", "c"]; "".split(/x/) is [""]
private def digits : RegExp := mk (.rep 1 none true 1 1 (.set [(48, 57)]))
#guard ok? (JsString.splitRegExp (s "a1b22c") digits none) == some [s "a", s "b", s "c"]
#guard ok? (JsString.splitRegExp (s "abc") (mk .empty) none) == some [s "a", s "b", s "c"]
#guard ok? (JsString.splitRegExp (s "") (mk (ch 'x')) none) == some [s ""]
#guard ok? (JsString.splitRegExp (s "") (mk .empty) none) == some []
#guard ok? (JsString.splitRegExp (s "a1b22c") digits (some (.int 2))) == some [s "a", s "b"]
-- "a1b".split(/(\d)/) is ["a", "1", "b"]
#guard ok? (JsString.splitRegExp (s "a1b") (mk (.group 1 (.set [(48, 57)])) 1) none) == some [s "a", s "1", s "b"]
-- "ab".split(/(x)?/) has an undefined capture: the model fails
#guard ok? (JsString.splitRegExp (s "ab") (mk (.rep 0 (some 1) true 1 2 (.group 1 (ch 'x'))) 1) none) == none

-- /(?=a)\w/ and /(?!a)\w/; /\bb/ and /\Bb/
private def word : Node := .set [(48, 57), (65, 90), (95, 95), (97, 122)]
#guard ok? ((mk (.seq (.look false (ch 'a')) word)).test (s "ba")) == some true
#guard ok? ((mk (.seq (.look true (ch 'a')) word)).test (s "aa")) == some false
#guard ok? ((mk (.seq (.wordBoundary false) (ch 'b'))).test (s "ab")) == some false
#guard ok? ((mk (.seq (.wordBoundary true) (ch 'b'))).test (s "ab")) == some true

private def anyCharEarly (max : Nat) : Node := .set [(0, 9), (11, 12), (14, 0x2027), (0x202A, max)]

-- /(a)\1/ back-reference
#guard ok? ((mk (.seq (.group 1 (ch 'a')) (.backref 1)) 1).test (s "xaa")) == some true
#guard ok? ((mk (.seq (.group 1 (ch 'a')) (.backref 1)) 1).test (s "xab")) == some false

-- /(.)\1/u compares characters: a captured lone lead surrogate does not match the lead half of a pair
-- (/(.)\1/u.test("\uD83D🐀") === false, /(.)\1/.test("\uD83D🐀") === true, /(.)\1/u.test("😀😀") === true)
private def dotRef (max : Nat) (u : Bool) : RegExp := mk (.seq (.group 1 (anyCharEarly max)) (.backref 1)) 1 (u := u)
#guard ok? ((dotRef 0x10FFFF true).test (JsString.ofUnits #[0xD83D, 0xD83D, 0xDC00])) == some false
#guard ok? ((dotRef 0xFFFF false).test (JsString.ofUnits #[0xD83D, 0xD83D, 0xDC00])) == some true
#guard ok? ((dotRef 0x10FFFF true).test (s "😀😀")) == some true
#guard ok? ((dotRef 0x10FFFF true).test (JsString.ofUnits #[0xD83D, 0xD83D])) == some true
-- a lone lead followed by a non-trail unit, or by another lead: the
-- back-reference ends between two characters, not inside a pair
#guard ok? ((dotRef 0x10FFFF true).test (JsString.ofUnits #[0x78, 0xD83D, 0xD83D, 0x78])) == some true
#guard ok? ((dotRef 0x10FFFF true).test (JsString.ofUnits #[0xD83D, 0xD83D, 0xD83D, 0xDE00])) == some true

-- /^b/m after a line terminator; /^b/ without m
#guard ok? ((mk (.seq .lineStart (ch 'b')) (m := true)).test (s "a\nb")) == some true
#guard ok? ((mk (.seq .lineStart (ch 'b'))).test (s "a\nb")) == some false

-- /^.$/u reads one code point of "😀"; without u it is two code units
private def anyChar (max : Nat) : Node := .set [(0, 9), (11, 12), (14, 0x2027), (0x202A, max)]
#guard ok? ((mk (.seq .lineStart (.seq (anyChar 0x10FFFF) .lineEnd)) (u := true)).test (s "😀")) == some true
#guard ok? ((mk (.seq .lineStart (.seq (anyChar 0xFFFF) .lineEnd))).test (s "😀")) == some false

-- (x*)*y on a run of x: the backtracking fails inside the fuel bound
#guard ok? ((mk (.seq (.rep 0 none true 1 2 (.group 1 (.rep 0 none true 1 1 (ch 'x')))) (ch 'y')) 1).test
  (JsString.ofString (String.ofList (List.replicate 10 'x')))) == some false

-- T-P6-44: the match array, search and replaceAll; each expected value is Node's.
private def opt (t : String) : Option JsString := some (s t)
-- /(a)|(b)/ exec on "b": the first capture did not participate (undefined)
private def aOrB : RegExp := mk (.alt (.group 1 (ch 'a')) (.group 2 (ch 'b'))) 2
#guard ok? (aOrB.exec (s "xb")) == some (some [opt "b", none, opt "b"])
#guard ok? (aOrB.exec (s "xy")) == some none
-- "xbab".match(/(a)|(b)/) is exec's array; with g every matched substring
#guard ok? ((s "xbab").matchRegExp aOrB) == some (some [opt "b", none, opt "b"])
#guard ok? ((s "xbab").matchRegExp { aOrB with global := true }) == some (some [opt "b", opt "a", opt "b"])
#guard ok? ((s "xy").matchRegExp { aOrB with global := true }) == some none
-- "ab".match(/x*/g) is ["", "", ""]: an empty match advances one character
#guard ok? ((s "ab").matchRegExp (mk (.rep 0 none true 1 1 (ch 'x')) (g := true))) == some (some [opt "", opt "", opt ""])
-- "xxab".search(/a/) is 2, "xx".search(/a/) is -1; g changes nothing
#guard ok? ((s "xxab").searchRegExp (mk (ch 'a'))) == some (.int 2)
#guard ok? ((s "xx").searchRegExp (mk (ch 'a') (g := true))) == some (.int (-1))
-- "aXa".replaceAll(/a/g, "b") is "bXb"; without g the model fails (JavaScript throws a TypeError)
#guard ok? ((s "aXa").replaceAllRegExp (mk (ch 'a') (g := true)) (s "b")) == some (s "bXb")
#guard (match ((s "aXa").replaceAllRegExp (ε := Empty) (mk (ch 'a')) (s "b")).run with | some (.error (.model .unsupported)) => true | _ => false)

-- T-P6-73: matchAll and a function replacement; each expected value is Node's.
-- [..."xbab".matchAll(/(a)|(b)/g)] is [["b", undefined, "b"], ["a", "a", undefined], ["b", undefined, "b"]]
#guard ok? ((s "xbab").matchAllRegExp { aOrB with global := true }) ==
  some [[opt "b", none, opt "b"], [opt "a", opt "a", none], [opt "b", none, opt "b"]]
#guard ok? ((s "xy").matchAllRegExp { aOrB with global := true }) == some []
-- [..."ab".matchAll(/x*/g)] is three empty matches; without g the model fails (JavaScript throws a TypeError)
#guard ok? ((s "ab").matchAllRegExp (mk (.rep 0 none true 1 1 (ch 'x')) (g := true))) == some [[opt ""], [opt ""], [opt ""]]
#guard (match ((s "ab").matchAllRegExp (ε := Empty) aOrB).run with | some (.error (.model .unsupported)) => true | _ => false)
-- "xbab".replace(/(a)|(b)/g, (m, p1, p2, off) => `[${p1 ?? "u"}${off}]`) is "x[u1][a2][u3]"
private def cat (a b : JsString) : JsString := ⟨a.units ++ b.units⟩
private def showCall (c : JsString.ReplacerCall) : JsResult Empty JsString := do
  let p1 ← c.opt 1
  let off ← c.num 3
  let whole ← c.str 4
  let offText := match off with | .int n => s (toString n) | _ => s "?"
  return cat (cat (cat (cat (s "[") (p1.getD (s "u"))) offText) (if whole == s "xbab" then s "" else s "!")) (s "]")
#guard ok? ((s "xbab").replaceRegExpFn { aOrB with global := true } showCall) == some (s "x[u1][a2][u3]")
-- without g only the first match: "xbab".replace(/(a)|(b)/, …) is "x[u1]ab"
#guard ok? ((s "xbab").replaceRegExpFn aOrB showCall) == some (s "x[u1]ab")
-- a string parameter given an undefined capture, a number parameter given a string: the model fails
#guard (match ((s "xb").replaceRegExpFn (ε := Empty) aOrB (fun c => c.str 1)).run with | some (.error (.model .unsupported)) => true | _ => false)
#guard (match ((s "xb").replaceRegExpFn (ε := Empty) aOrB (fun c => do let _ ← c.num 1; return s "")).run with | some (.error (.model .unsupported)) => true | _ => false)
-- a missing argument (beyond the string) is undefined at a `string | undefined` parameter
#guard ok? ((s "xb").replaceRegExpFn aOrB (fun c => do return (if (← c.opt 5).isNone then s "N" else s "S"))) == some (s "xN")
-- at a `string | undefined` parameter the position (a number) fails the model; the string is read as itself
#guard (match ((s "xb").replaceRegExpFn (ε := Empty) aOrB (fun c => do let _ ← c.opt 3; return s "")).run with | some (.error (.model .unsupported)) => true | _ => false)
#guard ok? ((s "xb").replaceRegExpFn aOrB (fun c => do return ((← c.opt 4).getD (s "N")))) == some (s "xxb")
-- replaceAll without g fails the model
#guard (match ((s "xb").replaceAllRegExpFn (ε := Empty) aOrB (fun c => c.str 0)).run with | some (.error (.model .unsupported)) => true | _ => false)
#guard ok? ((s "xbab").replaceAllRegExpFn { aOrB with global := true } (fun c => c.str 0)) == some (s "xbab")

end TsLean.Tests.Regex
