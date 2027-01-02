import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"
import { describe, expect, it } from "vitest"

import { resolveOrigin } from "../src/origin.ts"
import { withProject } from "../src/project.ts"
import { SyntaxKind, type Node, type SourceFile } from "../src/tsapi.ts"
import { programConfig } from "./support/program-config.ts"

/** T-P2-144: front's `src` keeps no memo that outlives one extraction. A module-level memo is filled by the first
 * extraction of a process, so under vitest's `isolate: false` its code ran only in whichever test came first in file
 * order: Stryker's per-test coverage (the test filter of a mutant) then depended on the file order, and the memo kept
 * answering for files that had changed. */

const SRC = fileURLToPath(new URL("../src/", import.meta.url))

function findIdentifier(sourceFile: SourceFile, text: string): Node {
  let result: Node | undefined
  sourceFile.forEachChild(function visit(node) {
    if (result !== undefined) return
    if (node.kind === SyntaxKind.Identifier && node.getText(sourceFile) === text) {
      result = node
      return
    }
    node.forEachChild(visit)
  })
  if (result === undefined) throw new Error(`identifier not found: ${text}`)
  return result
}

function writePackage(root: string, name: string): void {
  writeFileSync(path.join(root, "node_modules", "probe-lib", "package.json"), JSON.stringify({ name, version: "1.0.0", types: "index.d.ts" }))
}

function originOfProbe(root: string): unknown {
  return withProject({ repoRoot: root, tsconfig: "tsconfig.json" }, ({ adapter, program, sourceFiles, errors }) => {
    expect(errors).toEqual([])
    const input = sourceFiles.find(({ fileName }) => fileName.endsWith("/input.ts"))!
    return resolveOrigin(adapter, program, findIdentifier(input, "probe"))
  })
}

describe("front src memos are scoped to one extraction (T-P2-144)", () => {
  it("each extraction reads the package.json of a library origin again, so a renamed package is seen", () => {
    const root = mkdtempSync(path.join(tmpdir(), "tsl-src-memo-"))
    try {
      mkdirSync(path.join(root, "node_modules", "probe-lib"), { recursive: true })
      writeFileSync(path.join(root, "node_modules", "probe-lib", "index.d.ts"), "export declare function probe(): number\n")
      writeFileSync(path.join(root, "input.ts"), 'import { probe } from "probe-lib"\nexport const value: number = probe()\n')
      writeFileSync(
        path.join(root, "tsconfig.json"),
        programConfig({ compilerOptions: { strict: true, noEmit: true, module: "nodenext", moduleResolution: "nodenext", target: "es2022", types: [] }, files: ["input.ts"] }),
      )

      writePackage(root, "probe-lib")
      expect(originOfProbe(root)).toEqual({ k: "package", pkg: "probe-lib", module: "probe-lib", export: "probe" })

      // Same directory, same process, a new extraction: a module-level memo answered "probe-lib" here.
      writePackage(root, "@renamed/probe-lib")
      expect(originOfProbe(root)).toEqual({ k: "package", pkg: "@renamed/probe-lib", module: "@renamed/probe-lib", export: "probe" })
    } finally {
      rmSync(root, { recursive: true, force: true })
    }
  }, 120_000)

  /** Module-level state of `packages/front/src` that is not keyed by a per-extraction object (a `WeakMap` keyed by a
   * program, checker adapter, lowering context or node is): a top-level `let`, or a top-level `Map`/`Set`/array
   * created empty and not typed read-only. Each allowed entry is order-independent for the reason given; anything
   * else is a memo that outlives an extraction and must be scoped to one (the audit of T-P2-144's instruction 2).
   * Under Stryker the scanned files are its instrumented copies, which Babel reprints with a `;` after each statement:
   * the patterns accept one. */
  const ALLOWED: Readonly<Record<string, string>> = {
    "adapters/effect-release.ts found": "what the files of an installed package are, by its folder: they are read once in a process (T-P6-804), and no extraction changes them",
    "lower/loads-the-project.ts SAID": "what the words of a file say, by its path and with the text that was read (T-P6-847): each extraction reads the text again and compares it, so another text is another question (cycle-outside.test.ts)",
    "node-reads.ts answers": "what Node says of a project, by a hash of all that the answer is made from (T-P6-860): a change of it is another question (node-reads-once.test.ts)",
    "node-reads.ts reader": "the thread that is asked whether Node reads the files of a project (T-P6-871): no answer depends on an earlier question (node-reads-kept.test.ts)",
    "trust.ts assumptionCounter": "reset at the start of every extraction (resetTrustAssumptionIds); no branch reads its history",
    "specs.ts liveSpecDirs": "filled and emptied within one spec pass (createSpecDir / removeSpecDir)",
    "specs.ts signalHolds": "a hold count released at the end of every spec pass",
    "specs.ts signalCleanupInstalled": "set and cleared within one spec pass (holdSignalCleanup / releaseSignalCleanup)",
    "tsapi.ts nativeReadProbe": "a test seam, undefined in production",
    "tsapi.ts checkerStart": "a test seam, undefined in production (T-P6-383)",
    "tsapi.ts panics": "read only as a difference around one query (certain)",
    "tsapi.ts lastPanicQuery": "written by the panic it names, read by the same query",
    "tsapi.ts infinitePanics": "read only as a difference around one query (certain)",
    "tsapi.ts echoes": "only makes the text of each question new; no result depends on the number (assertStillRuns)",
  }

  function moduleState(): string[] {
    const files: string[] = []
    const walk = (relative: string): void => {
      for (const name of readdirSync(path.join(SRC, relative))) {
        const child = relative === "" ? name : `${relative}/${name}`
        if (statSync(path.join(SRC, child)).isDirectory()) walk(child)
        else if (name.endsWith(".ts") && !name.endsWith(".d.ts")) files.push(child)
      }
    }
    walk("")
    const found: string[] = []
    for (const file of files.sort()) {
      for (const line of readFileSync(path.join(SRC, file), "utf8").split("\n")) {
        const binding = /^(?:export )?let ([A-Za-z_$][\w$]*)/.exec(line) ?? /^(?:export )?const ([A-Za-z_$][\w$]*)(?:: (?!Readonly)[^=]+)? = (?:new (?:Map|Set)(?:<.*>)?\(\)|\[\]);?\s*$/.exec(line)
        if (binding !== null) found.push(`${file} ${binding[1]}`)
      }
    }
    return found
  }

  it("no other module-level memo in packages/front/src outlives an extraction", () => {
    const found = moduleState()
    expect(found.filter((entry) => !(entry in ALLOWED))).toEqual([])
    // A stale allowance hides nothing but must not linger: every allowed entry still exists.
    expect(Object.keys(ALLOWED).filter((entry) => !found.includes(entry))).toEqual([])
  })
})
