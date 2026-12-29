import { readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import type { TsirModule } from "@ts-lean/tsir"
import { RECORDED_DIR, REPO, decodeRecording, exists, unpackRecording } from "./recorded-program.ts"

export interface RecordedProgram {
  readonly tsconfig: string
  readonly modules: readonly TsirModule[]
}

/** The programs of the recordings, by the tsconfig: those of files in the repository. `share`: one of so many parts of them. */
export function* recordedPrograms(share: { readonly number: number; readonly of: number } = { number: 1, of: 1 }): Generator<RecordedProgram> {
  const dir = join(REPO, RECORDED_DIR)
  for (const [i, file] of readdirSync(dir).filter((name) => name.endsWith(".gz")).sort().entries()) {
    if (i % share.of !== share.number - 1) continue
    const { request, recording } = decodeRecording(unpackRecording(readFileSync(join(dir, file))))
    if ("result" in recording && recording.result.program.modules.some((m) => exists(join(REPO, m.path)))) yield { tsconfig: request.tsconfig, modules: recording.result.program.modules }
  }
}
