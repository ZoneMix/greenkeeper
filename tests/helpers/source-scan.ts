// Small readers for invariant tests. They look at source text; they do not run the app.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = fileURLToPath(new URL('../..', import.meta.url));

const BUTTON_START = '<button';

export function readRepoFile(rel: string): string {
  return fs.readFileSync(path.join(ROOT, rel), 'utf8');
}

export function listRepoFiles(dirRel: string): readonly string[] {
  const found: string[] = [];
  const stack = [path.join(ROOT, dirRel)];
  while (stack.length > 0) {
    const current = stack.pop();
    if (current === undefined) break;
    for (const entry of fs.readdirSync(current, { withFileTypes: true })) {
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) stack.push(full);
      else found.push(path.relative(ROOT, full).split(path.sep).join('/'));
    }
  }
  return found.sort();
}

/** Drops // and block comments, leaving string contents alone so URLs stay intact. */
export function stripJsComments(source: string): string {
  let out = '';
  let index = 0;
  while (index < source.length) {
    const current = source[index] ?? '';
    const next = source[index + 1] ?? '';
    if (current === '/' && next === '/') {
      index += 2;
      while (index < source.length && source[index] !== '\n') index += 1;
      continue;
    }
    if (current === '/' && next === '*') {
      index += 2;
      while (index < source.length && !(source[index] === '*' && source[index + 1] === '/')) index += 1;
      index += 2;
      continue;
    }
    if (current === "'" || current === '"' || current === '`') {
      const quoted = takeQuoted(source, index);
      out += quoted.text;
      index = quoted.next;
      continue;
    }
    out += current;
    index += 1;
  }
  return out;
}

export function stripQuotes(source: string): string {
  return source.replace(/'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"|`(?:\\.|[^`\\])*`/g, '""');
}

export function isUseClient(source: string): boolean {
  return /^['"]use client['"]/.test(source.replace(/^\uFEFF/, '').trimStart());
}

export function buttonOpenTags(source: string): readonly string[] {
  const tags: string[] = [];
  let from = 0;
  while (from < source.length) {
    const start = source.indexOf(BUTTON_START, from);
    if (start === -1) break;
    const boundary = source[start + BUTTON_START.length] ?? '';
    if (boundary !== '' && /[\w-]/.test(boundary)) {
      from = start + BUTTON_START.length;
      continue;
    }
    const end = endOfOpenTag(source, start + BUTTON_START.length);
    if (end === -1) break;
    tags.push(source.slice(start, end + 1));
    from = end + 1;
  }
  return tags;
}

function endOfOpenTag(source: string, from: number): number {
  let depth = 0;
  for (let index = from; index < source.length; index += 1) {
    const current = source[index];
    if (current === '{') depth += 1;
    else if (current === '}') depth = Math.max(0, depth - 1);
    else if (current === '>' && depth === 0) return index;
  }
  return -1;
}

function takeQuoted(source: string, start: number): { readonly text: string; readonly next: number } {
  const quote = source[start] ?? '';
  let index = start + 1;
  let text = quote;
  while (index < source.length) {
    const current = source[index] ?? '';
    text += current;
    if (current === '\\') {
      const escaped = source[index + 1] ?? '';
      text += escaped;
      index += 2;
      continue;
    }
    index += 1;
    if (current === quote) break;
  }
  return { text, next: index };
}
