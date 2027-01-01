import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { afterAll, beforeAll, expect, it } from "vitest"
import { extractProgram } from "../src/extract.ts"
import { startCheckersWith, withApi } from "../src/tsapi.ts"
import type { Node } from "../src/tsapi.ts"
import { closeKeptChecker, onKeptChecker } from "./support/kept-checker.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P6-605: the checker gives no symbol, no type or no signature for one node, whoever asks and however often. Whatever was refused stays
 * refused, and an assumption that accepted code rests on
 * goes away only where a declaration is refused for it. Each program is extracted once for each node that is asked.
 * Few programs, for each takes many runs: 13 more were run once, and the adapter of before accepted wrongly in 11 of the 17. */

const S = "export const S = { v: 1 }\nexport const read = (): number => S.v\n"
const GIVEN = 'import { S } from "./input.js"\n'
const PROGRAMS: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  "a write by another name": { "input.ts": `${S}const t = S\nexport const evil = (): void => { t.v = 2 }` },
  "a write by a pattern": { "input.ts": `${S}const box = { s: S }\nexport const evil = (): void => { const { s } = box; s.v = 2 }` },
  "a write by a function of a third file": { "input.ts": S, "c.ts": "export const put = (o: { v: number }): void => { o.v = 2 }", "b.ts": `${GIVEN}import { put } from "./c.js"\nput(S)` },
  "a predicate that a parameter has": {
    "input.ts": 'interface A { readonly k: "a"; readonly v: number }\ninterface B { readonly k: "b"; readonly w: string }\nexport const read = (x: A | B, isA: (x: A | B) => x is A): number => (isA(x) ? x.v : 0)',
  },
}

type Asked = Node | readonly Node[]
type Answers = Record<string, (at: Asked, ...rest: unknown[]) => unknown>
const METHODS = ["getSymbolAtLocation", "getTypeAtLocation", "getResolvedSignature"] as const
/** What was asked, and the one of it that gets no answer. */
let asked = new Set<string>()
let silent: string | undefined
/** Whether an answer for many nodes has the first one only. */
let isShort = false
let restore = (): void => {}

const root = mkdtempSync(join(tmpdir(), "tsl-silent-"))
const write = (name: string, files: Readonly<Record<string, string>>): string => {
  const dir = join(root, name.replaceAll(" ", "-"))
  mkdirSync(dir)
  for (const [file, text] of Object.entries(files)) writeFileSync(join(dir, file), `${text}\n`)
  writeFileSync(join(dir, "tsconfig.json"), programConfig({ compilerOptions: { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: Object.keys(files) }))
  return dir
}

beforeAll(async () => {
  let checkers: Answers | undefined
  startCheckersWith((_cwd, start) => {
    const process = start()
    const open = process.updateSnapshot.bind(process)
    process.updateSnapshot = (opening) => {
      const snapshot = open(opening)
      checkers = Object.getPrototypeOf(snapshot.getProjects()[0]!.checker) as Answers
      return snapshot
    }
    return process
  })
  const dir = write("first", { "input.ts": S })
  await extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir })
  startCheckersWith(undefined)
  const own = METHODS.map((method) => [method, checkers![method]!] as const)
  const atPlaces = checkers!["getSymbolAtPosition"]!
  restore = () => [...own, ["getSymbolAtPosition", atPlaces] as const].forEach(([method, answer]) => (checkers![method] = answer))
  checkers!["getSymbolAtPosition"] = function (this: unknown, file, places) {
    const given = atPlaces.call(this, file, places) as readonly unknown[]
    return isShort && given.length > 1 ? given.slice(0, 1) : given
  }
  for (const [method, answer] of own) {
    checkers![method] = function (this: unknown, at, ...rest) {
      const isSilent = (node: Node): boolean => {
        const file = node.getSourceFile().fileName
        if (!file.startsWith(root)) return false
        const key = `${method} ${file.slice(root.length)} ${node.pos}-${node.end} ${node.kind}`
        asked.add(key)
        return key === silent
      }
      const given = answer.call(this, at, ...rest)
      if (Array.isArray(at) && isShort && at.length > 1) return (given as readonly unknown[]).slice(0, 1)
      if (Array.isArray(at)) return (given as readonly unknown[]).map((one, i) => (isSilent((at as readonly Node[])[i]!) ? undefined : one))
      return isSilent(at as Node) ? undefined : given
    }
  }
}, 60_000)
afterAll(() => {
  restore()
  closeKeptChecker()
  rmSync(root, { recursive: true })
})

