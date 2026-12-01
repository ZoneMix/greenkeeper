// Types for build-sw.mjs, so tests can import it under strict TypeScript.

export declare const MODULES: ReadonlyArray<string>;
export declare const OUTPUT: string;
export declare function deriveVersion(input: { pkgVersion: string; sha: string | null; now: Date }): string;
export declare function stripModule(file: string, source: string, allowed: ReadonlySet<string>): string;
export declare function buildWorkerSource(version: string, modules: ReadonlyArray<{ file: string; source: string }>): string;
