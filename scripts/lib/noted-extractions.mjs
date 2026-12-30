/**
 * The extractions a test asks for, noted while its inputs are measured (T-P6-520). After a change of the front end alone they can be asked again, and
 * when each gives what it gave before, the test has seen nothing of the change.
 *
 * `noteInto(folder)` is an option of Node: with it `extraction-recorder.mjs` is loaded before the program, in each thread and each Node program that is started, and
 * puts a function where `packages/front/src/extract.ts` looks for one. Each thread writes one file, a line of JSON at once for each event:
 *
 *   { serves: true }                          this is the process of `test-record-run.mjs`, in which vitest reads the modules for its workers, processes of their own (T-P6-564)
 *   { loaded: true }                          the front end was loaded
 *   { ask: n }                                request n starts
 *   { answer: n, ms, request, name, hash }    it ended, and can be asked again: `name` is the hash of all it reads, `hash` that of all it gave
 *   { answer: n, ms, none }                   it ended, and cannot: why
 *
 * An `ask` without its `answer` is a request that was interrupted. Nothing is written later than it happens, so a killed process hides nothing.
 *
 * This file reads the notes and imports nothing of our packages, so what only measures a test does not have the front end on its list (T-P6-720). What makes the notes is
 * `extraction-recorder.mjs`, and what asks a noted request again `asked-again.mjs`.
 */
import { readdirSync, readFileSync } from "node:fs"
import path from "node:path"

/** By its path and not by an import: only the program that is noted loads it. */
export const noteInto = (folder) => `--import=${new URL("extraction-recorder.mjs", import.meta.url).href}?into=${encodeURIComponent(folder)}`

/** The events of a file. Its last line is whole when it has its end: a process can be killed while it writes. */
function eventsOf(text) {
  const lines = text.split("\n")
  const events = lines.slice(0, -1).map((line) => JSON.parse(line))
  return lines.at(-1) === "" ? events : [...events, { broken: true }]
}

/** What the threads of a run wrote into `folder`, by the number of the process. */
export function readNotes(folder) {
  const notes = new Map()
  for (const name of readdirSync(folder).sort()) {
    const pid = name.split("-")[0]
    notes.set(pid, [...(notes.get(pid) ?? []), eventsOf(readFileSync(path.join(folder, name), "utf8"))])
  }
  return notes
}

/**
 * What a record keeps of the notes: null when the run did not load the front end, `{ none }` with the reason why its extractions cannot stand for it, or
 * `{ ms, requests }`, each request once. `loading` are the processes that opened the front end, from the tracer; `ms` is how long the run took.
 */
export function askedOf(notes, loading, ms) {
  if (loading.size === 0) return null
  const none = (reason) => ({ none: reason })
  const says = (pid, what) => notes.get(pid)?.some((thread) => thread.some((event) => event[what]))
  // What the process of vitest read is for a worker, so one of them has to have loaded it. That process itself is held to nothing: what it extracts, it notes.
  const loaded = [...notes.keys()].some((pid) => says(pid, "loaded"))
  for (const pid of loading) if (!says(pid, "loaded") && !(loaded && says(pid, "serves"))) return none("a process opened the front end and made no notes")
  const requests = new Map()
  let took = 0
  for (const thread of [...notes.values()].flat()) {
    if (thread.some((event) => event.broken)) return none("a process was ended while it wrote a note")
    if (twice(thread.map((event) => event.ask))) return none("two extractions have one number")
    const answers = new Map(thread.filter((event) => event.answer !== undefined).map((event) => [event.answer, event]))
    for (const { ask } of thread.filter((event) => event.ask !== undefined)) {
      const answer = answers.get(ask)
      if (answer === undefined) return none("an extraction was interrupted")
      if (answer.none !== undefined) return none(answer.none)
      const { name, hash, request } = answer
      if ((requests.get(name)?.hash ?? hash) !== hash) return none("one program was extracted twice with different results")
      took += answer.ms
      requests.set(name, { name, hash, ms: answer.ms, request })
    }
  }
  // Then the run itself costs no more.
  if (!(took * 2 < ms)) return none("the extractions are most of the run")
  return { ms: took, requests: [...requests.values()].sort((a, b) => (a.name < b.name ? -1 : 1)) }
}

const twice = (numbers) => {
  const asked = numbers.filter((number) => number !== undefined)
  return new Set(asked).size < asked.length
}
