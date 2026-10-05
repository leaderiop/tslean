import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { probeNativeReads } from "../src/tsapi.ts"

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const DIR = "packages/front/test/fixtures/empty-tuple"

/** An empty tuple type `[]` or literal never loses the program (T-CHK-20, C09.19).
 * The checker panics on `typeAt` of the `[]` expression node; the trust scan
 * (`scanAnyTypedValues`) asked it through `certain`, whose throw ended the whole
 * extraction (siblings included). The scan now contains the panic, records the node
 * as an unknown, and an unknown refuses the declaration holding it (`TSL-E241`):
 * never "no `any` here", never a throw out of the pipeline. */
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
      expect(bad?.codes).toEqual(["TSL-E241"])
      const names = program.modules.flatMap((m) => m.functions.map((f) => f.name))
      expect(names).toContain("ok")
      expect(names).not.toContain(refused)
      expect(program.diagnostics.filter((d) => d.code === "TSL-E241" && d.span.file.endsWith(`${name}/input.ts`))).toHaveLength(1)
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
})
