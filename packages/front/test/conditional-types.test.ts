import { beforeEach, describe, expect, it } from "vitest"
import type { TsirType } from "@ts-lean/tsir"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, type Node } from "../src/tsapi.ts"
import { memoInTests, type Extraction } from "./support/extract-cache.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/conditional-types"
const INPUT = `${DIR}/input.ts`
const INSTANCES = `${DIR}/instances.ts`
const DEFERRED = `${DIR}/deferred.ts`
const num: TsirType = { k: "num" }
const undef: TsirType = { k: "undef" }
const lit = (value: string | number): TsirType => ({ k: "lit", value })
const refTo = (name: string, rel: string): TsirType => ({ k: "ref", decl: `t:${rel}#${name}` })

/** T-P6-15: a conditional type maps where the checker resolves it. A conditional over a concrete check type is resolved
 * by the checker to its branch (member by member over a union, `infer` bound), and the mapper maps that branch. A
 * conditional in a generic function's signature stays deferred on its type parameter in the declaration: each
 * monomorphized instance maps it through the checker's resolved signature at the instance's call sites. A conditional
 * the checker leaves deferred (written in the body, or resolved differently by two call sites of one instance) is
 * refused TSL-E105, naming its check type. On `main` 44248e40a every instance below was refused TSL-E105 "unresolved
 * conditional type" (the generality census row tempo `guessPattern__ref(…)`). */
describe("conditional types resolve where the checker resolves them (T-P6-15)", () => {
  const load = memoInTests(() => extractProgram(`${DIR}/tsconfig.json`, { repoRoot: repositoryRoot() }))
  let outcomes!: Extraction["outcomes"]
  let program!: Extraction["program"]
  beforeEach(async () => {
    ;({ program, outcomes } = await load())
  })
  const outcome = (rel: string, name: string) => outcomes.find((o) => o.decl === `v:${rel}#${name}`)
  const fn = (rel: string, name: string) => program.modules.find((m) => m.path === rel)?.functions.find((f) => f.name === name)
  const params = (rel: string, name: string) => fn(rel, name)?.params.map((p) => p.type)
  const diagnostics = (rel: string, code: string) =>
    ((program as unknown as { diagnostics?: readonly { code: string; message: string; span?: { file: string; line: number } }[] }).diagnostics ?? []).filter(
      (d) => d.code === code && d.span?.file === rel,
    )
  const e105At = (line: number) => diagnostics(DEFERRED, "TSL-E105").filter((d) => d.span?.line === line).map((d) => d.message)

  it("a conditional over a concrete type maps to the branch the checker resolves", () => {
    expect(params(INPUT, "concrete")).toEqual([lit("text")])
    expect(outcome(INPUT, "concrete")?.status).toBe("extracted")
  })

  it("a distributive conditional over a union maps member by member, as the checker resolves it", () => {
    expect(params(INPUT, "distributive")).toEqual([refTo("EnumOtherText", INPUT)])
    const decl = program.modules.flatMap((m) => m.types).find((t) => t.id === `t:${INPUT}#EnumOtherText`)
    expect(decl?.k === "enum" ? decl.members : undefined).toEqual(["other", "text"])
    expect(outcome(INPUT, "distributive")?.status).toBe("extracted")
  })

  it("`infer` in the extends clause resolves through the checker, and a recursive conditional is unrolled by it", () => {
    expect(params(INPUT, "inferred")).toEqual([num])
    expect(params(INPUT, "flattened")).toEqual([num])
    expect(outcome(INPUT, "flattened")?.status).toBe("extracted")
  })

  it("a conditional field of a generic interface maps at its concrete instantiation (T-P6-13)", () => {
    const decl = program.modules.flatMap((m) => m.types).find((t) => t.id === `t:${INPUT}#Box__str`)
    expect(decl?.k === "record" ? decl.fields : undefined).toEqual([{ name: "v", type: num, optional: false }])
    expect(outcome(INPUT, "boxed")?.status).toBe("extracted")
  })

  it("a conditional that resolves to `never` is still refused as `never` (TSL-E116), not hidden", () => {
    expect(outcome(INPUT, "dropped")).toMatchObject({ status: "refused", codes: ["TSL-E116"] })
  })

  it("a generic function's conditional parameter resolves at each instance, through the checker's resolved signature", () => {
    expect(params(INSTANCES, 'clock__lit("hour")')).toEqual([lit("hour"), num])
    expect(params(INSTANCES, 'clock__lit("minute")')).toEqual([lit("minute"), undef])
    // A union check type distributes: `"hour" | "minute"` gives `12 | 24 | undefined`.
    expect(params(INSTANCES, `clock__ref(t:${INSTANCES}%23EnumHourMinute)`)).toEqual([refTo("EnumHourMinute", INSTANCES), { k: "option", some: num, none: "undef" }])
    for (const name of ['clock__lit("hour")', 'clock__lit("minute")', `clock__ref(t:${INSTANCES}%23EnumHourMinute)`, "hourOf", "minuteOf", "eitherOf"]) {
      expect(outcome(INSTANCES, name), name).toMatchObject({ status: "extracted", codes: [] })
    }
    expect(diagnostics(INSTANCES, "TSL-E105")).toEqual([])
  })

  it("an aliased conditional parameter resolves, and the same alias in the body is the same checker type", () => {
    expect(params(DEFERRED, 'aliased__lit("hour")')).toEqual([lit("hour"), num])
    expect(outcome(DEFERRED, 'aliased__lit("hour")')).toMatchObject({ status: "extracted", codes: [] })
    expect(outcome(DEFERRED, "aliasedHour")?.status).toBe("extracted")
  })

  it("`infer` in a parameter's conditional and a conditional result resolve at the instance", () => {
    expect(params(DEFERRED, "sizeOf__roarr(num)")).toEqual([{ k: "array", elem: num, readonly: true }, num])
    expect(outcome(DEFERRED, "sizeOf__roarr(num)")?.status).toBe("extracted")
    expect(fn(DEFERRED, 'code__lit("a")')?.result).toEqual(lit(1))
    expect(outcome(DEFERRED, 'code__lit("a")')?.status).toBe("extracted")
  })

  it("a conditional the checker leaves deferred on a type parameter is refused TSL-E105, located, naming its check type", () => {
    expect(outcome(DEFERRED, 'local__lit("hour")')).toMatchObject({ status: "refused", codes: ["TSL-E105"] })
    expect(e105At(16)).toEqual(["This conditional type does not resolve to a supported shape: unresolved conditional type: deferred on its check type `T`"])
    expect(outcome(DEFERRED, 'aliasedLocal__lit("minute")')).toMatchObject({ status: "refused", codes: ["TSL-E105"] })
    expect(e105At(25)).toEqual(["This conditional type does not resolve to a supported shape: unresolved conditional type of type alias `Minute`: deferred on its check type `T`"])
  })

  it("an instance whose call sites resolve a conditional to different types is refused, never resolved from one of them", () => {
    expect(outcome(DEFERRED, "select__num")).toMatchObject({ status: "refused", codes: ["TSL-E105"] })
    expect(e105At(33)).toEqual([
      "This conditional type does not resolve to a supported shape: unresolved conditional type: the call sites of this instance resolve it to different types (check type `T`)",
    ])
    expect(outcome(DEFERRED, "selectLow")?.status).toBe("refused")
    expect(outcome(DEFERRED, "selectHigh")?.status).toBe("refused")
  })
})

