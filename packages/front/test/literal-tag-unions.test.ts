import { describe, expect, it } from "vitest"
import type { Diagnostic, TsirModule, TsirTypeDecl } from "@ts-lean/tsir"
import { extractTypeValid } from "../src/extract.ts"
import { memoInTests } from "./support/extract-cache.ts"

/** T-P6-14: the discriminant of a union of object types is ANY property every member declares with a unit literal type
 * (a string or a boolean literal), distinct per member, as TypeScript's own narrowing reads it, not only `_tag`, `kind`
 * or `type`. Several candidates: the conventional names first (a union they discriminated keeps its form), then by
 * name. An optional tag, a tag that is not a string or boolean literal in some member, a string tag in one member and
 * a boolean one in another, and a value repeated across members keep TSL-E103, the detail naming the property. The Lean
 * side and the Node agreement are `packages/translate/test/literal-tag-unions.test.ts`. */

const DIR = "packages/front/test/fixtures/literal-tag-unions"
const INPUT = `${DIR}/input.ts`

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

/** T-P2-121: extracted in the first test that reads it, not while the file is collected (`memoInTests`). */
const extracted = memoInTests(async () => {
  const { program, outcomes } = await extractTypeValid(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() })
  const status = new Map<string, string>()
  for (const o of outcomes) status.set(o.decl.slice(o.decl.indexOf("#") + 1), o.status)
  return { status, diagnostics: program.diagnostics, input: program.modules.find((m) => m.path === INPUT) as TsirModule }
})

const id = (name: string): string => `t:${INPUT}#${name}`

function union(mod: TsirModule, name: string): TsirTypeDecl {
  const decl = mod.types.find((t) => t.id === id(name))
  if (decl === undefined) throw new Error(`no declaration ${name}`)
  return decl
}

/** The TSL-E103 detail reported at the type alias `name` (its declaration's line in the fixture). */
function refusalOf(diagnostics: readonly Diagnostic[], line: number): string | undefined {
  return diagnostics.find((d) => d.code === "TSL-E103" && d.span.line === line)?.message
}

