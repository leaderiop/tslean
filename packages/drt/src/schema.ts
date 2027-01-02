import * as fc from "fast-check"
import { pathToFileURL } from "node:url"
import { MessageChannel, Worker, receiveMessageOnPort } from "node:worker_threads"
import type { MessagePort } from "node:worker_threads"
import type { EncodeResult, TsirType, ValueCodec } from "@ts-lean/tsir"
import { arbitraryFor, type ArbitraryOptions } from "./arbitrary.ts"
import { withoutNodeOptions, workerFlags } from "./clean-start.ts"
import { stopBusy, threadNow } from "./left-threads.ts"

/** Effect Schema as input domains (T-P5-07, EL-COMP-011 §6, ADR-EL-014).
 *
 * A verified function whose parameter is declared with a schema's decoded type
 * (`typeof S.Type`: what `Schema.decodeUnknown…(S)` hands its caller; the front
 * end finds them, `schemaInputDomains` in `packages/front/src/adapters/effect.ts`)
 * has a narrower input domain than its TSIR type: the type mapper keeps the
 * shape and drops the schema's checks (a `Schema.isPattern`, a brand, a bound).
 * Here DRT draws that parameter from the SCHEMA, and the input-domain
 * assumption is recorded as discharged by validation when every drawn value
 * passes the schema's own validator (`Schema.is`).
 *
 * A schema is code of the program: its module runs, and its checks run at every value. What they change or end must not reach the
 * comparison and the report, so each such module has a thread of its own (T-P6-868, `schema-thread.ts`), and this module, which runs in the
 * thread of ts-lean, loads neither it nor Effect.
 *
 * A draw is in two steps, since a thread answers later and fast-check does not wait: `schemaArbitrary` draws a 31-bit seed from fast-check's
 * own seeded stream ({@link SchemaDraw}), and `drawnFrom` asks the thread for the first value that Effect samples for it. So a DRT run
 * stays reproducible by its one fast-check seed. It does NOT shrink: a shrunk seed is an unrelated value, not a smaller one (Effect's
 * shrinker lives inside `checkEffect`, which DRT does not use), so a counterexample is reported as drawn. */

/** What the thread of a schema's module begins with. It takes the port and the number out before that module runs. */
export interface SchemaThreadData {
  readonly moduleUrl: string
  /** Where it is asked and answers. */
  readonly port: MessagePort
  /** Grows with every question: what the thread sleeps on. */
  readonly turn: Int32Array
}
/** What is asked of the thread of a schema's module. Every question has as many answers as it has parts, or one reason why not. */
export type SchemaQuestion = { readonly id: number; readonly name: string } & (
  | { readonly ask: "is a schema" }
  | { readonly ask: "accepts"; readonly values: readonly unknown[] }
  | { readonly ask: "draw"; readonly seeds: readonly number[] }
)
export type SchemaAnswer =
  | { readonly thread: number }
  | { readonly loaded: true }
  | { readonly loaded: false; readonly why: string }
  | { readonly id: number; readonly part: number; readonly answer: unknown }
  | { readonly id: number; readonly why: string }

/** A schema that the harness can draw from, in the thread of its module. */
export interface InputSchema {
  /** The value of each seed, encoded at `type`; one that has no encoding there says why. */
  draw(seeds: readonly number[], type: TsirType, codec: ValueCodec): Promise<readonly EncodeResult[]>
  /** Whether the schema's own validator takes each value, checks and brands included (`Schema.is`). */
  accepts(values: readonly unknown[]): Promise<readonly boolean[]>
}

/** The module of a schema gave no answer: it does not load, it ended its thread, it never returned, or a check of it threw. */
export class SchemaFailure extends Error {
  constructor(message: string) {
    super(message)
    this.name = "SchemaFailure"
  }
}

/** How long (ms) the module of a schema may work for its load, and its checks for one value: as long as a module of the program for its load. It is processor time of its
 * thread, so a busy machine takes nothing from it. A thread that uses none for as long stands still, and no answer will come. */
export const SCHEMA_LIMIT_MS = 60_000
/** The end of every wait, by the clock, in limits: for a module that works a little now and then, and for a machine that does not run it. */
const LONGEST = 10

interface Waiting {
  readonly parts: number
  readonly answers: unknown[]
  readonly done: (answers: readonly unknown[]) => void
  readonly failed: (why: SchemaFailure) => void
}

