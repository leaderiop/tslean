/**
 * Every compiler option of the pinned TypeScript, with what it can do to a result (T-P6-542, ADR-EL-006).
 *
 * `noCheck`, `allowJs` and `@ts-nocheck` were each found by chance. This table is the place where somebody has looked at
 * an option: `test/compiler-options.test.ts` compares it with the options that the pinned TypeScript knows, and the loader
 * refuses a project whose tsconfig sets one that is not here.
 *
 * - `neutral`: changes neither the types nor what the program does. `where` says why, or what is still refused.
 * - `required`: must have a certain value; `where` reads it.
 * - `modelled`: changes the types, the files or what the program does, and `where` takes that into account.
 * - `refused`: the project is refused when it has the value `when`, by us (`why`) or, for a removed option, by TypeScript itself.
 */
export type OptionClass =
  | { readonly class: "neutral" | "required" | "modelled"; readonly where: string }
  | { readonly class: "refused"; readonly when: boolean; readonly why: string }
  | { readonly class: "refused"; readonly byTypeScript: true }

/**
 * What the option has to do with the JavaScript that the compiler writes of a project of the user. `compiler-runs.ts` takes away what a run is not about (T-P6-860, T-P6-867).
 *
 * - `kept`: with another value the JavaScript of a file can be another text, or the program can hold other files.
 * - `names of types`: it can change a name that stands for a type in the metadata of a decorator (`String` or `Object`), and nothing else: another value for a program that runs, and
 *   the same for a parser.
 * - `always written`: with it the compiler writes a file also under `noEmit`, and it is not about JavaScript.
 * - `left out`: anything else, such as the other options that make the compiler write another file.
 * - `no option`: not in a tsconfig, or nothing that can be taken away there.
 */
export type InJavaScript = "kept" | "names of types" | "always written" | "left out" | "no option"

const OWN_LIBRARY = "the checker reads other declarations of the standard library than TypeScript's, and what it says of a text or a list may not be what JavaScript does"

const MISSING_FILE = "the checker does not report an imported file that it did not find or read, and what that file writes is not seen"

const REPORT: OptionClass = { class: "neutral", where: "switches a report of the checker on or off; the types and the program stay the same" }
const OUTPUT: OptionClass = { class: "neutral", where: "is about the files the compiler writes; the loader reads none of them, a build info file included" }
const RUN: OptionClass = { class: "neutral", where: "is about how the compiler runs, or the order and the text of what it prints" }
const STRICT: OptionClass = { class: "required", where: "`strictOptionErrors` in project.ts (TSL-E002)" }
const FOUND_WITH: OptionClass = { class: "modelled", where: "`withProject` in project.ts: the program holds the files that the checker found with it. `importFindings` in imported-files.ts compares each import with the file that Node loads, by what is found and not by the option (TSL-E010, `a:files.1`)" }

