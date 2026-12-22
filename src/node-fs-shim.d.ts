// Minimal declarations for the article hero image existence check (src/lib/articles.ts).
// The project does not install @types/node.
declare module 'node:fs' {
  export function existsSync(path: string): boolean;
}
declare module 'node:path' {
  export function join(...parts: string[]): string;
}
declare const process: { cwd(): string };
