import { decodeTsirProgram } from "@ts-lean/tsir"
import type { TsirProgram } from "@ts-lean/tsir"

/** Decode and validate a TSIR program from raw JSON data.
 *
 * Rejects wrong schema versions with a clear message (T-P2-01: "reject other
 * schema versions"). The shape is validated by the Effect Schema codec from
 * `@ts-lean/tsir`. */
export function loadProgram(data: unknown): TsirProgram {
  const program = decodeTsirProgram(data)
  if (program.schemaVersion !== "tsir/0") {
    throw new Error(
      `ts-lean/translate: unsupported TSIR schema version "${program.schemaVersion}" (expected "tsir/0")`,
    )
  }
  return program
}

/** Convenience: load a TSIR program from a JSON string. */
export function loadProgramFromJson(text: string): TsirProgram {
  return loadProgram(JSON.parse(text))
}
