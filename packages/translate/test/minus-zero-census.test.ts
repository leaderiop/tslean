import { expect, it } from "vitest"
import { lean } from "./support/lean-probe.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLean.Tests.MinusZero")

/* T-P6-683: `lean/TsLean/Tests/MinusZero.lean` proves what each function of the library does with -0. A function with a row for "all the other numbers" can
 * forget it, and nothing in the build says so. So Lean reads the built library here and names each function that takes a number and has no theorem there. The
 * library itself runs no code while it is built (`scripts/check-lean-axioms.mjs`), so this stands outside of it. */

/** The theorem of `TsLean.X.f` is `TsLean.Tests.MinusZero.X.f_zero`, and names `f`. */
const CENSUS = `import Lean.Elab.Command
import TsLean
import TsLean.Tests.MinusZero
open TsLean Lean Meta

/-- Whether a value of type \`t\` is, or holds, a number that the function can read by itself. A function given as an argument, a map or
a set is not looked into: what it holds is read by a function of this list. -/
partial def readsNumber (t : Expr) : MetaM Bool := do
  let t ← whnfR t
  if t.isForall || t.isSort then return false
  if t.isConstOf \`\`JsNum || t.isConstOf \`\`JsKey || t.isConstOf \`\`Unknown then return true
  unless t.getAppFn.isConstOf \`\`List || t.getAppFn.isConstOf \`\`Option || t.getAppFn.isConstOf \`\`Prod do return false
  t.getAppArgs.anyM readsNumber

/-- Functions that take a value of type \`unknown\` and look at no number: each asks for another kind of value, or moves the value. -/
def notForNumbers : List Name := [
  \`\`TsLean.Json.dArray, \`\`TsLean.Json.dBool, \`\`TsLean.Json.dField, \`\`TsLean.Json.dNil, \`\`TsLean.Json.dNullable, \`\`TsLean.Json.dObject, \`\`TsLean.Json.dOptField, \`\`TsLean.Json.dStr,
  \`\`TsLean.Json.dNum, \`\`TsLean.Json.elements, \`\`TsLean.Json.literal, \`\`TsLean.Json.lookup, \`\`TsLean.Json.members, \`\`TsLean.Json.ownOrder, \`\`TsLean.Json.setField]

/-- Of the functions of the library, and of \`here\`: how many take a number, and which of them have no theorem. -/
def census (here : List Name) : MetaM (Nat × List Name) := do
  let env ← getEnv
  let mut missing := #[]
  let mut seen := 0
  for (n, c) in env.constants.toList do
    let .defnInfo d := c | continue
    unless (\`TsLean).isPrefixOf n && ((env.getModuleIdxFor? n).isSome || here.contains n) do continue
    if n.isInternalDetail || isPrivateName n || isAuxRecursor env n || isNoConfusion env n || (← isInstance n) then continue
    let .str of last := n | continue
    if (\`TsLean.Tests).isPrefixOf n || n == \`TsLean.JsNum.fold || n == \`TsLean.Unknown.fold then continue
    if ["elim", "ctorElim", "ctorElimType", "ctorIdx", "noConfusionType", "decEq", "repr", "go"].contains last then continue
    if notForNumbers.contains n then continue
    let reads ← forallTelescopeReducing d.type fun xs _ => xs.anyM fun x => do readsNumber (← inferType x)
    unless reads do continue
    seen := seen + 1
    let theorem? := env.find? ((\`TsLean.Tests.MinusZero ++ of.replacePrefix \`TsLean .anonymous).str (last ++ "_zero"))
    unless theorem? matches some (.thmInfo _) && (theorem?.any fun t => (t.type.find? (·.isConstOf n)).isSome) do missing := missing.push n
  return (seen, missing.toList.mergeSort (·.toString ≤ ·.toString))
`

it("every function of the library that takes a number has a theorem about -0, and one without is named", { timeout: 600_000 }, async () => {
  const { status, output } = await lean(`${CENSUS}
/-- Two functions without a theorem, and one whose theorem is about another function. -/
def TsLean.JsNum.forgets (a : JsNum) : Bool := a matches .int 0
def TsLean.JsNum.forgetsInList (a : List (Option JsNum)) : Nat := a.length
def TsLean.JsNum.named (a : JsNum) : JsNum := a
theorem TsLean.Tests.MinusZero.JsNum.named_zero : JsNum.forgets .negZero = false := rfl

run_meta do
  let (seen, missing) ← census []
  logInfo m!"SEEN {seen} MISSING {missing}"
  let (more, found) ← census [\`TsLean.JsNum.forgets, \`TsLean.JsNum.forgetsInList, \`TsLean.JsNum.named]
  logInfo m!"MORE {more - seen} FOUND {found}"
`, { buildTargets: ["TsLean", "TsLean.Tests.MinusZero"], runTimeoutMs: 400_000 })
  expect(status, output).toBe(0)
  const [, seen, missing] = /SEEN (\d+) MISSING \[(.*?)\]/s.exec(output) ?? []
  expect(missing, "no theorem in lean/TsLean/Tests/MinusZero.lean says what these functions do with -0").toBe("")
  // Fewer: the census does not see the library.
  expect(Number(seen)).toBeGreaterThanOrEqual(130)
  expect(output.replace(/\s+/g, " ")).toContain("MORE 3 FOUND [TsLean.JsNum.forgets, TsLean.JsNum.forgetsInList, TsLean.JsNum.named]")
})
