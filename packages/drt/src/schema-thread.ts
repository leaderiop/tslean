import { readlinkSync } from "node:fs"
import { parentPort, workerData } from "node:worker_threads"
import { toJson, typeTable, valueCodec } from "@ts-lean/tsir"
import { inSchemaDomain, isSchema, sampleSchema } from "./schema-draw.ts"
import type { AnySchema } from "./schema-draw.ts"
import type { SchemaAnswer, SchemaQuestion } from "./schema.ts"

/* The thread in which the module of a schema runs (T-P6-868). `SchemaModules` of schema.ts starts it, and nothing else imports this file: it has the
 * built-ins as that module leaves them. What it answers is a text or a boolean, which the thread of ts-lean checks as it does everything that comes from outside. */

const port = parentPort!
const post = port.postMessage.bind(port) as (answer: SchemaAnswer) => void
const textOf = JSON.stringify
const messageOf = (failure: unknown): string => {
  try {
    return failure instanceof Error ? failure.message : String(failure)
  } catch {
    return "a value that has no text"
  }
}

/** The system's number of this thread, by which the other side reads its processor time; 0: the system has none. */
function numberOfThread(): number {
  try {
    return Number(readlinkSync("/proc/thread-self").split("/").pop())
  } catch {
    return 0
  }
}
post({ thread: numberOfThread() })

let exported: Readonly<Record<string, unknown>> | undefined
try {
  // Nobody listens to the port yet: a module that waits for what never comes ends the thread, and its end is the answer.
  exported = (await import((workerData as { readonly moduleUrl: string }).moduleUrl)) as Record<string, unknown>
} catch (failure) {
  post({ loaded: false, why: messageOf(failure) })
}

/** One answer for each part of the question, sent as soon as it is there: the limit is one of a part. */
function answer(question: SchemaQuestion): void {
  const { id } = question
  const found = exported![question.name]
  if (question.ask === "is a schema") return post({ id, answer: isSchema(found) })
  const schema = found as AnySchema
  if (question.ask === "accepts") {
    for (const value of question.values) post({ id, answer: inSchemaDomain(schema, value) })
    return
  }
  const codec = valueCodec(typeTable(question.decls))
  for (const seed of question.seeds) {
    const encoded = codec.encodeAt(sampleSchema(schema, { seed, count: 1 })[0], question.type)
    post({ id, answer: textOf(encoded.ok ? { value: toJson(encoded.value) } : { path: encoded.path, reason: encoded.reason }) })
  }
}

if (exported !== undefined) {
  port.on("message", (question: SchemaQuestion) => {
    try {
      answer(question)
    } catch (failure) {
      post({ id: question.id, why: messageOf(failure) })
    }
  })
  post({ loaded: true })
}
