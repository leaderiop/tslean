import { readFileSync, readdirSync } from "node:fs"
import { join, resolve } from "node:path"
import { describe, expect, it } from "vitest"

/* T-P6-773: in an instance of a generic function the value of an expression is taken to the type the body has for it in `expr/emit.ts#emitExpr`, and there
 * alone (`expr/claims.ts#widening`). A part of the emitter that is called around it gives the value as its place holds it, and nobody converts it. So each
 * caller of such a part is named here, with the reason why its value needs nothing more, and a new one is red until somebody has given one.
 * This is a text scan of `packages/translate/src`, line by line, without the comments. */

const SRC = resolve(import.meta.dirname, "../packages/translate/src")

/** The parts of the emitter that give a value which `emitExpr` has not converted. */
const PARTS = ["emitExprInner", "emitIndex", "emitField", "emitVar", "optionRef", "narrow"] as const

/** How often each file calls each part, and why that is right. */
const CALLERS: Readonly<Record<string, { readonly times: number; readonly why: string }>> = {
  "expr/emit.ts emitExprInner": { times: 1, why: "`emitExpr` itself, which converts what it gives" },
  "expr/emit.ts emitField": { times: 1, why: "under `emitExprInner`" },
  "expr/emit.ts emitIndex": { times: 1, why: "under `emitExprInner`" },
  "expr/emit.ts emitVar": { times: 1, why: "under `emitExprInner`" },
  "expr/field.ts emitField": { times: 1, why: "the same read, of the receiver as it is stored, under `emitExprInner`" },
  "expr/field.ts emitIndex": { times: 1, why: "a receiver that a type predicate narrowed: it is read at the variant it is stored as, and the field is then the variant's" },
  "expr/var.ts narrow": { times: 1, why: "under `emitExprInner`" },
  "stmt.ts emitIndex": { times: 1, why: "`emitKeptIndex`: the option is converted by `keptElement`" },
  "expr/eq.ts optionRef": { times: 1, why: "the option of a local against a nil, where the local is not converted: `widening` is asked first" },
  "expr/call.ts optionRef": { times: 2, why: "the function that an optional call applies: its result is converted as the value of the call" },
  "expr/narrowing.ts narrow": { times: 1, why: "no call of the part: a parameter of `optionOfNarrowed` has its name" },
  "expr/narrowing.ts optionRef": { times: 4, why: "under `narrow`, and in the definition of a constant, which is no instance" },
}

/** The calls of the parts in `source`, by part. Neither a definition nor an import is a call. */
function callsIn(source: string): ReadonlyMap<string, number> {
  const found = new Map<string, number>()
  for (const line of source.split("\n")) {
    const text = line.replace(/^\s*(?:\/\*\*?|\*|\/\/).*$/, "").replace(/\s\/\/ .*$/, "")
    for (const part of PARTS) {
      const calls = [...text.matchAll(new RegExp(`(?<![\\w.])${part}\\(`, "g"))].filter(({ index }) => !/function\s+$/.test(text.slice(0, index)))
      if (calls.length > 0) found.set(part, (found.get(part) ?? 0) + calls.length)
    }
  }
  return found
}

const callers = (files: Readonly<Record<string, string>>): Readonly<Record<string, number>> =>
  Object.fromEntries(Object.entries(files).flatMap(([file, source]) => [...callsIn(source)].map(([part, times]) => [`${file} ${part}`, times])))

describe("a value that is emitted around `emitExpr` has a reason (T-P6-773)", () => {
  const files = Object.fromEntries(readdirSync(SRC, { recursive: true, encoding: "utf8" }).filter((f) => f.endsWith(".ts")).sort().map((f) => [f.replaceAll("\\", "/"), readFileSync(join(SRC, f), "utf8")]))

  it("each caller of a part of the emitter is named, as often as it calls it", () => {
    expect(callers(files)).toEqual(Object.fromEntries(Object.entries(CALLERS).map(([caller, { times }]) => [caller, times])))
  })

  it("is red for a new file, for a second call in a file that has one, and for a call that is gone", () => {
    const of = (file: string, more: string): number | undefined => callers({ [file]: `${files[file] ?? ""}\n${more}\n` })[`${file} emitIndex`]
    expect(of("expr/new.ts", "  return emitIndex(expr, ctx, true)")).toBe(1)
    expect(of("stmt.ts", "const again = emitIndex(init, ctx, false)")).toBe(2)
    expect(callers({ "stmt.ts": "" })).toEqual({})
  })

  it.each(["// emitIndex(a) reads it", " * `emitIndex(a)`", "export function emitIndex(expr: X): Emission {", 'import { emitIndex } from "./index-read.ts"', "other.emitIndex(a)", "myemitIndex(a)"])("leaves alone: %s", (line) => {
    expect(callsIn(line).size).toBe(0)
  })
})
