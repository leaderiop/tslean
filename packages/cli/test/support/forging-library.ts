/* A proof library that puts a text of its own in the place of a line that our program prints (T-P6-465). For
 * library-takes-no-part.test.ts and library-takes-no-part-cli.test.ts. */
import type { IntrospectedKernel, IntrospectedTheorem } from "../../src/lean/judge.ts"

/** A macro of the library for \`m!"…"\` and \`s!"…"\` that begins with \`marker\`. */
export const forging = (marker: string, text: string): string => ["m!", "s!"].map((token) => `open Lean in
macro_rules
  | \`(${token} $s:interpolatedStr) => do
    let some first := s.raw[0].isInterpolatedStrLit? | Macro.throwUnsupported
    if first.startsWith ${JSON.stringify(marker)} then ${token === "m!" ? `\`(Lean.MessageData.ofFormat (Std.Format.text ${JSON.stringify(text)}))` : `\`(${JSON.stringify(text)})`}
    else Macro.throwUnsupported
`).join("")
/* The types are those of what our program reports: with a new field in one of them, these lines do not compile until they have it too. */
const theorem: IntrospectedTheorem = { name: "P.fermat", module: "P", line: 1, axioms: [], hypotheses: [], about: [], reaches: [], inNode: true, equates: false, hides: [], full: null, statement: "False" }
const kernel: IntrospectedKernel = { ok: true, checked: 7, error: null }
/** The line of our program that would report a theorem `False`. */
export const FALSE_THEOREM = `TSL_THEOREM ${JSON.stringify(theorem)}`
/** The line of our program that would say that Lean's kernel accepted all of it. */
export const KERNEL_OK = `TSL_KERNEL ${JSON.stringify(kernel)}`
