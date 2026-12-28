import { describe, expect, it } from "vitest"
import type { ObjectSource, TsirExpr } from "@ts-lean/tsir"
import { idName } from "@ts-lean/tsir"
import { extractCached, memoInTests } from "./support/extract-cache.ts"

/** T-P6-462: an object literal whose conditional spread decides which member of a union it is, is one literal in each arm of that
 * conditional. `packages/translate/test/literal-at-a-union.test.ts` runs what is admitted in Node and in Lean. */

const DIR = "packages/translate/test/fixtures/literal-at-a-union"
const ROOT = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))

/** `? UC{...u x} : UD{...u k y}`: the literals of an expression, each with its member and what gives its keys in order. */
const spell = (e: TsirExpr): string => {
  const source = (s: ObjectSource): string =>
    s.k === "props" ? s.fields.map((f) => f.name).join(" ")
    : s.k === "spread" ? `...${(s.value as { readonly ref: string }).ref.slice(2)}`
    : `(${s.then.map(source).join(" ")} | ${s.else.map(source).join(" ")})`
  if (e.k === "cond") return `? ${spell(e.then)} : ${spell(e.else)}`
  if (e.k === "spreadMerge") return `${idName((e.type as { readonly decl: string }).decl)}{${e.sources.map(source).join(" ")}}`
  return e.k
}

describe("an object literal at a union (T-P6-462)", () => {
  const extracted = memoInTests(() => extractCached(`${DIR}/tsconfig.json`, ROOT))
  const literalOf = async (name: string, file = "input"): Promise<string> => {
    const { program } = await extracted()
    const { body } = program.modules.find((m) => m.path === `${DIR}/${file}.ts`)!.functions.find((f) => f.name === name)!
    let found: string | undefined
    JSON.stringify(body, (_, value: unknown) => {
      const e = value as TsirExpr | null
      if (found === undefined && e !== null && typeof e === "object" && (e.k === "spreadMerge" || (e.k === "cond" && /\{/.test(spell(e))))) found = spell(e)
      return value
    })
    return found!
  }

  it.each(Object.entries({
    sameTag: "UC{...u (x | k)}",
    twoMembers: "? UC{...u x} : UD{...u k y}",
    after: "? UC{...u x x} : UD{...u k y x}",
    twoConditionals: "? UC{...u x (x | )} : UD{...u k y (x | )}",
    // Only the conditional that gives the tag is split.
    many: "? UC{...u (x | ) x (x | ) (x | )} : UD{...u (x | ) k y (x | ) (x | )}",
    // The last one that gives it, and then the one before.
    twiceGiven: "? UD{...u (k | k y) k y} : ? UC{...u k x} : UD{...u k y x}",
    emptyList: "? TreeLeaf{...rest kids t} : TreeNode{...rest kids t w}",
    byText: "? UC{...u x} : UD{...u k y}",
    everyRead: "? ShapeFull{...a k w text point on odd} : ShapePart{...a k text point on odd}",
  }))("%s is %s", async (name, literal) => {
    expect(await literalOf(name)).toBe(literal)
  })

  it("an argument that may be a list of such values too is one literal in each arm", async () => {
    expect(await literalOf("besideLists", "argument")).toBe("? WW{...u kids k} : WV{...u kids k y}")
  })

  it("no assumption stands at two places", async () => {
    const { program } = await extracted()
    for (const f of program.modules.flatMap((m) => m.functions)) {
      const at = [...JSON.stringify(f.body).matchAll(/"assumption":"([^"]+)"/g)].map(([, id]) => id)
      expect(at, f.name).toEqual([...new Set(at)])
    }
  })

  it("arms that each give the member on one side only double the literals, up to a bound", async () => {
    expect((await literalOf("doubled")).match(/\{/g)).toHaveLength(38)
  })

  it("both arms hold the one type of a source, not a copy of it", async () => {
    const { program } = await extracted()
    const { body } = program.modules.find((m) => m.path === `${DIR}/input.ts`)!.functions.find((f) => f.name === "twoMembers")!
    const types: unknown[] = []
    JSON.stringify(body, (_, value: unknown) => {
      const e = value as TsirExpr | null
      if (e !== null && typeof e === "object" && e.k === "spreadMerge") for (const s of e.sources) if (s.k === "spread") types.push(s.value.type)
      return value
    })
    expect(types).toHaveLength(2)
    expect(types[0]).toBe(types[1])
  })

  it("a literal that cannot be written once for each side is refused at the literal", async () => {
    const { program, outcomes } = await extracted()
    const message = expect.stringContaining("conditional spreads make it one or another member of a union") as string
    const calls = ["callAfter", "callBefore", "testAfterRead", "testOfAnother", "armOfAnother", "inItem", "inField"]
    // The checker's own type of these has two members with one tag. `tooMany` would have more than 64 literals.
    expect(outcomes.filter((o) => o.status === "refused").map((o) => [idName(o.decl), o.codes])).toEqual([...calls.map((fn) => [fn, ["TSL-E214"]]), ["keyTooMany", ["TSL-E103"]], ["tooMany", ["TSL-E103"]]])
    expect(program.diagnostics.filter((d) => d.code === "TSL-E214")).toEqual(calls.map(() => expect.objectContaining({ message }) as object))
  })
})