const TABLE: ReadonlyArray<readonly [names: string, inJavaScript: InJavaScript, entry: OptionClass]> = [
  // What the checker reports, and nothing else.
  [
    `allowUnreachableCode allowUnusedLabels erasableSyntaxOnly forceConsistentCasingInFileNames isolatedDeclarations
     noFallthroughCasesInSwitch noImplicitOverride noImplicitReturns noPropertyAccessFromIndexSignature noUnusedLocals noUnusedParameters allowUmdGlobalAccess`,
    "left out",
    REPORT,
  ],
  // The first one decides which imports stay, the second one which there can be.
  ["isolatedModules allowImportingTsExtensions", "kept", REPORT],
  [
    "skipLibCheck skipDefaultLibCheck",
    "left out",
    { class: "neutral", where: "hides errors inside declaration files only: a type that is missing there is `any` (TSL-E100), and a wrong use of one is an error of the file that uses it" },
  ],
  // What the compiler writes, which nobody reads here.
  [
    `declaration declarationDir declarationMap emitDeclarationOnly inlineSourceMap inlineSources mapRoot noEmit
     noEmitOnError outDir rootDir sourceMap sourceRoot stripInternal assumeChangesOnlyAffectDirectDependencies`,
    "left out",
    OUTPUT,
  ],
  ["composite incremental tsBuildInfoFile", "always written", OUTPUT],
  ["emitBOM importHelpers newLine noEmitHelpers preserveConstEnums removeComments rewriteRelativeImportExtensions", "kept", OUTPUT],
  ["suppressOutputPathCheck", "no option", OUTPUT],
  // How the compiler runs and prints.
  [
    `diagnostics disableReferencedProjectLoad disableSizeLimit disableSolutionSearching explainFiles
     extendedDiagnostics generateCpuProfile ignoreDeprecations listEmittedFiles listFiles
     noErrorTruncation pprofDir plugins preserveWatchOutput pretty quiet singleThreaded checkers
     stableTypeOrdering traceResolution`,
    "left out",
    RUN,
  ],
  ["generateTrace", "always written", RUN],
  ["all init project version configFilePath", "no option", RUN],
  [
    `help ignoreConfig listFilesOnly locale showConfig watch allowNonTsExtensions build builders clean dry
     excludeDirectories excludeFiles fallbackPolling force stopBuildOnErrors synchronousWatchDirectory verbose
     watchDirectory watchFile watchInterval`,
    "no option",
    { class: "neutral", where: "belongs to the command line: TypeScript refuses it as a compiler option of a tsconfig (TSL-E001)" },
  ],
  // The checker itself.
  [
    `noImplicitAny noImplicitThis strictBindCallApply strictBuiltinIteratorReturn strictFunctionTypes
     strictPropertyInitialization useUnknownInCatchVariables`,
    "left out",
    STRICT,
  ],
  ["strictNullChecks", "names of types", STRICT],
  // These can put a `"use strict"` into a CommonJS file.
  ["strict alwaysStrict", "kept", STRICT],
  ["allowJs checkJs", "kept", { class: "required", where: "`uncheckedJavaScriptErrors` in project.ts, which reads the files and not the setting (TSL-E007)" }],
  ["noCheck", "left out", { class: "refused", when: true, why: "the checker reports no type error in any file and its types are not evidence" }],
  ["noLib libReplacement", "names of types", { class: "refused", when: true, why: OWN_LIBRARY }],
  // A file of the program that nobody is told about, and what it writes.
  ["noResolve", "kept", { class: "refused", when: true, why: MISSING_FILE }],
  ["noUncheckedSideEffectImports", "left out", { class: "refused", when: false, why: MISSING_FILE }],
  ["preserveSymlinks", "kept", { class: "refused", when: true, why: "a file that is reached under two names is two files for the checker and one for Node, so a write through one name is not seen through the other" }],
  ["noUncheckedIndexedAccess exactOptionalPropertyTypes", "left out", { class: "modelled", where: "`flagEvidence` in lower/context.ts" }],
  ["lib", "names of types", { class: "modelled", where: "chooses among the library files of TypeScript; a use of what is left out is a type error (TSL-E001)" }],
  // Which files the program holds: the extracted program is the one that the checker put together.
  [
    `allowArbitraryExtensions customConditions deduplicatePackages maxNodeModuleJsDepth moduleDetection moduleResolution moduleSuffixes paths
     resolveJsonModule resolvePackageJsonExports resolvePackageJsonImports rootDirs typeRoots types`,
    "kept",
    FOUND_WITH,
  ],
  ["pathsBasePath", "no option", FOUND_WITH],
  ["disableSourceOfProjectReferenceRedirect", "kept", { class: "modelled", where: "chooses between the sources and the declarations of a referenced project; a project with references is opened without them, so both are read as the import names them (`compareWithOwn` in project-references.ts)" }],
  // What the compiler makes of the source.
  ["target useDefineForClassFields", "kept", { class: "modelled", where: "`fieldsDefined` below" }],
  ["experimentalDecorators emitDecoratorMetadata", "kept", { class: "modelled", where: "a class with a decorator is refused, of either kind (TSL-E242)" }],
  ["jsx jsxFactory jsxFragmentFactory jsxImportSource reactNamespace", "kept", { class: "modelled", where: "a JSX expression is refused (TSL-E214)" }],
  ["module verbatimModuleSyntax", "kept", { class: "modelled", where: "decide which modules start and in what order: the writes of every module of the program count, started or not (TSL-E217, TSL-E244); a constant read on an import cycle is T-P6-543" }],
  ["allowSyntheticDefaultImports esModuleInterop", "kept", { class: "neutral", where: "always on in TypeScript 7, which refuses to switch them off (TSL-E001)" }],
  // TypeScript refuses the project before the compiler writes anything.
  ["baseUrl downlevelIteration outFile", "left out", { class: "refused", byTypeScript: true }],
]

