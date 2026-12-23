export function arrange<T extends { name: string }>(list: T[]): { files: { path: string; e: T }[]; skipped: number; secrets: string[] };