describe("the checker adapter reads a conditional's check type (T-P6-15)", () => {
  it("`conditionalCheckType` is the check type of a conditional, and `undefined` for any other type", () => {
    withProject({ repoRoot: repositoryRoot(), tsconfig: `${DIR}/tsconfig.json` }, ({ adapter, sourceFiles, errors }) => {
      expect(errors).toEqual([])
      const file = sourceFiles.find(({ fileName }) => fileName.endsWith("/conditional-types/instances.ts"))!
      const parameters: Node[] = []
      file.forEachChild(function visit(node) {
        if (node.kind === SyntaxKind.Parameter && node.getText(file).startsWith("part: T") && parameters.length === 0) {
          parameters.push(node)
          return
        }
        if (node.kind === SyntaxKind.Parameter && node.getText(file).startsWith("hour: T extends") && parameters.length === 1) {
          parameters.push(node)
          return
        }
        node.forEachChild(visit)
      })
      const [part, hour] = parameters.map((parameter) => adapter.typeAt((parameter as unknown as { name: Node }).name)!)
      expect(adapter.typeFacts(hour!).has("conditional")).toBe(true)
      const check = adapter.conditionalCheckType(hour!)
      expect(check === undefined ? undefined : adapter.typeText(check)).toBe("T")
      expect(adapter.typeFacts(part!).has("typeParameter")).toBe(true)
      expect(adapter.conditionalCheckType(part!)).toBeUndefined()
    })
  })
})
