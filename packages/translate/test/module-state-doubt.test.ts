import { join } from "node:path"
import { pathToFileURL } from "node:url"
import { describe, expect, it } from "vitest"
import { DEFAULT_LEAN_ROOT, declLeanName, namespacePrefix } from "../src/lean-names.ts"
import { translate } from "../src/translation.ts"
import { HEADER, REPO, lean, moduleText } from "./support/lean-probe.ts"
import { recordings } from "./support/recorded-tsir.ts"
import { numberTerm } from "./support/scalar-terms.ts"
import { valueGuard } from "./support/value-printer.ts"

const recorded = recordings(import.meta.url)

/** T-P6-321: the state that is kept beside code the model does not run has the value Node reads after that code has run; the
 * state such code does change is refused, and Node shows the change. The table of forms is `module-state-doubt.test.ts` of the
 * front end. */

const DIR = "packages/translate/test/fixtures/module-state-doubt"
const load = async (file: string) => (await import(pathToFileURL(join(REPO, DIR, file)).href)) as Record<string, (n?: number) => number>
const outcomesOf = async (file: string): Promise<ReadonlyMap<string, string>> =>
  new Map((await recorded(`${DIR}/tsconfig.json`)).outcomes.filter((o) => o.decl.includes(`/${file}#`)).map((o) => [o.decl.split("#")[1]!, o.status]))

const READERS = ["limits", "styles", "units", "digits", "invalid"]
const WRITTEN = ["given", "held", "list", "pairs", "shallow", "numbers"]

const agrees = async (mod: Parameters<typeof moduleText>[0], readers: readonly string[], node: Record<string, (n: number) => number>, name: string, unmodelled: readonly string[] = []): Promise<void> => {
  expect([...translate([mod]).declarations].filter(([, d]) => d.status !== "emitted").map(([id]) => id.split("#")[1])).toEqual(unmodelled)
  const text = moduleText(mod).join("\n")
  const guards = readers.flatMap((reader) => [0, 3].map((n) => {
    const spelled = declLeanName(reader, DEFAULT_LEAN_ROOT)
    const errors = text.includes(`def ${spelled} {ε`) ? "(ε := Empty) " : ""
    return valueGuard(`${spelled} ${errors}${numberTerm(n)}`, numberTerm(node[reader]!(n)))
  }))
  const outcome = await lean(`${HEADER([mod])}\n${text}\nopen ${namespacePrefix(mod.path, DEFAULT_LEAN_ROOT)}\n${guards.join("\n")}\n`, { name })
  expect(outcome.output).not.toContain("error")
  expect(outcome.status).toBe(0)
}

describe("module state beside code the model does not run (T-P6-321)", () => {
  it("what that code cannot change agrees with Node, after the code has run, in the real Lean compiler", { timeout: 300000 }, async () => {
    const mod = (await recorded(`${DIR}/tsconfig.json`)).program.modules.find((m) => m.path === `${DIR}/input.ts`)!
    const outcomes = await outcomesOf("input.ts")
    expect(READERS.map((name) => outcomes.get(name))).toEqual(READERS.map(() => "extracted"))
    // `give` hands it to a caller, who can hand it to a function that writes the object it is given (`writes.ts`, `restyle`).
    expect(outcomes.get("returned")).toBe("refused")
    for (const name of ["fill", "matches", "remember", "rebind", "restyle"]) expect(outcomes.get(name), name).toBe("refused")
    const node = await load("input.ts")
    const { Cart, fill, matches, remember, rebind, restyle } = (await import(pathToFileURL(join(REPO, DIR, "input.ts")).href)) as typeof import("./fixtures/module-state-doubt/input.ts")
    const { store } = (await import(pathToFileURL(join(REPO, DIR, "platform.ts")).href)) as typeof import("./fixtures/module-state-doubt/platform.ts")
    fill(new Cart())
    matches("ab")
    remember("k")
    rebind([4, 5])
    restyle({ type: "full", value: "" })
    store({}, "x")
    // `Object.freeze` has no value in Lean yet (TSL-E502): the front end keeps the constant, the translator says so.
    await agrees(mod, READERS.filter((name) => name !== "invalid"), node, "StateDoubt", ["INVALID", "invalid"])
  })

  it("what such code returns to its caller is kept where no code of the program can write it", { timeout: 300000 }, async () => {
    const dir = `${DIR}/returned`
    const { program, outcomes } = await recorded(`${dir}/tsconfig.json`)
    const status = new Map(outcomes.map((o) => [o.decl.split("#")[1]!, o.status]))
    expect([status.get("LIMITS"), status.get("limits")]).toEqual(["extracted", "extracted"])
    for (const name of ["fill", "remember", "rebind"]) expect(status.get(name), name).toBe("refused")
    const js = (await import(pathToFileURL(join(REPO, dir, "input.ts")).href)) as typeof import("./fixtures/module-state-doubt/returned/input.ts")
    js.fill(new js.Cart())
    js.remember("k")
    js.rebind([4, 5])
    await agrees(program.modules.find((m) => m.path === `${dir}/input.ts`)!, ["limits"], { limits: js.limits }, "StateReturned")
  })

  it("what that code changes in Node is refused", async () => {
    const outcomes = await outcomesOf("writes.ts")
    const node = await load("writes.ts")
    for (const name of WRITTEN) {
      const before = node[name]!()
      node[`${name}Write`]!()
      expect(node[name]!(), name).not.toBe(before)
      expect(outcomes.get(name), name).toBe("refused")
    }
  })
})
