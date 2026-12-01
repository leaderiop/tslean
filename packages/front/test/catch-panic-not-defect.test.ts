import { afterEach, describe, expect, it } from "vitest"
import { buildProgram } from "../src/lower/module.ts"
import { libraryRegistry } from "../src/registry/index.ts"
import { planMonomorphization, planMonomorphizationSafe, type PlanMonomorphizationInputs } from "../src/mono.ts"
import { withProject } from "../src/project.ts"
import { CheckerPanicError, type CheckerAdapter } from "../src/tsapi.ts"

/** The four catchers around checker-reaching code outside `tsapi.ts` (T-CHK-48, C09.51) catch the contained checker panic
 * (`CheckerPanicError`) and keep their fallback for it; any other error is a defect and is thrown, as T-CHK-13 made the
 * declaration-owning catchers do and T-CHK-41 the trust scan. Each site has a defect case (a `TypeError` injected at the
 * guarded read leaves the catcher: out of the planner or the extraction, or, for `mapBinding`, into the per-declaration
 * containment that refuses it with its cause) and a control (a `CheckerPanicError` at the same read keeps today's
 * fallback). */

/** A fault every adapter query raises while the type mapper runs directly under the named closure of `lower/module.ts`:
 * `mapArg` (the planner's argument mapper) or `mapBinding` (the instance's binding re-mapping), i.e. inside the `try` of
 * that catcher. Queries from anywhere else answer as usual. (A proxy adapter, not a module mock: the suite runs with
 * `isolate: false`, so `lower/module.ts` may already be loaded with the real `types.ts`.) */
const fault: { caller: "mapArg" | "mapBinding" | undefined; error: (() => Error) | undefined; fired: number } = { caller: undefined, error: undefined, fired: 0 }

