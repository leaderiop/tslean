/** One entry, `key=value`, in an object without a prototype, as `querystring.parse` of Node answers. */
export declare function parse(text: string): Record<string, string>
export declare function parseAny(text: string): unknown
export declare function count(text: string): number
/** Hands `f` such an object. */
export declare function asked(f: (v: Record<string, string>) => boolean): boolean
export declare const defaults: Readonly<Record<string, string>>