it.each(Object.entries(PROGRAMS))("%s", async (name, files) => {
  const dir = write(name, files)
  const extract = async (without?: string) => {
    silent = without
    const { program, outcomes } = await onKeptChecker(() => extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir }))
    return { status: new Map(outcomes.map(({ decl, status }) => [decl as string, status])), assumed: new Set<string>(program.modules.flatMap(({ assumptions }) => assumptions.filter(({ span }) => !outcomes.some((one) => one.status === "refused" && one.span !== undefined && one.span.file === span.file && one.span.start <= span.start && span.end <= one.span.end)).map(({ id }) => id))) }
  }
  asked = new Set()
  const base = await extract()
  const nodes = [...asked]
  expect(nodes.length).toBeGreaterThan(15)
  const wrong: string[] = []
  for (const node of nodes) {
    const { status, assumed } = await extract(node)
    for (const [decl, now] of status) if (now === "extracted" && base.status.get(decl) !== "extracted") wrong.push(`${node}: accepts ${decl}`)
    const isRefused = [...status].some(([decl, now]) => now === "refused" && base.status.get(decl) !== "refused")
    if (!isRefused) for (const id of base.assumed) if (!assumed.has(id)) wrong.push(`${node}: ${id} is gone`)
  }
  expect(wrong).toEqual([])
}, 120_000)

// The scan for values of type `any` asks for many nodes at once (T-P6-829): a node that gets no place in the answer is not one with a harmless type.
// So it is with a symbol: what runs before its value is there is found by the symbols of all names of a file.
it("an answer for fewer nodes than were asked hides no value of type `any` and no early call", async () => {
  const dir = write("short", { "input.ts": "export const read = (text: string): unknown => JSON.parse(text)\nexport const early = (): number => late\nexport const now = early()\nconst late = 1" })
  const found = async (short: boolean): Promise<readonly string[]> => {
    isShort = short
    try {
      const { program, outcomes } = await onKeptChecker(() => extractProgram(join(dir, "tsconfig.json"), { repoRoot: dir }))
      return [...program.modules.flatMap(({ assumptions }) => assumptions.map(({ id, span }) => `${id} at ${span.start}`)), ...outcomes.map(({ decl, status }) => `${decl}: ${status}`)].sort()
    } finally {
      isShort = false
    }
  }
  const whole = await found(false)
  expect(whole.filter((one) => one.startsWith("a:trust-"))).not.toEqual([])
  expect(await found(true)).toEqual(whole)
}, 60_000)

// What an import leads to decides whether Node loads the same file (T-P6-860); the symbols at places, whether a package means the same without the project.
it("an answer for fewer imports or fewer places than were asked leaves none without its file", () => {
  const text = 'import { a } from "./a.js"\nimport { b } from "./b.js"\nexport const c = a + b'
  const dir = write("short imports", { "input.ts": text, "a.ts": "export const a = 1", "b.ts": "export const b = 2" })
  const input = join(dir, "input.ts")
  const found = (short: boolean) => {
    isShort = short
    try {
      return withApi(dir, (session) => {
        const { adapter, importTargets, symbolsAtPlaces } = session.openProject(join(dir, "tsconfig.json"))!
        return [importTargets(input)!.map(({ target }) => target), symbolsAtPlaces(input, ['"./a', '"./b'].map((name) => text.indexOf(name)))!.map((symbol) => symbol && adapter.declarationPaths(symbol))]
      })
    } finally {
      isShort = false
    }
  }
  const files = [join(dir, "a.ts"), join(dir, "b.ts")]
  expect(found(false)).toEqual([files, files.map((file) => [file])])
  expect(found(true)).toEqual(found(false))
}, 60_000)
