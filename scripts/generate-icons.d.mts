// Types for generate-icons.mjs, so tests can import it under strict TypeScript.

export declare const TILE: string;
export declare const LEAF: string;
export declare const OUTPUTS: ReadonlyArray<{ file: string; size: number; svg: string; opaque: boolean }>;
export declare function iconSvg(options: { fullBleed: boolean; leafScale: number }): string;
export declare function packIco(images: ReadonlyArray<{ size: number; png: Buffer }>): Buffer;
