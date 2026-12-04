export function imageDimensions(buf: Buffer): { width: number; height: number } | null;
export function parseGlb(buf: Buffer): { json: any; bin: Buffer | null };
export const AUDIO_FILES: string[];
export const MAX_AUDIO_BYTES: number;
export function checkAudioAssets(sizes: Record<string, number | null | undefined>, ledger: string): string[];
export function checkGlbTextures(
  name: string,
  glbBuf: Buffer,
  readExternal?: (uri: string) => Buffer | null,
): string[];
