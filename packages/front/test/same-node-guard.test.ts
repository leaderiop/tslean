import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

/** T-P6-660: two files can have a node of one kind at one place, and two files can have one length. So one helper says whether two nodes are the
 * same, stand in one file, or stand one in the other (`same`, `sameFile`, `within` in `lower/syntax-shape.ts`), and no other code of the front
 * end compares the places of two nodes. This is a text scan, line by line. A line that compares places that surely stand in one file is
 * listed with its reason. */

const SRC = join(import.meta.dirname, "../src")
const OWNER = "lower/syntax-shape.ts"

const PLACE = String.raw`(?:\.(?:pos|end|start|text\.length)(?!\w)|\.(?:getStart|getFullStart|getEnd)\([^()]*\))!?`
const SIGN = String.raw`\s*(?:[!=]==?|[<>]=?)\s*`
/** What can stand before a place: names, members, and calls that hold no other call. */
const OF = String.raw`\(*[\w$.!?\[\]]*(?:\([^()]*\)[\w$.!?\[\]]*)*`
const NAME = String.raw`(?:pos|end|start)(?!\w)`
const COMPARED = new RegExp([`${PLACE}${SIGN}${OF}${PLACE}`, String.raw`${PLACE}\s*[!=]==?\s*${NAME}`, String.raw`(?<![\w.])${NAME}\s*[!=]==?\s*${OF}${PLACE}`].join("|"))

/** Places of one file. Each entry still has a line. */
const LISTED: readonly { readonly file: string; readonly text: string; readonly why: string }[] = [
  { file: "callback-arguments.ts", text: "other.span.start === at.span.start", why: "spans in the body of one declaration" },
  { file: "extract.ts", text: "outer.file === inner.file", why: "the file is compared too" },
  { file: "lower/call-flows.ts", text: "operand.span.start === place.start", why: "the arguments of one call" },
  { file: "lower/changed-built-in.ts", text: "statements[next]!.end <= node.pos", why: "the nodes and the statements of one file" },
  { file: "lower/changed-built-in.ts", text: "node.pos < statements[next]!.pos", why: "the nodes and the statements of one file" },
  { file: "lower/changed-built-in.ts", text: "node.getStart(file) <= span.start", why: "the nodes of the file that holds the span" },
  { file: "lower/expr/present.ts", text: "child.pos > at.condition.pos", why: "the parts of one loop" },
  { file: "lower/expr/present.ts", text: "earlier.pos >= child.pos", why: "the statements of one block" },
  { file: "lower/load-order.ts", text: "file === this.home ? wasAway && target.node.pos >= this.unit.node.pos", why: "the file is compared before" },
  { file: "lower/module.ts", text: "a.file === b.file", why: "the file is compared too" },
  { file: "lower/typeof-test.ts", text: "guard.pos < at.pos", why: "the statements of one block" },
  { file: "no-prototype.ts", text: "one.span.start === span.start", why: "spans in the body of one declaration" },
  { file: "ownership/callers.ts", text: "of.getStart(file) === start && of.end === end", why: "the declarations and the classes of one file" },
  { file: "ownership/captures.ts", text: "target.pos >= lambda.end", why: "a write and a closure in one function" },
  { file: "ownership/exact.ts", text: "f.value.span.start >= expr.base.span.end", why: "the parts of one expression" },
  { file: "project.ts", text: "file === diagnostic.fileName", why: "the file is compared too" },
  { file: "silenced-errors.ts", text: "span.start <= error.pos", why: "the file is compared before" },
  { file: "silenced-errors.ts", text: "node.getStart(error.file) === error.pos", why: "the nodes around the error, taken from its file" },
  { file: "specs.ts", text: "each.getStart(sf) === w.start", why: "the statements of the one file that is made here" },
  { file: "specs.ts", text: "statement.end === w.end - 1", why: "the statements of the one file that is made here" },
  { file: "specs.ts", text: "error.span.file === synthetic", why: "the file is compared before" },
  { file: "specs.ts", text: "range.start <= span.start && span.start < range.end", why: "a contract and the functions of its module" },
  { file: "types/context.ts", text: "known.span.start === start", why: "the file is compared before" },
  { file: "types/collect.ts", text: "span.start === start && span.end === end", why: "the diagnostics of the types of one file" },
]

interface Hit {
  readonly file: string
  readonly text: string
}
const hitsOf = (file: string, source: string): readonly Hit[] => (file === OWNER ? [] : source.split("\n").filter((line) => COMPARED.test(line)).map((text) => ({ file, text: text.trim() })))
const isListed = ({ file, text }: Hit): boolean => LISTED.some((entry) => entry.file === file && text.includes(entry.text))

/** The files below `folder`, by their path in it. */
const filesOf = (folder = ""): readonly string[] =>
  readdirSync(join(SRC, folder), { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? filesOf(`${folder}${entry.name}/`) : [`${folder}${entry.name}`]))

describe("the place of a node is compared in one helper", () => {
  const files = filesOf().filter((file) => file.endsWith(".ts"))
  const hits = files.flatMap((file) => hitsOf(file, readFileSync(join(SRC, file), "utf8")))
  it("by no other code of the front end", () => {
    expect(hits.filter((hit) => !isListed(hit)).map(({ file, text }) => `${file}: ${text}`)).toEqual([])
  })
  it("and each place that is listed is still there", () => {
    expect(LISTED.filter((entry) => !hits.some((hit) => hit.file === entry.file && hit.text.includes(entry.text))).map(({ file, text }) => `${file}: ${text}`)).toEqual([])
  })
  it.each([
    "return a.kind === b.kind && a.pos === b.pos",
    "const isIn = inner.pos >= outer.pos && inner.end <= outer.end",
    "if (use.getStart(file) === name.getStart(file)) continue",
    "nodes.some((node) => node.getEnd() !== view(at).name!.getEnd())",
    "return fileOf(a).text.length === fileOf(b).text.length",
    "return fileOf(a).end === fileOf(b).end",
    "const { pos } = name; return uses.filter((use) => use.pos !== pos)",
    "return end === declaration.end",
  ])("a new one is found: %s", (line) => {
    expect(hitsOf("lower/new.ts", `const before = 1\n${line}\n`)).toEqual([{ file: "lower/new.ts", text: line }])
  })
  it.each(["if (lines.length === names.length) return", "text.startsWith(name)", "same(a, b) && a.end > 0", "while (this.#steps.length > mark.position) return"])("and this is none: %s", (line) => {
    expect(hitsOf("lower/new.ts", line)).toEqual([])
  })
})
