import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"

import { runCommand } from "../../../../tests/support/run-command.mjs"
import { withProject } from "../../src/project.ts"
import { programConfig } from "./program-config.ts"
import { WrittenFiles } from "./written-files.ts"

const TSC = fileURLToPath(new URL("../../../../node_modules/typescript/bin/tsc", import.meta.url))

/** The files of many small programs in one folder, for a test that asks the front end and the compiler about all of them at once. Made where a `WrittenFiles` is made. */
export class Programs {
  readonly #files: WrittenFiles
  constructor(name: string) {
    this.#files = new WrittenFiles(name)
  }
  /** Below this folder stand the files that the compiler wrote, each with the path of its source. */
  get out(): string {
    return join(this.#files.root, "out")
  }
  write(name: string, text: string): void {
    this.#files.write(name, text)
  }
  /** From here on the project has these files, and no other: what an earlier row left is not in it. */
  choose(names: Iterable<string>, options: object): void {
    this.write("tsconfig.json", programConfig({ compilerOptions: { ...options, rootDir: ".", outDir: "out" }, files: [...names] }))
  }
  /** What the front end refuses in the chosen files. */
  refusals(): ReadonlyArray<{ readonly file: string; readonly code: string }> {
    return withProject({ repoRoot: this.#files.root, tsconfig: "tsconfig.json" }, ({ errors }) => errors.map(({ code, span }) => ({ file: span.file, code })))
  }
  /** The files that the compiler writes for the chosen ones now, by their path in `out`. One that an earlier row left there is not among them. */
  compile(): readonly string[] {
    return [...runCommand(process.execPath, [TSC, "-p", this.#files.root, "--listEmittedFiles"]).stdout.matchAll(/^TSFILE: (.*?)\r?$/gm)].map(([, file]) => file!.slice(file!.lastIndexOf("/out/") + "/out/".length))
  }
  /** The text of a file that the compiler wrote. */
  compiled(name: string): string {
    return readFileSync(join(this.out, name), "utf8")
  }
}

/** Programs of one file each, `p<index>.ts`. */
export class NumberedPrograms extends Programs {
  /** `choose`, by the numbers of the programs. */
  take(indices: Iterable<number>, options: object): void {
    this.choose(Array.from(indices, (index) => `p${index}.ts`), options)
  }
  /** The codes of the taken programs that the front end refuses. */
  codes(): ReadonlyMap<number, string> {
    return new Map(this.refusals().map(({ file, code }) => [Number(/^p(\d+)\.ts$/.exec(file)![1]), code]))
  }
  /** The JavaScript of each taken program, written by the compiler now. What a program imports is written too, and is none of them. */
  texts(): ReadonlyMap<number, string> {
    return new Map(this.compile().flatMap((name) => (/^p\d+\.js$/.test(name) ? [[Number(name.slice(1, -3)), this.compiled(name)] as const] : [])))
  }
}
