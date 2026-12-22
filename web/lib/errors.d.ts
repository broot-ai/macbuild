export type Why = { code: string; title: string; text: string };
export function explain(log: string, conclusion?: string): Why;
export function titleOf(code: string): string;
