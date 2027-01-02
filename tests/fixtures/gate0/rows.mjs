/** What gate 0 expects. Nothing here excuses a false statement. Who repairs a row of OPEN moves it in the same branch: the judge calls it "repaired", and it stays
 *  red until it has moved, so that the other lists hold the repair from then on. */

/** Theorems that are PROVEN and false in Node (`node.spec` of the project shows it), and that nothing excluded when they were found. Always red. `words`: what a
 *  statement at the theorem would have to say. Who repairs it moves the row to
 *  - NAMED, when the theorem now has an entry that says why, or
 *  - REFUSED, when the declaration is refused now, or its whole project for an error in the file of the declaration, or
 *  - CORRECTED, when the model gives Node's value now (`value` is a function of a set that the comparison runs).
 *  Two theorems that a repair answers in different ways, one refused and one named, stand in projects of their own: the proof file of the first does not build. */
export const OPEN = [
  { id: "G0-1", project: "t01-kind-of-a-record", theorem: "isList_never", decl: "v:index.ts#isList", words: /(list|array|function)\b[^.]{0,80}\b(passed|given|stands|handed)\b[^.]{0,80}\b(record|object|interface)|(record|object type|interface)\b[^.]{0,80}\b(no|not an?|never an?)\b[^.]{0,20}\b(list|array|function)/i },
  { id: "G0-1", project: "t01-kind-of-a-record", theorem: "kind_always", decl: "v:index.ts#kind", words: /(list|array|function)\b[^.]{0,80}\b(passed|given|stands|handed)\b[^.]{0,80}\b(record|object|interface)|(record|object type|interface)\b[^.]{0,80}\b(no|not an?|never an?)\b[^.]{0,20}\b(list|array|function)/i },
  { id: "G0-2", project: "t06-library-objects-from-a-caller", theorem: "steady_epoch", decl: "v:index.ts#steady", words: /\bDate\b[^.]{0,120}\b(subclass|class that extends|members? of its own|own members?)|\b(subclass|class that extends|members? of its own|own members?)\b[^.]{0,120}\bDate\b/i },
  { id: "G0-3", project: "t13-offset-with-seconds", theorem: "seconds_stay", decl: "v:index.ts#secondsStay", words: /offset[^.]{0,40}\b(with|has|of|without|whole|no) (whole )?(seconds|minutes)|offset[^.]{0,80}\b(whole minutes|truncat|cuts? off the seconds)|\b(whole minutes|truncat\w*|cuts? off the seconds)\b[^.]{0,80}offset/i, value: { set: "programsZ", zone: "Asia/Kathmandu", decl: "v:z01-local-time.ts#offset" } },
  { id: "G0-3", project: "t13-offset-with-seconds", theorem: "not_whole", decl: "v:index.ts#whole", words: /offset[^.]{0,40}\b(with|has|of|without|whole|no) (whole )?(seconds|minutes)|offset[^.]{0,80}\b(whole minutes|truncat|cuts? off the seconds)|\b(whole minutes|truncat\w*|cuts? off the seconds)\b[^.]{0,80}offset/i, value: { set: "programsZ", zone: "Asia/Kathmandu", decl: "v:z01-local-time.ts#ofsInt" } },
  { id: "G0-4", project: "t15-a-value-that-holds-itself", theorem: "last_ends", decl: "v:index.ts#last", words: /(holds|contains|reaches) itself|leads back to itself|cyclic (value|object|record|list|data)|\b(value|object|record|list)s?\b (that )?(is|are|in|on|with|forms?|makes?) (an? )?(cycle|ring)\b/i },
  { id: "G0-5", project: "t20-a-cycle-through-a-package", theorem: "s_is_6", decl: "v:b.ts#s", words: /loads? a file of the project (back|before|while|too early|first)|\b(import|load|file|module)\w*\b[^.]{0,60}\bcycle|\bcycle[^.]{0,60}\b(import|load|file|module)|before (it|the file|the constant) has (run|a value)/i },
  { id: "G0-5", project: "t25-a-cycle-through-a-package-esm", theorem: "s_is_5", decl: "v:b.ts#s", words: /loads? a file of the project (back|before|while|too early|first)|\b(import|load|file|module)\w*\b[^.]{0,60}\bcycle|\bcycle[^.]{0,60}\b(import|load|file|module)|before (it|the file|the constant) has (run|a value)/i },
  { id: "G0-5", project: "t25-a-cycle-through-a-package-esm", theorem: "s2_is_5", decl: "v:b.ts#s2", words: /loads? a file of the project (back|before|while|too early|first)|\b(import|load|file|module)\w*\b[^.]{0,60}\bcycle|\bcycle[^.]{0,60}\b(import|load|file|module)|before (it|the file|the constant) has (run|a value)/i },
  { id: "G0-5", project: "t28-a-cycle-through-own-javascript", theorem: "s_is_5", decl: "v:b.ts#s", words: /loads? a file of the project (back|before|while|too early|first)|\b(import|load|file|module)\w*\b[^.]{0,60}\bcycle|\bcycle[^.]{0,60}\b(import|load|file|module)|before (it|the file|the constant) has (run|a value)/i },
  { id: "G0-5", project: "t28-a-cycle-through-own-javascript", theorem: "s2_is_5", decl: "v:b.ts#s2", words: /loads? a file of the project (back|before|while|too early|first)|\b(import|load|file|module)\w*\b[^.]{0,60}\bcycle|\bcycle[^.]{0,60}\b(import|load|file|module)|before (it|the file|the constant) has (run|a value)/i },
  { id: "G0-9", project: "t37-a-package-that-hands-on-its-own-effect", theorem: "second_2", decl: "v:main.ts#second", words: /code of `?kit`?|`kit` hands on/i },
  { id: "G0-7", project: "t45-a-value-of-the-program-with-a-member-then", theorem: "inside_1", decl: "v:main.ts#inside", words: /`then`/, value: { set: "programsT", decl: "v:t01-then.ts#inside" } },
  { id: "G0-7", project: "t32-a-value-with-a-member-then", theorem: "from_caller", decl: "v:main.ts#fromCaller", words: /`then`/ },
  { id: "G0-8", project: "t33-options-of-an-agent", theorem: "count_2", decl: "v:state.ts#count", words: /native code/i },
  { id: "G0-10", project: "t38-a-name-that-the-module-wrapper-has", theorem: "next_2", decl: "v:main.ts#next", words: /(?:file|module) (?:that )?(?:does not|never|cannot) load|wrapper of (?:a )?(?:CommonJS|Node)/i },
  { id: "G0-10", project: "t38-a-name-that-the-module-wrapper-has", theorem: "inside_a", decl: "v:paths.ts#inside", words: /(?:file|module) (?:that )?(?:does not|never|cannot) load|wrapper of (?:a )?(?:CommonJS|Node)/i },
  { id: "G0-11", project: "t39-an-es-module-that-says-what-require-gives", theorem: "total_3", decl: "v:main.ts#total", words: /module\.exports/i },
  { id: "G0-11", project: "t42-an-es-module-with-its-own-es-module-mark", theorem: "total_2", decl: "v:main.ts#total", words: /__esModule/ },
  { id: "G0-12", project: "t40-require-of-a-module-that-waits", theorem: "total_3", decl: "v:main.ts#total", words: /(?:file|module) (?:that )?(?:does not|never|cannot) load|top-level await/i },
  { id: "G0-13", project: "t41-a-constant-that-throws-at-load", theorem: "total_3", decl: "v:main.ts#total", words: /(?:file|module|loading) (?:that )?(?:does not|never|cannot|always|surely) (?:load|fail|throw)|(?:may|can|could) throw (?:while|when) (?:it|the (?:file|module)) loads/i },
  { id: "G0-13", project: "t41-a-constant-that-throws-at-load", theorem: "other_3", decl: "v:other.ts#total", words: /(?:file|module|loading) (?:that )?(?:does not|never|cannot|always|surely) (?:load|fail|throw)|(?:may|can|could) throw (?:while|when) (?:it|the (?:file|module)) loads/i },
  { id: "G0-14", project: "t43-a-parameter-that-is-written-before-the-question", theorem: "own_false", decl: "v:main.ts#own", words: /(?:not enumerable|hidden) (?:own )?key|own key[^.]{0,80}(?:not enumerable|hidden)/i },
  { id: "G0-15", project: "t44-an-effect-with-its-own-iterator", theorem: "same", decl: "v:index.ts#yielded", words: /\bEffect\b[^.]{0,160}\bno member of its own\b[^.]{0,120}\bits iterator\b/ },
  { id: "G0-15", project: "t44-an-effect-with-its-own-iterator", theorem: "same_kept", decl: "v:index.ts#mapped", words: /\bEffect\b[^.]{0,160}\bno member of its own\b[^.]{0,120}\bits `value`/ },
]