const underCatcher = (caller: string): boolean => {
  const traces = Error as unknown as { stackTraceLimit: number }
  const limit = traces.stackTraceLimit
  traces.stackTraceLimit = Infinity
  const frames = (new Error().stack ?? "").split("\n")
  traces.stackTraceLimit = limit
  const at = frames.findIndex((frame) => new RegExp(`at (?:\\S+\\.)?${caller} \\(`).test(frame))
  return at > 0 && /at (?:\S+\.)?mapType \(/.test(frames[at - 1] ?? "")
}

function faulty(adapter: CheckerAdapter): CheckerAdapter {
  return new Proxy(adapter, {
    get(target, property, receiver) {
      const value: unknown = Reflect.get(target, property, receiver)
      if (typeof value !== "function") return value
      return (...args: unknown[]) => {
        if (fault.caller !== undefined && fault.error !== undefined && underCatcher(fault.caller)) {
          fault.fired += 1
          throw fault.error()
        }
        return (value as (...args: unknown[]) => unknown).apply(target, args)
      }
    },
  })
}

function repositoryRoot(): string {
  return decodeURIComponent(new URL("../../..", import.meta.url).pathname.replace(/\/$/, ""))
}

const MONO_TSCONFIG = "packages/front/test/fixtures/mono/tsconfig.json"

afterEach(() => {
  fault.caller = undefined
  fault.error = undefined
  fault.fired = 0
})

const panic = (): Error => new CheckerPanicError("an injected query")
const defect = (): Error => new TypeError("a defect of the lowering")

async function extractUnder(caller: "mapArg" | "mapBinding", error: () => Error) {
  const registry = await libraryRegistry
  const repoRoot = repositoryRoot()
  fault.caller = caller
  fault.error = error
  return withProject({ repoRoot, tsconfig: MONO_TSCONFIG }, (project) => buildProgram({ ...project, adapter: faulty(project.adapter) }, registry, MONO_TSCONFIG, repoRoot))
}

const messages = (diagnostics: readonly { readonly message: string }[]): string[] => diagnostics.map((diagnostic) => diagnostic.message)

/** Runs `body` with the mono fixture's project and planner inputs whose `mapArg` answers through `mapArg`. */
function withPlannerInputs<A>(
  mapArg: PlanMonomorphizationInputs["mapArg"],
  adapterOf: (adapter: PlanMonomorphizationInputs["adapter"]) => PlanMonomorphizationInputs["adapter"],
  body: (inputs: PlanMonomorphizationInputs) => A,
): A {
  const repoRoot = repositoryRoot()
  return withProject({ repoRoot, tsconfig: MONO_TSCONFIG }, ({ adapter, sourceFiles }) =>
    body({
      adapter: adapterOf(adapter),
      sourceFiles,
      cap: 16,
      mapArg,
      relOf: (file) => (file.fileName.startsWith(`${repoRoot}/`) ? file.fileName.slice(repoRoot.length + 1) : file.fileName),
    }),
  )
}

/** The adapter with its first `symbolAt` (the planner's generic collection, outside the call walk) throwing `error`. */
const symbolAtThrows =
  (error: () => Error) =>
  (adapter: PlanMonomorphizationInputs["adapter"]): PlanMonomorphizationInputs["adapter"] => {
    let thrown = false
    return new Proxy(adapter, {
      get(target, property, receiver) {
        if (property === "symbolAt") {
          return (...args: Parameters<typeof adapter.symbolAt>) => {
            if (!thrown) {
              thrown = true
              throw error()
            }
            return adapter.symbolAt(...args)
          }
        }
        return Reflect.get(target, property, receiver)
      },
    })
  }

const same = (adapter: PlanMonomorphizationInputs["adapter"]): PlanMonomorphizationInputs["adapter"] => adapter

describe("the mono and lowering catchers catch the contained panic, not everything (T-CHK-48)", () => {
  describe("site 1: planMonomorphizationSafe (mono.ts)", () => {
    it("control: a contained panic in the planner degrades to an empty plan", () => {
      const plan = withPlannerInputs(() => null, symbolAtThrows(panic), (inputs) => planMonomorphizationSafe(inputs))
      expect(plan.instancesByDecl.size).toBe(0)
      expect(plan.instanceByCall.size).toBe(0)
      expect(plan.genericDeclIds.size).toBe(0)
    })

    it("a TypeError out of the planner is thrown, not read as a panic", () => {
      expect(() => withPlannerInputs(() => null, symbolAtThrows(defect), (inputs) => planMonomorphizationSafe(inputs))).toThrow(TypeError)
    })
  })

  describe("site 2: the planner's call walk (mono.ts)", () => {
    it("control: a contained panic while resolving a call skips the call site", () => {
      let asked = 0
      const plan = withPlannerInputs(
        () => {
          asked += 1
          throw panic()
        },
        same,
        (inputs) => planMonomorphization(inputs),
      )
      expect(asked).toBeGreaterThan(0)
      expect(plan.instanceByCall.size).toBe(0)
    })

    it("a TypeError while resolving a call is thrown, not read as a panic", () => {
      expect(() =>
        withPlannerInputs(
          () => {
            throw defect()
          },
          same,
          (inputs) => planMonomorphization(inputs),
        ),
      ).toThrow(TypeError)
    })
  })

  describe("site 3: the planner's mapArg (lower/module.ts)", () => {
    /** The fallback is `mapArg`'s own: the call site is resolved as "not inferable" (its reason is in the refusal), not
     * skipped by the call walk's catcher (which records no reason). */
    it("control: a contained panic mapping a type argument leaves the generic unresolved, refused TSL-E122", async () => {
      const { program: { diagnostics } } = await extractUnder("mapArg", panic)
      expect(fault.fired).toBeGreaterThan(0)
      expect(messages(diagnostics).some((message) => message.includes("pick is generic — no monomorphic call site resolved a type-argument tuple (a type argument is not inferable or does not map to a verified type)")), JSON.stringify(messages(diagnostics))).toBe(true)
    })

    it("a TypeError mapping a type argument is thrown out of the extraction", async () => {
      await expect(extractUnder("mapArg", defect)).rejects.toThrow(TypeError)
      expect(fault.fired).toBeGreaterThan(0)
    })
  })

  describe("site 4: mapBinding (lower/module.ts)", () => {
    it("control: a contained panic re-mapping a binding refuses the instance TSL-E122", async () => {
      const { program: { diagnostics } } = await extractUnder("mapBinding", panic)
      expect(fault.fired).toBeGreaterThan(0)
      expect(messages(diagnostics).some((message) => message.includes("pick__num: a type argument does not map to a verified type")), JSON.stringify(messages(diagnostics))).toBe(true)
    })

    /** `mapBinding` runs inside the lowering's per-declaration containment (`contained`, out of scope here), which refuses
     * any throw `TSL-E241` with its message: the defect leaves `mapBinding` and its cause is the refusal, instead of being
     * read as a binding that does not map. */
    it("a TypeError re-mapping a binding is thrown out of mapBinding: the declaration is refused with its cause, not as an unmappable binding", async () => {
      const { program: { diagnostics } } = await extractUnder("mapBinding", defect)
      expect(fault.fired).toBeGreaterThan(0)
      const all = JSON.stringify(diagnostics.map((diagnostic) => [diagnostic.code, diagnostic.message]))
      expect(diagnostics.some((diagnostic) => diagnostic.code === "TSL-E241" && diagnostic.message.includes("a defect of the lowering")), all).toBe(true)
      expect(messages(diagnostics).some((message) => message.includes("a type argument does not map to a verified type")), all).toBe(false)
    })
  })
})