const self = process as unknown as { readonly env: Readonly<Record<string, string | undefined>> }

/** The thread of one module. Its questions are answered in the order in which they are asked. */
class SchemaThread {
  private readonly worker: Worker
  /** Ours alone: what the module sends by the port of its thread is read by nobody. */
  private readonly port: MessagePort
  private readonly turn = new Int32Array(new SharedArrayBuffer(4))
  /** Its module has run: from then on the thread works at a question, or sleeps. */
  private loaded = false
  private readonly path: string
  private readonly limitMs: number
  private readonly longestMs: number
  private readonly waiting = new Map<number, Waiting>()
  /** The system's number of the thread, once it has said it; 0: the system has none. */
  private thread: number | undefined
  private asked = 0
  private timer: ReturnType<typeof setTimeout> | undefined
  /** Why it answers no more. */
  private over: SchemaFailure | null = null

  constructor(path: string, limitMs: number, longestMs: number) {
    this.path = path
    this.limitMs = limitMs
    this.longestMs = longestMs
    const { port1, port2 } = new MessageChannel()
    this.port = port1
    this.port.on("message", (answer) => this.take(answer as SchemaAnswer))
    this.port.unref()
    const workerData: SchemaThreadData = { moduleUrl: pathToFileURL(path).href, port: port2, turn: this.turn }
    this.worker = new Worker(new URL("./schema-thread.ts", import.meta.url), { execArgv: workerFlags(), env: withoutNodeOptions(self.env), workerData, transferList: [port2] })
    this.worker.on("error", (failure) => this.ended(`its module failed: ${failure instanceof Error ? failure.message : String(failure)}`))
    this.worker.on("exit", (code) => this.ended(`its module ended its thread before it answered (exit code ${String(code)})`))
    // A thread that nobody asks holds no process.
    this.worker.unref()
  }

  /** The answers to a question of `parts` parts. */
  ask(question: { readonly name: string } & Record<string, unknown>, parts: number): Promise<readonly unknown[]> {
    // Nothing is asked: a declaration without a case, whatever became of the thread.
    if (parts === 0) return Promise.resolve([])
    if (this.over !== null) return Promise.reject(this.over)
    const id = (this.asked += 1)
    return new Promise((done, failed) => {
      try {
        this.port.postMessage({ id, ...question })
      } catch (failure) {
        return failed(new SchemaFailure(`it cannot be asked about a value: ${failure instanceof Error ? failure.message : String(failure)}`))
      }
      this.waiting.set(id, { parts, answers: [], done, failed })
      Atomics.add(this.turn, 0, 1)
      Atomics.notify(this.turn, 0)
      if (this.timer === undefined) this.watch()
    })
  }

  close(): void {
    // It is told to stop once: a second time would make the process wait for it.
    if (this.over !== null) return
    if (this.waiting.size > 0 || !this.loaded) return this.giveUp("was stopped before it answered")
    this.end("its thread was closed")
    this.worker.terminate().catch(() => {})
  }

  /** Waits for the next answer, from now on. */
  private watch(): void {
    clearTimeout(this.timer)
    this.timer = undefined
    if (this.waiting.size === 0) return
    const pause = Math.min(this.limitMs / 10, 1000)
    const used = (): ReturnType<typeof threadNow> => (this.thread === undefined ? null : threadNow(this.thread))
    let first = used()
    let last = first
    let still = 0
    let waited = 0
    let since = performance.now()
    const look = (): void => {
      // This thread may have stood still itself: then an answer can be there that it has not read yet, and the time does not count.
      const passed = Math.min(performance.now() - since, 2 * pause)
      since = performance.now()
      waited += passed
      const now = used()
      first ??= now
      // One that waits for a processor is not one that waits for an answer.
      still = now !== null && !now.ready && now.ms === last?.ms ? still + passed : 0
      last = now
      if (now !== null && now.ms - first!.ms >= this.limitMs) return this.giveUp(`worked for ${this.limitMs} ms without an answer`)
      if (still >= this.limitMs) return this.giveUp(`stood still for ${this.limitMs} ms without an answer`)
      // Where the system does not say what a thread has used, the clock is the only measure.
      const longest = this.thread === 0 ? this.limitMs : this.longestMs
      if (waited >= longest) return this.giveUp(`gave no answer within ${longest} ms`)
      this.timer = setTimeout(look, pause)
    }
    this.timer = setTimeout(look, pause)
  }

