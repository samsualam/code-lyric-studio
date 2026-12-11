import { ColorTheme } from './types';

export type TokenType =
  | 'keyword'
  | 'string'
  | 'func'
  | 'property'
  | 'comment'
  | 'operator'
  | 'plain';

export interface StyledChar {
  char: string;
  color: string;
  type: TokenType;
}

const KEYWORDS = new Set([
  'if',
  'else',
  'for',
  'while',
  'return',
  'break',
  'continue',
  'const',
  'let',
  'var',
  'function',
  'async',
  'await',
  'try',
  'catch',
  'throw',
  'new',
  'class',
  'import',
  'from',
  'export',
  'true',
  'false',
  'null',
  'undefined',
  'def',
  'not',
  'and',
  'or',
  'in',
]);

/**
 * Lightweight syntax highlighter that returns per-character color info
 * so the typewriter animation can slice cleanly at any character index.
 */
export function tokenizeLine(line: string, theme: ColorTheme): StyledChar[] {
  const result: StyledChar[] = [];
  const n = line.length;
  let i = 0;

  const push = (text: string, type: TokenType) => {
    const color = theme[type];
    for (let k = 0; k < text.length; k++) {
      result.push({ char: text[k], color, type });
    }
  };

  while (i < n) {
    // Line comment // ... or # ...
    if ((line[i] === '/' && line[i + 1] === '/') || line[i] === '#') {
      push(line.slice(i), 'comment');
      break;
    }

    // String literal "..." or '...' or `...`
    if (line[i] === '"' || line[i] === "'" || line[i] === '`') {
      const quote = line[i];
      let j = i + 1;
      while (j < n && line[j] !== quote) {
        if (line[j] === '\\' && j + 1 < n) j += 2;
        else j++;
      }
      if (j < n) j++; // include closing quote
      push(line.slice(i, j), 'string');
      i = j;
      continue;
    }

    // Multi-char operators ===, !==, ==, !=, =>, &&, ||
    const three = line.slice(i, i + 3);
    const two = line.slice(i, i + 2);
    if (three === '===' || three === '!==') {
      push(three, 'operator');
      i += 3;
      continue;
    }
    if (
      two === '==' ||
      two === '!=' ||
      two === '=>' ||
      two === '&&' ||
      two === '||' ||
      two === '<=' ||
      two === '>='
    ) {
      push(two, 'operator');
      i += 2;
      continue;
    }

    // Identifiers / keywords / functions / properties
    if (/[A-Za-z_$]/.test(line[i])) {
      let j = i + 1;
      while (j < n && /[A-Za-z0-9_$]/.test(line[j])) j++;
      const word = line.slice(i, j);
      const prevChar = i > 0 ? line[i - 1] : '';
      const nextChar = j < n ? line[j] : '';

      if (KEYWORDS.has(word)) {
        push(word, 'keyword');
      } else if (nextChar === '(') {
        push(word, 'func');
      } else if (prevChar === '.') {
        push(word, 'property');
      } else if (word === 'promise' || word === 'mirror') {
        push(word, word === 'mirror' ? 'property' : 'string');
      } else {
        push(word, 'plain');
      }
      i = j;
      continue;
    }

    // Single operators
    if ('=+-*/<>!?'.includes(line[i])) {
      push(line[i], 'operator');
      i++;
      continue;
    }

    // Everything else (whitespace, braces, parens, dots, semicolons)
    push(line[i], 'plain');
    i++;
  }

  return result;
}
