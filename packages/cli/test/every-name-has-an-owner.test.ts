import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { buildSourceMap, translate } from "@ts-lean/translate"
import type { ModuleSourceMap } from "@ts-lean/translate"
import { recordedPrograms } from "../../translate/test/support/recorded-programs.ts"
import { processToolchain, resolveLake } from "../src/lean/index.ts"
import { JUDGE, withCompiledJudge } from "../src/lean/judge.ts"
import { indexMaps, unknownNames } from "../src/pipeline/locate.ts"
import type { SourceIndex } from "../src/pipeline/locate.ts"
import { REPO, removeScratch, runCli, tempDir } from "./support/verify-run.ts"
import type { Report } from "./support/verify-run.ts"
import { jsonFrom } from "../../../tests/support/command-file.ts"
import { sharedLean } from "../../../tests/support/shared-lean.mjs"

await sharedLean("TsLean", "TsLeanCorpus", "TsLeanJudge")

/* T-P6-635: a theorem that rests on a name of no declaration of the program is not PROVEN. So whatever Lean can name in a generated file
 * must have an owner that the source maps know, or a theorem that is right would lose its word. Read here from the text of every recorded
 * program, and from Lean's own list of what it made of two of them. */

removeScratch()
const lean = await withCompiledJudge(processToolchain(resolveLake()), REPO)

