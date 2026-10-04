import { describe, expect, it } from "vitest"
import { extractProgram } from "../src/lower/module.ts"

/** A contained native checker panic must never turn a refusal, or a recorded
 * capture, into an accepted lowering (T-CHK-04). The raw checker throws once, at
 * the k-th call of one method, over every k; the adapter contains the throw and
 * the lowering must then refuse the declaration (`TSL-E241`) or stay as it was. */
const root = decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
const TSCONFIG = "packages/front/test/fixtures/panic/tsconfig.json"

interface Run {
  readonly outcomes: Readonly<Record<string, string>>
  readonly program: string
  readonly calls: number
  /** The extraction itself threw (collecting the type declarations): loud, as the raw checker was. */
  readonly threw: boolean
}

async function run(method: string | undefined, at: number): Promise<Run> {
  let calls = 0
  try {
    const result = await extractProgram(TSCONFIG, {
      repoRoot: root,
      onLoaded: (project) => {
        if (method === undefined) return
        const checker = project.checker as unknown as Record<string, (...args: unknown[]) => unknown>
        const original = checker[method]!
        checker[method] = (...args: unknown[]) => {
          const index = calls++
          if (index === at) throw new Error("injected checker panic")
          return original.apply(checker, args)
        }
      },
    })
    return {
      outcomes: Object.fromEntries(result.outcomes.map((o) => [o.decl.split("#")[1]!, `${o.status}:${o.codes.join("+")}`])),
      program: JSON.stringify(result.program),
      calls,
      threw: false,
    }
  } catch {
    return { outcomes: {}, program: "", calls, threw: true }
  }
}

/** At most `SAMPLES` panic positions per method, evenly strided, always with the first and last call and the
 * positions a removed `certain` is known to need (each index is a call at which removing one `certain` turns a refusal into an extraction, found by mutating over the full sweep; see the task handoff).
 * Methods with few calls are swept in full. */
const SAMPLES = Number(process.env.PANIC_SAMPLES ?? 24)
const SENSITIVE: Readonly<Record<string, readonly number[]>> = {
  getTypeArguments: [45, 72, 76],
  getSignaturesOfType: [55, 57],
  isTupleType: [125],
  isArrayType: [61, 118],
  getIndexInfosOfType: [32],
  getTypeAtLocation: [95],
  getPropertiesOfType: [6, 33],
  getSymbolAtLocation: [36],
  getTypeOfSymbol: [58, 62],
  getReturnTypeOfSignature: [24],
}
function sampled(method: string, calls: number): number[] {
  const stride = Math.max(1, Math.ceil(calls / SAMPLES))
  const picks = new Set<number>([0, calls - 1, ...(SENSITIVE[method] ?? [])])
  for (let at = 0; at < calls; at += stride) picks.add(at)
  return [...picks].filter((at) => at >= 0 && at < calls).sort((a, b) => a - b)
}

describe("a contained checker panic never accepts what the lowering refuses (T-CHK-04)", () => {
  it("the fixture is refused where it must be", async () => {
    const base = await run(undefined, -1)
    expect(base.outcomes.lateCapture).toBe("refused:TSL-E302")
    expect(base.outcomes.mergeOpt).toBe("refused:TSL-E216")
    expect(base.outcomes.mergeOptAlias).toBe("refused:TSL-E216")
    expect(base.outcomes.mergeOk).toBe("extracted:")
    expect(base.outcomes.lateCaptureMap).toBe("extracted:")
    expect(base.program).toContain('"captures":["l:n"]')
    expect(base.outcomes.arrayOf).toBe("refused:TSL-E305")
    expect(base.outcomes.fromCallback).toBe("refused:TSL-E305")
    expect(base.outcomes.replaceCallback).toBe("refused:TSL-E305")
    for (const name of ["fill", "mapSet", "fromString", "mapFromMap", "values", "unionParam"]) expect(base.outcomes[name], name).toBe("refused:TSL-E305")
  })

  it.each(["getSymbolAtLocation", "getShorthandAssignmentValueSymbol", "getPropertiesOfType", "getSignaturesOfType", "getTypeAtLocation", "getParameterType", "getResolvedSignature", "getContextualType", "getIndexInfosOfType", "getTypeArguments", "getTypeOfSymbol", "isTypeAssignableTo", "getReturnTypeOfSignature", "isTupleType", "isArrayType"])(
    "%s",
    async (method) => {
      const base = await run(undefined, -1)
      const counted = await run(method, Number.MAX_SAFE_INTEGER)
      const unaccepted: string[] = []
      for (const at of sampled(method, counted.calls)) {
        const faulty = await run(method, at)
        if (faulty.threw) continue
        for (const [decl, outcome] of Object.entries(base.outcomes)) {
          const now = faulty.outcomes[decl]
          if (now === outcome) continue
          // A panic may only make a declaration refused (TSL-E241 as before, or another refusal), never extracted.
          if (!(now ?? "").startsWith("refused:")) unaccepted.push(`${method}#${at}: ${decl}: ${outcome} -> ${now}`)
        }
        // An extracted lambda that reads a `let` still records it as a capture.
        if (faulty.outcomes.lateCaptureMap === "extracted:" && !faulty.program.includes('"captures":["l:n"]')) unaccepted.push(`${method}#${at}: lateCaptureMap lost its capture`)
      }
      expect(unaccepted).toEqual([])
    },
    600_000,
  )
})
