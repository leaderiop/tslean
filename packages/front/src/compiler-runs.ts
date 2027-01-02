/**
 * Every run of the compiler on a project of the user (T-P6-867).
 *
 * The compiler does what the tsconfig of the project says, whatever it is started for: with `generateTrace` it writes a folder into the project also when it is only asked for
 * its type errors. So nobody else starts it. Who needs it says what for, and gets the command, in which each option of the project that is not about that is taken away
 * (`null`), by the table of `compiler-options.ts`, where every option has its place. `tests/compiler-runs.test.ts` finds a run that goes around this.
 *
 * The module does not load the compiler's API: `node-reads-child.ts` is a program of its own and starts for every project.
 */
import { join, parse, resolve } from "node:path"
import { type InJavaScript, optionsThatAre } from "./compiler-options.ts"
import { compilerProgram } from "./tsapi/compiler-program.ts"

/** The form of JavaScript that the caller needs instead of the project's own, by the names of the options. */
export type JavaScriptForm = Readonly<Record<string, string | boolean>>

/** CommonJS that this Node runs, whatever the project is written for. */
export const AS_COMMONJS: JavaScriptForm = { module: "commonjs", moduleResolution: "bundler", rewriteRelativeImportExtensions: true, target: "es2024" }

export type CompilerRun =
  | { readonly for: "version" }
  /** The options and the files of the project, as JSON. */
  | { readonly for: "config"; readonly tsconfig: string }
  /** What it says of the types. No file is written. */
  | { readonly for: "errors"; readonly tsconfig: string }
  /** JavaScript that is parsed and never run, with its map in it. `keepsJsx`: the project leaves JSX for a bundler, and it is written as calls. */
  | { readonly for: "parser"; readonly tsconfig: string; readonly out: string; readonly keepsJsx: boolean }
  /** JavaScript that runs. */
  | {
      readonly for: "node"
      readonly tsconfig: string
      readonly out: string
      readonly form: JavaScriptForm
      /** Of a compiler that is not ours: the options that the project sets, as that compiler says them. It writes nothing when it is given one that it does not know. */
      readonly set?: Iterable<string>
      /** Only the names of the files of the program. */
      readonly listsFiles?: true
    }

const taken = (kinds: readonly InJavaScript[], set?: Iterable<string>): Readonly<Record<string, null>> => {
  const known = set === undefined ? undefined : new Set(set)
  return Object.fromEntries(optionsThatAre(kinds).filter((name) => known?.has(name) !== false).map((name) => [name, null]))
}
/** Where the JavaScript goes: each file to its whole path below `out`, so none lands beside its source, also of a program with files outside of its own folder. */
const below = (tsconfig: string, out: string): Readonly<Record<string, string>> => ({ rootDir: parse(resolve(tsconfig)).root, outDir: out })
/** Where a run has written what `path` is compiled to, a folder or a file with the ending of its output. */
export const writtenTo = (out: string, path: string): string => join(out, path.slice(parse(path).root.length))

const flags = (options: Readonly<Record<string, string | boolean | null>>): readonly string[] => Object.entries(options).flatMap(([name, value]) => [`--${name}`, String(value)])

function argumentsOf(run: CompilerRun): readonly string[] {
  switch (run.for) {
    case "version": return ["--version"]
    case "config": return ["--showConfig", "-p", run.tsconfig]
    case "errors": return ["-p", run.tsconfig, ...flags({ ...taken(["always written"]), noEmit: true, pretty: false })]
    // No type decides what Node makes of the text, so nothing is checked and no library is read.
    case "parser": return ["-p", run.tsconfig, ...flags({
      ...taken(["always written", "left out", "names of types"]),
      noEmit: false, noCheck: true, noLib: true, inlineSourceMap: true, pretty: false, ...below(run.tsconfig, run.out),
      // `force` puts an `export {}` into JavaScript that is CommonJS by hand.
      moduleDetection: "auto",
      ...(run.keepsJsx ? { jsx: "react" } : {}),
    })]
    case "node": return ["-p", run.tsconfig, ...flags({
      ...taken(["always written", "left out"], run.set),
      noEmit: false, pretty: false, ...below(run.tsconfig, run.out),
      // The program is type-valid: it was extracted.
      ...(run.set === undefined ? { noCheck: true } : {}),
      ...run.form,
    }), ...(run.listsFiles === true ? ["--listFilesOnly"] : [])]
  }
}

/** The command of a run, and its arguments. `compiler`: another one than ours ({@link compilerOf}). */
export const compilerRun = (run: CompilerRun, compiler: string = compilerProgram()): { readonly program: string; readonly args: readonly string[] } => ({ program: compiler, args: argumentsOf(run) })

/** The compiler that a project has in one of these folders, the nearest first; `undefined`: none, and ours is taken. */
export const compilerOf = (folders: readonly string[], isThere: (path: string) => boolean): string | undefined => folders.map((folder) => join(folder, "node_modules/.bin/tsc")).find(isThere)