describe("a union discriminated by any common literal-typed property maps to a tagged sum (T-P6-14)", () => {
  it("a `code`-tagged and a `status`-tagged union (string literals) map, one variant per tag", async () => {
    const { input } = await extracted()
    expect(union(input, "Issue")).toEqual({
      k: "union",
      id: id("Issue"),
      name: "Issue",
      tagField: "code",
      variants: [
        { tag: "too_small", record: id("IssueToo_small") },
        { tag: "too_big", record: id("IssueToo_big") },
        { tag: "custom", record: id("IssueCustom") },
      ],
      span: expect.objectContaining({ file: INPUT }),
    })
    expect(union(input, "ParseResult")).toMatchObject({ k: "union", tagField: "status", variants: [{ tag: "valid" }, { tag: "dirty" }, { tag: "aborted" }] })
    // A variant record holds the variant's fields WITHOUT the tag (EL-COMP-005 §3).
    expect(union(input, "IssueToo_small")).toEqual({ k: "record", id: id("IssueToo_small"), name: "IssueToo_small", fields: [{ name: "minimum", type: { k: "num" }, optional: false }], exact: true, constants: [{ name: "code", value: "too_small" }], span: expect.objectContaining({ file: INPUT }) })
  })

  it("a `success`-tagged union (boolean literals) maps with boolean tags", async () => {
    const { input } = await extracted()
    expect(union(input, "SafeParse")).toEqual({
      k: "union",
      id: id("SafeParse"),
      name: "SafeParse",
      tagField: "success",
      variants: [
        { tag: true, record: id("SafeParseTrue") },
        { tag: false, record: id("SafeParseFalse") },
      ],
      span: expect.objectContaining({ file: INPUT }),
    })
  })

  it("two candidates: the first by name is chosen; a conventional name comes before every other", async () => {
    const { input } = await extracted()
    // `level` and `mode` both qualify: `level` sorts first, and `mode` is another constant of each variant (EL-COMP-018).
    expect(union(input, "TwoTags")).toMatchObject({ tagField: "level", variants: [{ tag: "one" }, { tag: "two" }] })
    expect(union(input, "TwoTagsOne")).toMatchObject({ fields: [{ name: "n" }] })
    expect([union(input, "TwoTagsOne"), union(input, "TwoTagsTwo")]).toMatchObject([{ constants: [{ name: "level", value: "one" }, { name: "mode", value: "x" }] }, { constants: [{ name: "level", value: "two" }, { name: "mode", value: "y" }] }])
    // `kind` and `code` both qualify: `kind` is conventional, so it discriminates.
    expect(union(input, "KindFirst")).toMatchObject({ tagField: "kind", variants: [{ tag: "a" }, { tag: "b" }] })
  })

  it("the functions over them, narrowing included, are extracted", async () => {
    const { status } = await extracted()
    for (const fn of ["issueBound", "issueLabel", "issueCode", "tooSmall", "parsedValue", "isAborted", "dirty", "unwrap", "unwrapFailureFirst", "unwrapNegated", "successOf", "succeed", "failWith", "switchSuccess", "twoTagsN", "byMode", "kindFirst", "optionalMode", "toFlat", "injectTrue", "notedValue", "injectRead", "toFlatTagged", "issueFlat", "toFlatLit", "toFlatLitS", "altValue", "relabel", "narrowedSuccess", "castArm", "castNamed", "maybeUnwrap", "maybeData"]) {
      expect(status.get(fn), fn).toBe("extracted")
    }
  })

  it("a record of another declaration lands in a boolean-tagged union by the variant its own boolean tag names: no absent optional field of another variant is read", async () => {
    const { status, diagnostics, input } = await extracted()
    // `SafeTrue` declares `success: true` itself (it is no variant record): its own tag picks the `true` variant, which
    // holds `value` only, so the widening reads nothing `SafeTrue` lacks. Matching every variant instead would read the
    // `false` variant's optional `note`, an exactness finding (TSL-E305), and refuse both functions.
    expect(union(input, "SafeTrue")).toMatchObject({ k: "record", fields: [{ name: "success", type: { k: "lit", value: true } }, { name: "value" }] })
    expect(union(input, "SafeNoted")).toMatchObject({ tagField: "success", variants: [{ tag: true }, { tag: false }] })
    for (const fn of ["injectTrue", "injectRead"]) expect(status.get(fn), fn).toBe("extracted")
    // The TSL-E305s of the fixture are `injectExtra`'s and `relabelExtra`'s (the next tests), none of these.
    expect(diagnostics.filter((d) => d.code === "TSL-E305").map((d) => d.span.line)).toEqual([199, 275])
  })

  it("the variant a record's own boolean tag names is a path of the widening: its absent optional field refuses TSL-E305, naming the field", async () => {
    const { status, diagnostics } = await extracted()
    // `SafeCount` declares `success: true` and `count`; the `true` variant of `SafeExtra` also has an optional `extra`.
    // Its own tag selects that variant, which reads `extra` (an excess own key would supply it): refused. A tag that
    // matched no variant (`"true"` for `true`) would leave no path and extract the function silently.
    expect(status.get("injectExtra")).toBe("refused")
    expect(diagnostics.filter((d) => d.code === "TSL-E305" && d.span.line === 199).map((d) => d.message)).toEqual([
      "A reflective operation on a value that is not exact: widening of l:r to SafeExtra reads `extra`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)",
    ])
  })

  it("the variant record of one boolean-tagged union widened into another lands in the variant its tag as a variant names: its absent optional field refuses TSL-E305, naming the field", async () => {
    const { status, diagnostics } = await extracted()
    // The narrowed `u` is `SafeParse`'s `true` variant record, which holds no `success` field: the tag it has as that
    // variant (`true`, a boolean) picks the `true` variant of the target. Into `SafeAlt` nothing is missing (`relabel`
    // extracts); into `SafeDataExtra` the optional `extra` is read: refused. A tag that matched no variant (`"true"`
    // for `true`) would leave no path and extract `relabelExtra` silently.
    expect(status.get("relabel")).toBe("extracted")
    expect(status.get("relabelExtra")).toBe("refused")
    expect(diagnostics.filter((d) => d.code === "TSL-E305" && d.span.line === 275).map((d) => d.message)).toEqual([
      "A reflective operation on a value that is not exact: widening of l:u to SafeDataExtra reads `extra`, which the value's declared type does not have: an excess own key of the value would supply it (spec 007 R-Exact)",
    ])
  })

  it("an optional tag, a repeated tag value, mixed string and boolean tags and a number-literal tag refuse TSL-E103, naming the property", async () => {
    const { status, diagnostics } = await extracted()
    for (const name of ["OptionalTag", "optionalTag", "DuplicateTag", "duplicateTag", "MixedTag", "mixedTag", "NumberTag", "numberTag", "OptionalConventional", "optionalConventional", "MixedConventional", "mixedConventional"]) expect(status.get(name), name).toBe("refused")
    const head = "The union is not discriminated: no common literal tag property (a property every member declares with a string or boolean literal type, distinct per member) — "
    expect(refusalOf(diagnostics, 118)).toBe(`${head}\`state\` is optional in a member`)
    expect(refusalOf(diagnostics, 125)).toBe(`${head}\`state\` has the value "on" in two members`)
    expect(refusalOf(diagnostics, 132)).toBe(`${head}\`ok\` is a string literal in one member and a boolean literal in another`)
    expect(refusalOf(diagnostics, 139)).toBe(`${head}\`version\` is a number literal in a member, and a tag is a string or boolean literal`)
    // A conventional name is tried even when it does not qualify; an optional one still is no tag.
    expect(refusalOf(diagnostics, 146)).toBe(`${head}\`_tag\` is optional in a member`)
    // A conventional name mixing a string and a boolean tag is refused too (both passes of the mapping check the tags'
    // kind, each the backstop of the other). `n`, common to both members but a literal in neither, is not named.
    expect(refusalOf(diagnostics, 313)).toBe(`${head}\`kind\` is a string literal in one member and a boolean literal in another`)
  })
})