const byName = <T>(valueOf: (row: (typeof TABLE)[number]) => T): ReadonlyMap<string, T> =>
  new Map(TABLE.flatMap((row) => row[0].trim().split(/\s+/).map((name): [string, T] => [name, valueOf(row)])))

export const OPTION_CLASSES: ReadonlyMap<string, OptionClass> = byName(([, , entry]) => entry)

/** The names of the options of these kinds. */
export const optionsThatAre = (...kinds: readonly InJavaScript[]): readonly string[] => [...byName(([, inJavaScript]) => inJavaScript)].flatMap(([name, inJavaScript]) => (kinds.includes(inJavaScript) ? [name] : []))

/** Whether these options define class fields (ECMA-262 class fields, `useDefineForClassFields`): the explicit value, else
 * `true` from the target ES2022 on (TypeScript's default); `undefined` when the options set neither (T-P6-09). */
export function fieldsDefined(options: object): boolean | undefined {
  const { useDefineForClassFields, target } = options as { readonly useDefineForClassFields?: boolean; readonly target?: number }
  if (useDefineForClassFields !== undefined) return useDefineForClassFields
  // ScriptTarget.ES2022 is 9.
  return target !== undefined && target >= 9 ? true : undefined
}

/** What a class can hold for which the compiler writes a constructor into it, since the target has no such form, or since the options say so. A
 * target that the options do not name is taken for an old one. */
export type MovedToAConstructor = "field" | "private" | "decorator"
export function movedToAConstructor(program: { getCompilerOptions(): object }): ReadonlySet<MovedToAConstructor> {
  const options = program.getCompilerOptions()
  const { target = 0 } = options as { readonly target?: number }
  return new Set([
    // ScriptTarget.ES2022 is 9, ESNext is 99.
    ...(target < 9 || fieldsDefined(options) !== true ? ["field" as const] : []),
    ...(target < 9 ? ["private" as const] : []),
    ...(target < 99 || fieldsDefined(options) !== true ? ["decorator" as const] : []),
  ])
}

export interface OptionProblem {
  readonly message: string
  readonly hint: string
}

/** The options of a project that make its types no evidence, and those that nobody has looked at, in the order of their
 * names. `strict`, its family and the JavaScript options have readers of their own (`where`). */
export function optionProblems(options: object): ReadonlyArray<OptionProblem> {
  return Object.entries(options)
    .filter(([, value]) => value !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .flatMap(([name, value]): readonly OptionProblem[] => {
      const entry = OPTION_CLASSES.get(name)
      if (entry === undefined) {
        return [{
          message: `Unknown compiler option: ts-lean does not know what ${name} does to the types and values of a program.`,
          hint: `Remove "${name}" from tsconfig.json, and from what it extends.`,
        }]
      }
      if (entry.class !== "refused" || "byTypeScript" in entry || value !== entry.when) return []
      return [{
        message: `Required compiler option disabled: ${name} is ${entry.when ? "on" : "off"}, so ${entry.why}.`,
        hint: `Remove "${name}": ${entry.when} from tsconfig.json, and from what it extends, and fix what the checker reports.`,
      }]
    })
}

/** Whether the program defines class fields (`fieldsDefined` of its options). */
export function classFieldsDefined(program: { getCompilerOptions(): object }): boolean | undefined {
  return fieldsDefined(program.getCompilerOptions())
}

/** The compiled files import `tslib`. */
export function importsHelpers(program: { getCompilerOptions(): object }): boolean {
  return (program.getCompilerOptions() as { readonly importHelpers?: boolean }).importHelpers === true
}