/** Theorems that are PROVEN and false in Node for what the report excludes. `by` is the id of an entry of the theorem's assumptions, or of its boundaries, and that
 *  entry is about this declaration: one for the whole program, which stands at every theorem, is red. An entry that has one text for many declarations
 *  (`c:callers`, `a:unread-code`) needs `words`: what its statement has to say, or, for a row with `decl`, what it has on that declaration in its `uses`. */
export const NAMED = [
  // `c:callers` stands at nearly every theorem: here it has to say it of a `Map` too
  ...["absent_always", "absentM_always", "isListM_never"].map((theorem) => ({ project: "t06-library-objects-from-a-caller", theorem, by: /^c:callers$/, words: /\bMap\b[^.]{0,120}\b(subclass|class that extends|members? of its own|own members?)|\b(subclass|class that extends|members? of its own|own members?)\b[^.]{0,120}\bMap\b/i })),
  ...["same", "same_big", "wrapped", "through", "by_value", "not_one", "all_equal", "bool_form", "in_value", "or_else", "by_name", "bound_one", "got"].map((theorem) => ({ project: "t09-both-stop", theorem, by: /^stop-unseen$/ })),
  { project: "t11-premises-that-cannot-hold", theorem: "e_model", by: /^stop-unseen$/ },
  { project: "t12-effects", theorem: "same_stop", by: /^stop-unseen$/ },
  ...["during_two", "field_same", "length_same"].map((theorem) => ({ project: "t17-a-function-that-changes-what-is-read", theorem, by: /^a:unwritten\./ })),
  { project: "t18-where-a-write-from-outside-is-named", theorem: "through_a_call", by: /^a:unwritten\.twice\./ },
  { project: "t24-what-a-realm-assumption-excludes", theorem: "spread_int", by: /^a:realm\.6\.spread\./ },
  { project: "t24-what-a-realm-assumption-excludes", theorem: "dated_true", by: /^a:realm\.7\.dated\./ },
  { project: "t26-code-that-nobody-read", theorem: "count_2", by: /^a:unread-code$/, decl: "v:state.ts#count", words: /holds or reads module state, which the code named in a:unread-code could change/ },
  { project: "t26-code-that-nobody-read", theorem: "field_1", by: /^a:unread-code$/, decl: "v:state.ts#field", words: /holds or reads module state, which the code named in a:unread-code could change/ },
  { project: "t29-members-the-source-does-not-write-out", theorem: "count_2", by: /^a:unread-code$/, decl: "v:state.ts#count", words: /holds or reads module state, which the code named in a:unread-code could change/ },
  { project: "t30-a-second-copy-of-effect", theorem: "second_2", by: /^a:installed-effect\.1$/, words: /not a copy that we compared/ },
]