/** A declaration of a generated file, and its name with the marks of quotation. */
const DECLARATION = /^\s*(?:@\[[^\]]*\]\s*)*(?:(?:private|protected|noncomputable|nonrec|partial|unsafe|scoped|local)\s+)*(theorem|lemma|def|abbrev|instance|structure|inductive|class|opaque|axiom)\b\s*((?:«[^»]*»|[^\s«:({[])*)/

/** The declarations of a Lean text with their full names, and the line before each. */
function declaredIn(text: string): readonly { readonly kind: string; readonly name: string; readonly before: string }[] {
  const spaces: string[] = []
  const lines = text.split("\n")
  return lines.flatMap((line, i) => {
    const space = /^\s*(namespace|end)\s+(\S+)/.exec(line)
    if (space?.[1] === "namespace") spaces.push(space[2]!)
    else if (space?.[1] === "end") spaces.pop()
    const found = DECLARATION.exec(line)
    return found === null ? [] : [{ kind: found[1]!, name: [...spaces, found[2]!].join("."), before: lines[i - 1] ?? "" }]
  })
}

describe("every name that Lean can give of a generated file", () => {
  it("belongs to a declaration of the program or to what the translator says it made, in the text of every recorded program", { timeout: 600_000 }, () => {
    const lost: string[] = []
    const [programs, names, made] = [new Set<string>(), new Set<string>(), new Set<string>()]
    for (const { tsconfig, modules } of recordedPrograms()) {
      const translation = translate(modules)
      const paths = [...translation.modules.keys()]
      const maps = paths.map((path) => buildSourceMap(translation, path, { refused: [] }))
      const index = indexMaps(maps, new Map([...translation.modules].map(([path, module]) => [path, module.lean])))
      for (const name of maps.flatMap((map) => map.made ?? [])) made.add(name)
      for (const [file, text] of Object.entries(translation.files)) {
        // The programs that are compared with Node are not in the library that a proof imports.
        if (/\/Oracle\.lean$/.test(file)) continue
        for (const { kind, name, before } of declaredIn(text)) {
          names.add(`${tsconfig} ${name}`)
          // What stands for a type that was refused: whatever uses it was refused too, and of a theorem that names it nobody can say what it is about.
          if (kind === "opaque" && /^-- TSL-E50\d: /.test(before)) continue
          if (name.endsWith(".") || unknownNames(index, [name]).length > 0) lost.push(`${tsconfig} ${file}: ${kind} ${name}`)
        }
      }
      programs.add(tsconfig)
    }
    expect(lost).toEqual([])
    // It read them, and met the types that no declaration has.
    expect([programs.size > 400, names.size > 40_000, made.size > 25]).toEqual([true, true, true])
  })

  /** Each constant of the library `root` that was built in `workspace`, by what it is: also what Lean made for itself. */
  function constantsOf(workspace: string, root: string): readonly (readonly [kind: string, name: string])[] {
    const text = `#eval TslInspect.reporting fun report => do
  let root := ${JSON.stringify(root)}.toName
  let env ← TslInspect.libraries #[root]
  for (n, ci) in env.constants.toList do
    if let some i := env.getModuleIdxFor? n then
      if root.isPrefixOf env.header.moduleNames[i.toNat]! then
        report s!"NAME {match ci with | .inductInfo _ => "inductive" | .ctorInfo _ => "constructor" | .recInfo _ => "recursor" | .thmInfo _ => "theorem" | .opaqueInfo _ => "opaque" | _ => "definition"} {n}"
`
    const run = lean.inspect(workspace, { name: "names", file: "Names.lean", text, library: JUDGE })
    expect([run.exit, run.diagnostics, run.loaded], run.lines.join("\n")).toEqual([0, [], true])
    return run.report!.filter((line) => line.startsWith("NAME ")).map((line) => {
      const [, kind, name] = /^NAME (\w+) (.+)$/.exec(line)!
      return [kind!, name!]
    })
  }
  const indexOf = (folder: string): SourceIndex => {
    const below = (at: string): readonly string[] => readdirSync(join(folder, at), { withFileTypes: true }).flatMap((each) => (each.isDirectory() ? (each.name === ".lake" ? [] : below(join(at, each.name))) : [join(at, each.name)]))
    const files = below("").filter((file) => file.endsWith(".sourcemap.json"))
    const maps = files.map((file) => JSON.parse(readFileSync(join(folder, file), "utf8")) as ModuleSourceMap)
    return indexMaps(maps, new Map(maps.map((map, i) => [map.module, files[i]!.replace(/\.sourcemap\.json$/, "").replaceAll(/[\\/]/g, ".")])))
  }
  /** The names nobody knows; and that the list holds the kinds of things that Lean makes, or it says nothing. */
  function unknownIn(constants: ReturnType<typeof constantsOf>, index: SourceIndex): readonly string[] {
    expect([...new Set(constants.map(([kind]) => kind))].toSorted()).toEqual(expect.arrayContaining(["constructor", "definition", "inductive", "recursor", "theorem"]))
    for (const helper of [/\.match_\d+/, /\.casesOn$/, /\.noConfusion$/, /\.injEq$/]) expect(constants.some(([, name]) => helper.test(name)), String(helper)).toBe(true)
    return unknownNames(index, constants.map(([, name]) => name))
  }

  it("the same of what Lean made of the corpus: constructors, recursors, matchers, equations, instances", { timeout: 900_000 }, () => {
    expect(lean.build(REPO, ["TsLeanCorpus"]).exit).toBe(0)
    const constants = constantsOf(REPO, "TsLeanCorpus")
    expect(constants.length).toBeGreaterThan(3000)
    // Private to a module, as Lean makes them for a proof.
    expect(constants.filter(([, name]) => /^_private\..*\.match_\d+\.(?:splitter|eq_\d+)$/.test(name)).length).toBeGreaterThan(5)
    expect(unknownIn(constants, indexOf(join(REPO, "lean")))).toEqual([])
  })

  it("and of a program for which the translator makes types of its own: a theorem about each function is PROVEN", { timeout: 900_000 }, () => {
    const out = tempDir("tsl-owner-")
    const program = "packages/translate/test/fixtures/container-of-a-claimed-record"
    const [workspace, proofs, report] = [join(out, "ws"), join(out, "proofs"), join(out, "r.json")]
    const verify = (...more: readonly string[]) => runCli(["verify", "--project", join(program, "tsconfig.json"), "--workspace", workspace, "--report", report, ...more])
    const first = verify()
    expect(first.code, first.stdout + first.stderr).toBe(0)
    const index = indexOf(workspace)
    const constants = constantsOf(workspace, "TsLeanProject")
    expect(unknownIn(constants, index)).toEqual([])
    expect(constants.filter(([, name]) => index.made.has(name.replaceAll(".", "\0"))).length).toBeGreaterThan(20)

    const about = [...index.byId.values()].filter(({ kind }) => kind !== "type").map((entry) => entry.lean)
    mkdirSync(proofs)
    writeFileSync(join(proofs, "P.lean"), `import TsLeanProject\n${about.map((name, i) => `theorem P.t${i} : @${name} = @${name} := rfl`).join("\n")}\n`)
    const second = verify("--proofs", "P", "--proof-dir", proofs)
    const { theorems } = jsonFrom<Report>(second, report)
    expect(theorems.length).toBe(about.length)
    expect(theorems.filter(({ status }) => status !== "PROVEN"), second.stdout.slice(-2000)).toEqual([])
    expect(second.code).toBe(0)
  })
})