  private giveUp(why: string): void {
    this.end(`its module ${why}`)
    stopBusy(this.path, this.worker, "the module of a schema", this.thread)
  }

  /** An answer counts once, and for the part that is asked next. */
  private take(answer: SchemaAnswer): void {
    if (this.over !== null) return
    if ("thread" in answer) this.thread = answer.thread
    else if ("loaded" in answer) {
      if (!answer.loaded) return this.end(`its module does not load: ${answer.why}`)
      this.loaded = true
    } else {
      const { id } = answer
      const of = this.waiting.get(id)
      if (of === undefined) return
      if ("why" in answer) {
        this.waiting.delete(id)
        of.failed(new SchemaFailure(answer.why))
      } else {
        if (answer.part !== of.answers.length) return
        of.answers.push(answer.answer)
        if (of.answers.length === of.parts) {
          this.waiting.delete(id)
          of.done(of.answers)
        }
      }
    }
    this.watch()
  }

  /** The thread is gone. What it had sent before can still be unread. */
  private ended(why: string): void {
    for (let sent = receiveMessageOnPort(this.port); sent !== undefined; sent = receiveMessageOnPort(this.port)) this.take(sent.message as SchemaAnswer)
    this.end(why)
  }

  private end(why: string): void {
    if (this.over !== null) return
    this.over = new SchemaFailure(why)
    clearTimeout(this.timer)
    this.port.close()
    for (const { failed } of this.waiting.values()) failed(this.over)
    this.waiting.clear()
  }
}

/** The modules of the schemas of a run, each in a thread of its own from the first schema that is asked of it until {@link close}. */
export class SchemaModules {
  private readonly threads = new Map<string, SchemaThread>()
  private readonly limitMs: number
  private readonly longestMs: number

  constructor(limitMs: number = SCHEMA_LIMIT_MS, longestMs: number = LONGEST * limitMs) {
    this.limitMs = limitMs
    this.longestMs = longestMs
  }

  /** The schema that a module exports under `name`, by file path; undefined when the export is missing or is not an Effect Schema
   * (`Schema.isSchema`). Throws a {@link SchemaFailure} when the module does not say. */
  async load(modulePath: string, name: string): Promise<InputSchema | undefined> {
    const thread = this.threads.get(modulePath) ?? new SchemaThread(modulePath, this.limitMs, this.longestMs)
    this.threads.set(modulePath, thread)
    const [found] = await thread.ask({ name, ask: "is a schema" }, 1)
    if (found !== true) return undefined
    return {
      draw: async (seeds, type, codec) => (await thread.ask({ name, ask: "draw", seeds }, seeds.length)).map((sent) => encodedOf(sent as Sent, type, codec)),
      accepts: async (values) => (await thread.ask({ name, ask: "accepts", values }, values.length)).map((accepted) => accepted === true),
    }
  }

  close(): void {
    for (const thread of this.threads.values()) thread.close()
    this.threads.clear()
  }
}

/** A drawn value as its thread sends it, or why it cannot be sent. */
type Sent = { readonly value: unknown } | { readonly refused: string }

/** It is encoded here, where the built-ins are those of ts-lean. */
const encodedOf = (sent: Sent, type: TsirType, codec: ValueCodec): EncodeResult =>
  "refused" in sent ? { ok: false, path: "$", reason: sent.refused } : codec.encodeAt(sent.value, type)

/** The largest seed `schemaArbitrary` draws (31 bits: Effect accepts any number; fast-check's integer range is exact). */
export const MAX_SCHEMA_SEED = 0x7fffffff

type LoadedParam = SchemaParam & { readonly schema: InputSchema }

/** An argument that is to be drawn from a schema. */
export class SchemaDraw {
  readonly domain: LoadedParam
  readonly seed: number
  constructor(domain: LoadedParam, seed: number) {
    this.domain = domain
    this.seed = seed
  }
}

/** An argument that was drawn from a schema: the value is in the thread of its module, and here is what it encodes to. */
export class SchemaValue {
  readonly encoded: EncodeResult
  constructor(encoded: EncodeResult) {
    this.encoded = encoded
  }
}

/** A fast-check arbitrary of the schema's decoded type: one seed of Effect per fast-check-drawn number, without shrinking (see the module
 * comment). {@link drawnFrom} makes the value of it. */