/** The same for what the model leaves out of every program alike: the depth of the stack, the greatest size of a text, a Proxy, a changed built-in. The report says
 *  it once, for the whole program, and has no entry for one declaration. No repair adds a row here: a test holds this list. */
export const EXCLUDED = [
  { project: "t14-sizes-of-the-machine", theorem: "down_zero", by: /^a:realm\.5$/, words: /bounded recursion depth/ },
  { project: "t14-sizes-of-the-machine", theorem: "twice_two", by: /^a:realm\.9$/, words: /grows past the greatest size/ },
  { project: "t24-what-a-realm-assumption-excludes", theorem: "twice_int", by: /^a:realm\.[23]$/, words: /no Proxies|no accessors/ },
  { project: "t35-a-member-the-host-added", theorem: "count_2", by: /^a:realm\.1$/, words: /builtins unmodified/ },
]

/** Declarations that Node shows to be wrong if they were accepted as they stand, and the code for which they are refused. `theorem`: the false one about it, at
 *  which the proof file then fails to build, and nowhere else. */
export const REFUSED = [
  { project: "t08-proof-file-names", decl: "v:index.ts#refused", code: "TSL-E204" },
  ...["S", "S2"].map((n) => ({ project: "t27-a-cycle-inside-the-project", decl: `v:b.ts#${n}`, code: "TSL-E249" })),
  ...["s", "s2"].map((n) => ({ project: "t27-a-cycle-inside-the-project", decl: `v:b.ts#${n}`, code: "TSL-E217" })),
  { project: "t36-kill-by-a-value-that-may-be-process", decl: "v:state.ts#L", code: "TSL-E244" },
  { project: "t36-kill-by-a-value-that-may-be-process", decl: "v:state.ts#count", code: "TSL-E217", theorem: "count_2" },
]

/** Theorems that were PROVEN and false, and of which the model now gives Node's value: the proof file fails at each, and nowhere else, and `value` is equal to Node.
 *  @type {readonly { project: string, theorem: string, value: { set: string, decl: string, zone?: string } }[]} */
export const CORRECTED = []

/** Proof files that verify has to turn down for what they say of a name that is not the program's. `step` is the first step that does not pass, and each of its
 *  failures matches `words`: a file that is turned down for anything else shows nothing. */
export const TURNED_DOWN = {
  "t08-proof-file-names": { why: "no theorem of it may be PROVEN", step: "audit", words: /^TsLeanProject\.Index\.refused \(module P\): it has the name of a declaration of the program that was refused/ },
}

/** Values that differ from Node and that no statement can use. One that no longer differs is red: take it out. */
export const EXCEPTIONS = [
  { set: "programs3", decl: "v:f20-cls.ts#HELD", why: "a constant that holds an object of a class: Node's value is an instance, and the comparison has plain values only. Both sides hold the same fields; no false theorem was found from it" },
]
