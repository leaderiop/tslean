import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { withProject } from "../src/project.ts"
import { scanAnyTypedValues } from "../src/trust.ts"
import { CheckerPanicError, probeNativeReads } from "../src/tsapi.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/empty-tuple"

/** An empty tuple type `[]` or literal never loses the program (T-CHK-20, C09.19).
 * The checker panics on `typeAt` of the `[]` expression node; the trust scan
 * (`scanAnyTypedValues`) asked it through `certain`, whose throw ended the whole
 * extraction (siblings included). The scan contains a panic, records the node
 * as an unknown, and an unknown refuses the declaration holding it (`TSL-E241`):
 * never "no `any` here", never a throw out of the pipeline. Since T-P6-326 the
 * adapter answers this one panic (the type is the empty tuple, `TSL-E115`), so
 * the tests of a panic inject theirs. */
describe("empty tuple never loses the program (T-CHK-20)", () => {
  for (const [name, refused] of [
    ["return", "emptyLit"],
    ["body", "bodyLit"],
  ] as const) {
    it(`${name}: the sibling is extracted and the [] declaration is refused by kind`, async () => {
      const dir = `${DIR}/${name}`
      const { program, outcomes } = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
      const ok = outcomes.find((o) => o.decl === `v:${dir}/input.ts#ok`)
      expect(ok?.status).toBe("extracted")
      const bad = outcomes.find((o) => o.decl === `v:${dir}/input.ts#${refused}`)
      expect(bad?.status).toBe("refused")
      expect(bad?.codes).toEqual(["TSL-E115"])
      const names = program.modules.flatMap((m) => m.functions.map((f) => f.name))
      expect(names).toContain("ok")
      expect(names).not.toContain(refused)
      expect(program.diagnostics.filter((d) => d.code === "TSL-E115" && d.span.file.endsWith(`${name}/input.ts`))).toHaveLength(1)
    })
  }

  /** The lowering also asks the checker about the `[]` node, so on the inputs above it refuses the
   * declaration itself. The trust scan's own refusal is pinned where only the scan is faulted: the
   * first native read made from `trust.ts` panics (the lowering's reads do not), and the declaration
   * holding that node is refused by the scan, never reported clean, with the sibling untouched. */
  it("scan-only: a node the scan could not type refuses the declaration that holds it", async () => {
    const dir = `${DIR}/scan-only`
    let faulted = 0
    probeNativeReads(() => {
      const frames = (new Error().stack ?? "").split("\n").slice(1)
      if (faulted === 0 && frames.some((frame) => frame.includes("/src/trust.ts"))) {
        faulted++
        throw new Error("injected checker panic")
      }
    })
    try {
      const { program, outcomes } = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
      expect(faulted).toBe(1)
      const held = outcomes.find((o) => o.decl === `v:${dir}/input.ts#held`)
      expect(held?.status).toBe("refused")
      expect(held?.codes).toEqual(["TSL-E241"])
      expect(program.diagnostics.find((d) => d.code === "TSL-E241")?.message).toMatch(new RegExp(`of ${dir}/input\\.ts, so held is not trusted as free of`))
      expect(outcomes.find((o) => o.decl === `v:${dir}/input.ts#ok`)?.status).toBe("extracted")
      expect(program.modules.flatMap((m) => m.functions.map((f) => f.name))).toEqual(["ok"])
    } finally {
      probeNativeReads(undefined)
    }
  })

  /** Runs one extraction with the scan's first native read panicking (the first node walked is the first
   * top-level statement), or with no fault when `fault` is false. */
  async function extractFaulted(dir: string, fault: boolean) {
    let faulted = 0
    probeNativeReads(() => {
      if (!fault || faulted > 0) return
      const frames = (new Error().stack ?? "").split("\n").slice(1)
      if (frames.some((frame) => frame.includes("/src/trust.ts"))) {
        faulted++
        throw new Error("injected checker panic")
      }
    })
    try {
      const result = await extractProgram(`${dir}/tsconfig.json`, { repoRoot: repositoryRoot() })
      return { ...result, faulted }
    } finally {
      probeNativeReads(undefined)
    }
  }

  /** An unknown node is not a dead end for the walk (T-CHK-23, C09.23 (a)): an `any` value below a node whose
   * type query panicked is still recorded as an `any` assumption, with the same ids-free spans as when no query
   * panics, next to the unknown's refusal of the declaration (`TSL-E241`). */
  it("scan-any: an any below an unanswered node is still recorded, and the declaration is refused", async () => {
    const dir = `${DIR}/scan-any`
    const anySpans = (program: Awaited<ReturnType<typeof extractProgram>>["program"]) =>
      program.modules
        .flatMap((m) => m.assumptions)
        .filter((a) => a.k === "any")
        .map((a) => `${a.span.file}:${a.span.start}-${a.span.end}`)
        .sort()
    const clean = await extractFaulted(dir, false)
    expect(clean.faulted).toBe(0)
    const expected = anySpans(clean.program)
    expect(expected.length).toBeGreaterThan(0)
    const faulted = await extractFaulted(dir, true)
    expect(faulted.faulted).toBe(1)
    expect(anySpans(faulted.program)).toEqual(expected)
    const held = faulted.outcomes.find((o) => o.decl === `v:${dir}/input.ts#held`)
    expect(held?.status).toBe("refused")
    expect(held?.codes).toContain("TSL-E241")
    expect(faulted.program.diagnostics.filter((d) => d.code === "TSL-E241")).toHaveLength(1)
    expect(faulted.outcomes.find((o) => o.decl === `v:${dir}/input.ts#ok`)?.status).toBe("extracted")
  })

  /** The extracted-outcome holders of `refuseUnanswered` (T-CHK-23, C09.23 (b)). Every outcome of a statement carries
   * the whole statement's span, so a class's extracted outcomes (its type, and its method `Held.get`, whose function
   * has the narrower span of the method) are held by an unknown that is the class statement itself, which no function
   * or constant span contains: only the outcome loop refuses the class. Without it the class and its method would be
   * reported extracted though the checker could not answer a node in them. */
  it("scan-class: an unknown that no function or constant holds still refuses the class that holds it", async () => {
    const dir = `${DIR}/scan-class`
    const clean = await extractFaulted(dir, false)
    expect(clean.outcomes.find((o) => o.decl === `t:${dir}/input.ts#Held`)?.status).toBe("extracted")
    const faulted = await extractFaulted(dir, true)
    expect(faulted.faulted).toBe(1)
    const cls = faulted.outcomes.find((o) => o.decl === `t:${dir}/input.ts#Held`)
    expect(cls?.status).toBe("refused")
    expect(cls?.codes).toEqual(["TSL-E241"])
    expect(faulted.program.diagnostics.find((d) => d.code === "TSL-E241")?.message).toMatch(/so Held(\.get)? is not trusted as free of/)
    expect(faulted.outcomes.find((o) => o.decl === `v:${dir}/input.ts#ok`)?.status).toBe("extracted")
  })

  /** The scan contains the contained checker panic, never a defect of its own (T-CHK-41, C09.44). The control is a
   * panic at every read: the scan records each node as an unknown, the `[]` node among them, and goes on. A `TypeError` out of the adapter's `typeAt` (no native panic, so no `CheckerPanicError`) is a
   * defect: it is thrown, never recorded as an unknown node and read as the checker panicking. */
  describe("the scan catches the contained panic, not everything (T-CHK-41)", () => {
    const tsconfig = `${DIR}/return/tsconfig.json`
    const inputOf = (sourceFiles: readonly { readonly fileName: string }[]) => sourceFiles.find((candidate) => candidate.fileName.endsWith("/empty-tuple/return/input.ts"))!

    it("control: a node the checker panics on is recorded as an unknown, and with no panic there is none", () => {
      withProject({ repoRoot: repositoryRoot(), tsconfig }, ({ adapter, sourceFiles }) => {
        const file = inputOf(sourceFiles) as Parameters<typeof scanAnyTypedValues>[0]
        const text = file.getFullText()
        expect(scanAnyTypedValues(file, adapter, repositoryRoot())).toEqual({ anyValues: [], unknowns: [] })
        probeNativeReads(() => {
          throw new Error("injected checker panic")
        })
        let scan: ReturnType<typeof scanAnyTypedValues>
        try {
          scan = scanAnyTypedValues(file, adapter, repositoryRoot())
        } finally {
          probeNativeReads(undefined)
        }
        const at = text.indexOf("return []") + "return ".length
        expect(scan.unknowns.length).toBeGreaterThan(0)
        expect(scan.unknowns.some((unknown) => unknown.start === at && unknown.end === at + 2), JSON.stringify(scan.unknowns)).toBe(true)
      })
    })

    it("a TypeError out of the scan's typeAt is thrown, not recorded as an unknown", () => {
      withProject({ repoRoot: repositoryRoot(), tsconfig }, ({ adapter, sourceFiles }) => {
        const file = inputOf(sourceFiles) as Parameters<typeof scanAnyTypedValues>[0]
        let thrown = false
        const broken = new Proxy(adapter, {
          get(target, property, receiver) {
            if (property === "typeAt") {
              return (...args: Parameters<typeof adapter.typeAt>) => {
                if (!thrown) {
                  thrown = true
                  throw new TypeError("a defect of the scan")
                }
                return adapter.typeAt(...args)
              }
            }
            return Reflect.get(target, property, receiver)
          },
        })
        let error: unknown
        try {
          scanAnyTypedValues(file, broken, repositoryRoot())
        } catch (caught) {
          error = caught
        }
        expect(thrown).toBe(true)
        expect(error).toBeInstanceOf(TypeError)
        expect(error).not.toBeInstanceOf(CheckerPanicError)
      })
    })
  })
})
