/**
 * Does Node read each file of a project (T-P6-860)?
 *
 * Where it does not, it loads nothing of the file, and no result about the file is about a program. TypeScript does not always say so: a comment can silence its error
 * (`// @ts-ignore` over a `break` outside a loop, an invalid regular expression, a `super()` in a function), and for a CommonJS file with `const module = …` it has none. A list
 * of such cases grows old, and Node's own parser decides, so that one is asked about every file: with the JavaScript that the compiler writes for the options of the
 * project, in the form in which Node loads the file (the body of a function for CommonJS, a module else), without running it. JavaScript of the project can also be given to
 * Node itself, so there the file is asked about too.
 *
 * A process that opens many projects asks one reader about all of them (`readsAll`), a thread of its own that stays (T-P6-871). Only its "every file is read" counts.
 * All else, a file that is not read above all, is asked of a Node that is started for it, and that one's answer or error is the answer.
 *
 * It is asked last: what our own reading refuses (`node-syntax.ts`) says more, and holds for the oldest Node that ts-lean supports. This Node can be a newer one and read more.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { fileURLToPath } from "node:url"
import { MessageChannel, Worker, isMainThread, receiveMessageOnPort } from "node:worker_threads"
import type { MessagePort } from "node:worker_threads"

export interface Question {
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
export function unreadByNode(question: Question, from: string | undefined): ReadonlyArray<Unread> {
  if (question.files.length === 0) return []
  if (from === undefined) return ask(question)
  const key = createHash("sha256").update(JSON.stringify([question, from])).digest("hex")
  const answer = answers.get(key) ?? ask(question)
  answers.set(key, answer)
  return answer
}

const READER = fileURLToPath(new URL("./node-reads-child.ts", import.meta.url))

/** What the kept reader gets from here. */
export interface Kept {
  readonly port: MessagePort
  /** The number of the last question that it has answered, or -1: it has ended. */
  readonly turn: Int32Array
}

/** So long the kept reader has for a question; the compiler in it has half of that. A larger project is asked about once more, and not refused. */
const KEPT_LIMIT_MS = 60_000

/** The reader of this process, started at the first question. Null: it cannot be had, or it once gave no answer. */
let reader: (Kept & { asked: number }) | null | undefined

/** Why a thread, and not this process as it is: Node gives `SourceTextModule`, its parser for an ES module, only with `--experimental-vm-modules`, which a thread can have
 * for itself. Why no process that stays: whoever starts ts-lean would wait for it or find it left over, and a thread ends with its process, however that ends.
 *
 * A thread shares the options of V8 with the process, and some of them change what is read (`--js-defer-import-eval`). Those that NODE_OPTIONS may hold do not, but for the folder of
 * the data about characters, of which nobody has shown that. Where ts-lean is a thread itself, it does not see the options of the process. Of the options of Node the reader has its own, and none that this process loads a file with. */
function startReader(): Kept | null {
  const { execArgv, allowedNodeEnvironmentFlags } = process as unknown as { readonly execArgv: readonly string[]; readonly allowedNodeEnvironmentFlags: ReadonlySet<string> }
  const isOfV8 = (option: string): boolean => option.startsWith("-") && !allowedNodeEnvironmentFlags.has(option)
  if (!isMainThread || execArgv.some(isOfV8) || /(?:^|\s)"?--icu[-_]data[-_]dir/.test([...execArgv, process.env.NODE_OPTIONS].join(" "))) return null
  const { port1: port, port2 } = new MessageChannel()
  const turn = new Int32Array(new SharedArrayBuffer(4))
  const thread = new Worker(READER, {
    workerData: { port: port2, turn } satisfies Kept,
    transferList: [port2],
    execArgv: ["--no-warnings", "--experimental-strip-types", "--experimental-vm-modules"],
    env: { ...process.env, NODE_OPTIONS: "" },
    stdout: true,
    stderr: true,
    // The stack of a process, and of a thread four times as much, decides how deep a text can be nested. Node keeps 192 KiB of this for itself: 984 KiB are left, as in a process.
    resourceLimits: { stackSizeMb: 1176 / 1024 },
  })
  // It is told by `turn`. Without a listener the error would end this process.
  thread.on("error", () => {})
  thread.unref()
  return { port, turn }
}

/** Whether the kept reader says that Node reads every file. False: it does not, or there is no answer. */
function readsAll(question: Question): boolean {
  if (reader === undefined) {
    reader = null
    try {
      const started = startReader()
      if (started !== null) reader = { ...started, asked: 0 }
    } catch {
      // This process may start programs and no threads (`--permission`).
    }
  }
  if (reader === null) return false
  const { port, turn } = reader
  const asked = ++reader.asked
  port.postMessage({ asked, question })
  Atomics.wait(turn, 0, asked - 1, KEPT_LIMIT_MS)
  const answer = receiveMessageOnPort(port)?.message as { readonly asked?: unknown; readonly isRead?: unknown } | null | undefined
  if (answer?.asked === asked && typeof answer.isRead === "boolean") return answer.isRead
  // It is not asked again: what it says later would be about this question. It ends by itself when its port is closed.
  port.close()
  reader = null
  return false
}

function ask(question: Question): ReadonlyArray<Unread> {
  if (readsAll(question)) return []
  const { error, status, stdout, stderr } = spawnSync(process.execPath, ["--no-warnings", "--experimental-strip-types", "--experimental-vm-modules", READER], {
    input: JSON.stringify(question),
    encoding: "utf8",
    maxBuffer: 2 ** 28,
    // Options for the program that runs ts-lean are not for this one: they can load a file first, which can write to the output.
    env: { ...process.env, NODE_OPTIONS: "" },
  })
  if (error !== undefined) throw error
  if (status !== 0) throw new Error(`Node could not be asked whether it reads the files of the project.\n${stderr}`)
  return JSON.parse(stdout) as ReadonlyArray<Unread>
}
