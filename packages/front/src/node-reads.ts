/**
 * Does Node read each file of a project (T-P6-860)?
 *
 * Where it does not, it loads nothing of the file, and no result about the file is about a program. TypeScript does not always say so: a comment can silence its error
 * (`// @ts-ignore` over a `break` outside a loop, an invalid regular expression, a `super()` in a function), and for a CommonJS file with `const module = …` it has none. A list
 * of such cases grows old, and Node's own parser decides, so that one is asked about every file: with the JavaScript that the compiler writes for the options of the
 * project, in the form in which Node loads the file (the body of a function for CommonJS, a module else), without running it. JavaScript of the project can also be given to
 * Node itself, so there the file is asked about too.
 *
 * It is asked last: what our own reading refuses (`node-syntax.ts`) says more, and holds for the oldest Node that ts-lean supports. This Node can be a newer one and read more.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"

import { compilerProgram } from "./tsapi.ts"

export interface Question {
  /** The program of the compiler. */
  readonly compiler: string
  /** The project, and each one that it references: the compiler writes the files of each with its own options. */
  readonly tsconfigs: ReadonlyArray<string>
  /** `asWritten`: of JavaScript that Node can be given itself, whether it reads that as an ES module. */
  readonly files: ReadonlyArray<{ readonly file: string; readonly isEsModule: boolean; readonly asWritten?: boolean }>
  /** The options leave JSX as it is. */
  readonly keepsJsx: boolean
}

/** A file that Node does not read. `line` and `column` count from 0 and are those of the source; they are absent where Node names no place. */
export interface Unread {
  readonly file: string
  readonly message: string
  /** Of the Node that was asked. */
  readonly version: string
  readonly line?: number
  readonly column?: number
  /** Of the file itself, and not of what the compiler makes of it. */
  readonly isWritten?: true
}

/** The answers of this process, by a hash of the question and of all that its answer is made from: a program that opens a project again asks nothing twice.
 * (Node is asked a moment after the checker has read the files. Who changes one in between gets an answer about the new text.) */
const answers = new Map<string, ReadonlyArray<Unread>>()

/** `from` is all that the JavaScript of the files is made from, besides the question. Undefined: not known, and Node is asked each time. */
export function unreadByNode(question: Omit<Question, "compiler">, from: string | undefined): ReadonlyArray<Unread> {
  if (question.files.length === 0) return []
  if (from === undefined) return ask(question)
  const key = createHash("sha256").update(JSON.stringify([question, from])).digest("hex")
  const answer = answers.get(key) ?? ask(question)
  answers.set(key, answer)
  return answer
}

function ask(question: Omit<Question, "compiler">): ReadonlyArray<Unread> {
  const child = fileURLToPath(new URL("./node-reads-child.ts", import.meta.url))
  const { error, status, stdout, stderr } = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", "--experimental-vm-modules", child], {
    input: JSON.stringify({ ...question, compiler: compilerProgram() } satisfies Question),
    encoding: "utf8",
    maxBuffer: 2 ** 28,
    // Options for the program that runs ts-lean are not for this one: they can load a file first, which can write to the output.
    env: { ...process.env, NODE_OPTIONS: "" },
  })
  if (error !== undefined) throw error
  if (status !== 0) throw new Error(`Node could not be asked whether it reads the files of the project.\n${stderr}`)
  return JSON.parse(stdout) as ReadonlyArray<Unread>
}