export const schemaArbitrary = (domain: LoadedParam): fc.Arbitrary<SchemaDraw> =>
  fc.noShrink(fc.integer({ min: 0, max: MAX_SCHEMA_SEED })).map((seed) => new SchemaDraw(domain, seed))

/** The argument tuples with the value of each {@link SchemaDraw}: one question for each parameter. Throws a {@link SchemaFailure} that names the schema. */
export async function drawnFrom(tuples: readonly (readonly unknown[])[], params: readonly TsirType[], codec: ValueCodec): Promise<unknown[][]> {
  const out = tuples.map((args) => [...args])
  for (const [i, type] of params.entries()) {
    const open = out.flatMap((args) => (args[i] instanceof SchemaDraw ? [{ args, draw: args[i] }] : []))
    if (open.length === 0) continue
    const { schema, schemaId } = open[0]!.draw.domain
    const values = await named(schemaId, schema.draw(open.map(({ draw }) => draw.seed), type, codec))
    open.forEach(({ args }, k) => { args[i] = new SchemaValue(values[k]!) })
  }
  return out
}

/** What a schema answers; a failure names the schema. */
const named = <T>(schemaId: string, answer: Promise<T>): Promise<T> =>
  answer.catch((failure: unknown) => { throw failure instanceof SchemaFailure ? new SchemaFailure(`the schema ${schemaId}: ${failure.message}`) : failure })

/** One parameter's input domain as the front end recorded it (`SchemaInputDomain` of the Effect adapter), with the
 * schema value when the harness could load it. */
export interface SchemaParam {
  readonly param: number
  /** `<module>#<name>` of the schema const. */
  readonly schemaId: string
  /** Undefined: the schema has no runtime value the harness can reach (not exported, or not a schema). */
  readonly schema: InputSchema | undefined
  /** Why nobody can say what the domain is: its module gave no answer. */
  readonly failure?: string
}

/** The argument tuple of a function: each parameter with a loaded schema domain is drawn from its schema
 * (`schemaArbitrary`: a {@link SchemaDraw}, to which {@link drawnFrom} gives the value), every other one from its TSIR type (`arbitraryFor`, T-P4-03). */
export function schemaArgumentsArbitrary(
  params: readonly TsirType[],
  codec: ValueCodec,
  domains: readonly SchemaParam[],
  options: ArbitraryOptions = {},
): fc.Arbitrary<unknown[]> {
  const each = params.map((p, i) => {
    const domain = domains.find((d) => d.param === i)
    return domain?.schema === undefined ? arbitraryFor(p, codec, options) : (schemaArbitrary({ ...domain, schema: domain.schema }) as fc.Arbitrary<unknown>)
  })
  // A left fold, not `fc.tuple(...each)`: no array is spread into a call in a package source (T-CHK-16).
  return each.reduce<fc.Arbitrary<unknown[]>>((tuple, arb) => fc.tuple(tuple, arb).map(([xs, x]) => xs.concat([x])), fc.constant([]))
}

/** What a DRT run measured of one parameter's input domain. It carries no claim level: `judgeInputDomain`
 * (`packages/cli/src/claims.ts`) alone decides what the counts are worth (D-08). */
export interface InputDomainCount {
  /** The function's TSIR id. */
  readonly decl: string
  readonly param: number
  readonly schemaId: string
  /** The schema is exported, so DRT could draw from it. */
  readonly schemaReachable: boolean
  /** The cases whose argument at `param` was checked: 0 when the schema is not reachable. */
  readonly cases: number
  /** The cases whose argument failed the schema's validator. */
  readonly outside: number
}

/** The counts of one parameter's input domain over the arguments a DRT run fed it: every argument at `param` is checked
 * against the schema's validator, when DRT can reach the schema. */
export async function dischargeInputDomain(decl: string, domain: SchemaParam, argumentTuples: readonly (readonly unknown[])[]): Promise<InputDomainCount> {
  const { param, schemaId, schema } = domain
  if (schema === undefined) return { decl, param, schemaId, schemaReachable: false, cases: 0, outside: 0 }
  const outside = (await named(schemaId, schema.accepts(argumentTuples.map((args) => args[param])))).filter((accepted) => !accepted).length
  return { decl, param, schemaId, schemaReachable: true, cases: argumentTuples.length, outside }
}
