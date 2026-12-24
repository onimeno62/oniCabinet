/**
 * Safe recursive-descent expression parser and evaluator.
 * Strictly NO eval() or new Function() — pure deterministic math & logic.
 */

type TokenType =
  | 'number'
  | 'ident'
  | 'string'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'comma'
  | 'question'
  | 'colon'
  | 'eof';

interface Token {
  type: TokenType;
  value: string;
}

export type EvalValue = number | boolean | string;
export type EvalEnv = Record<string, EvalValue>;

export interface EvalResult {
  ok: boolean;
  value: EvalValue;
  error?: string;
}

function tokenize(src: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  const n = src.length;

  while (i < n) {
    const ch = src[i];
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }

    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < n && src[i + 1] >= '0' && src[i + 1] <= '9')) {
      let start = i;
      let hasDot = false;
      while (i < n) {
        const c = src[i];
        if (c >= '0' && c <= '9') {
          i++;
        } else if (c === '.' && !hasDot) {
          hasDot = true;
          i++;
        } else {
          break;
        }
      }
      tokens.push({ type: 'number', value: src.slice(start, i) });
      continue;
    }

    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      const start = i;
      while (
        i < n &&
        ((src[i] >= 'a' && src[i] <= 'z') ||
          (src[i] >= 'A' && src[i] <= 'Z') ||
          (src[i] >= '0' && src[i] <= '9') ||
          src[i] === '_')
      ) {
        i++;
      }
      tokens.push({ type: 'ident', value: src.slice(start, i) });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i++;
      const start = i;
      while (i < n && src[i] !== quote) i++;
      if (i >= n) throw new Error(`Unterminated string literal`);
      tokens.push({ type: 'string', value: src.slice(start, i) });
      i++;
      continue;
    }

    const two = src.slice(i, i + 2);
    if (two === '==' || two === '!=' || two === '<=' || two === '>=' || two === '&&' || two === '||') {
      tokens.push({ type: 'op', value: two });
      i += 2;
      continue;
    }

    if ('+-*/%<>!'.includes(ch)) {
      tokens.push({ type: 'op', value: ch });
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch });
      i++;
      continue;
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch });
      i++;
      continue;
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch });
      i++;
      continue;
    }
    if (ch === '?') {
      tokens.push({ type: 'question', value: ch });
      i++;
      continue;
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', value: ch });
      i++;
      continue;
    }

    throw new Error(`Unexpected character "${ch}" at position ${i}`);
  }

  tokens.push({ type: 'eof', value: '' });
  return tokens;
}

function toNumber(v: EvalValue): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const parsed = Number(v);
  return Number.isFinite(parsed) ? parsed : 0;
}

function toBool(v: EvalValue): boolean {
  if (typeof v === 'boolean') return v;
  if (typeof v === 'number') return v !== 0 && !Number.isNaN(v);
  return v.length > 0;
}

const FUNCTIONS: Record<string, (args: EvalValue[]) => EvalValue> = {
  min: (args) => (args.length ? Math.min(...args.map(toNumber)) : 0),
  max: (args) => (args.length ? Math.max(...args.map(toNumber)) : 0),
  abs: (args) => Math.abs(toNumber(args[0] ?? 0)),
  floor: (args) => Math.floor(toNumber(args[0] ?? 0)),
  ceil: (args) => Math.ceil(toNumber(args[0] ?? 0)),
  round: (args) => {
    const val = toNumber(args[0] ?? 0);
    const step = args.length > 1 ? toNumber(args[1]) : 1;
    if (step <= 0) return val;
    return Math.round(val / step) * step;
  },
  sqrt: (args) => Math.sqrt(Math.max(0, toNumber(args[0] ?? 0))),
  clamp: (args) => {
    const v = toNumber(args[0] ?? 0);
    const lo = toNumber(args[1] ?? 0);
    const hi = toNumber(args[2] ?? 1);
    return Math.min(Math.max(v, lo), hi);
  },
  if: (args) => (toBool(args[0] ?? false) ? (args[1] ?? 0) : (args[2] ?? 0)),
};

class Parser {
  private pos = 0;
  constructor(
    private tokens: Token[],
    private env: EvalEnv
  ) {}

  private peek(): Token {
    return this.tokens[this.pos] ?? { type: 'eof', value: '' };
  }

  private next(): Token {
    return this.tokens[this.pos++] ?? { type: 'eof', value: '' };
  }

  parse(): EvalValue {
    const val = this.parseTernary();
    if (this.peek().type !== 'eof') {
      throw new Error(`Unexpected token "${this.peek().value}"`);
    }
    return val;
  }

  private parseTernary(): EvalValue {
    const cond = this.parseOr();
    if (this.peek().type === 'question') {
      this.next();
      const thenVal = this.parseTernary();
      if (this.next().type !== 'colon') {
        throw new Error('Expected ":" in ternary expression');
      }
      const elseVal = this.parseTernary();
      return toBool(cond) ? thenVal : elseVal;
    }
    return cond;
  }

  private parseOr(): EvalValue {
    let left = this.parseAnd();
    while (this.peek().type === 'op' && this.peek().value === '||') {
      this.next();
      const right = this.parseAnd();
      left = toBool(left) || toBool(right);
    }
    return left;
  }

  private parseAnd(): EvalValue {
    let left = this.parseEquality();
    while (this.peek().type === 'op' && this.peek().value === '&&') {
      this.next();
      const right = this.parseEquality();
      left = toBool(left) && toBool(right);
    }
    return left;
  }

  private parseEquality(): EvalValue {
    let left = this.parseComparison();
    while (this.peek().type === 'op' && (this.peek().value === '==' || this.peek().value === '!=')) {
      const op = this.next().value;
      const right = this.parseComparison();
      left = op === '==' ? left === right : left !== right;
    }
    return left;
  }

  private parseComparison(): EvalValue {
    let left = this.parseAddSub();
    while (this.peek().type === 'op' && ['<', '<=', '>', '>='].includes(this.peek().value)) {
      const op = this.next().value;
      const right = this.parseAddSub();
      const l = toNumber(left);
      const r = toNumber(right);
      if (op === '<') left = l < r;
      else if (op === '<=') left = l <= r;
      else if (op === '>') left = l > r;
      else left = l >= r;
    }
    return left;
  }

  private parseAddSub(): EvalValue {
    let left = this.parseMulDiv();
    while (this.peek().type === 'op' && (this.peek().value === '+' || this.peek().value === '-')) {
      const op = this.next().value;
      const right = this.parseMulDiv();
      left = op === '+' ? toNumber(left) + toNumber(right) : toNumber(left) - toNumber(right);
    }
    return left;
  }

  private parseMulDiv(): EvalValue {
    let left = this.parseUnary();
    while (
      this.peek().type === 'op' &&
      (this.peek().value === '*' || this.peek().value === '/' || this.peek().value === '%')
    ) {
      const op = this.next().value;
      const right = this.parseUnary();
      const l = toNumber(left);
      const r = toNumber(right);
      if (op === '*') left = l * r;
      else if (op === '/') left = r === 0 ? 0 : l / r;
      else left = r === 0 ? 0 : l % r;
    }
    return left;
  }

  private parseUnary(): EvalValue {
    if (this.peek().type === 'op' && (this.peek().value === '-' || this.peek().value === '+' || this.peek().value === '!')) {
      const op = this.next().value;
      const v = this.parseUnary();
      if (op === '-') return -toNumber(v);
      if (op === '+') return +toNumber(v);
      return !toBool(v);
    }
    return this.parsePrimary();
  }

  private parsePrimary(): EvalValue {
    const tok = this.peek();

    if (tok.type === 'number') {
      this.next();
      return Number(tok.value);
    }

    if (tok.type === 'string') {
      this.next();
      return tok.value;
    }

    if (tok.type === 'lparen') {
      this.next();
      const v = this.parseTernary();
      if (this.next().type !== 'rparen') {
        throw new Error('Expected closing ")"');
      }
      return v;
    }

    if (tok.type === 'ident') {
      this.next();
      if (tok.value === 'true') return true;
      if (tok.value === 'false') return false;

      if (this.peek().type === 'lparen') {
        this.next();
        const args: EvalValue[] = [];
        if (this.peek().type !== 'rparen') {
          args.push(this.parseTernary());
          while (this.peek().type === 'comma') {
            this.next();
            args.push(this.parseTernary());
          }
        }
        if (this.next().type !== 'rparen') {
          throw new Error(`Expected ")" after arguments to ${tok.value}`);
        }
        const fn = FUNCTIONS[tok.value];
        if (!fn) throw new Error(`Unknown function "${tok.value}"`);
        return fn(args);
      }

      if (Object.prototype.hasOwnProperty.call(this.env, tok.value)) {
        return this.env[tok.value];
      }
      throw new Error(`Unknown identifier "${tok.value}"`);
    }

    throw new Error(`Unexpected token "${tok.value}"`);
  }
}

export function evalExpr(expr: string, env: EvalEnv): EvalResult {
  try {
    const tokens = tokenize(expr);
    const parser = new Parser(tokens, env);
    return { ok: true, value: parser.parse() };
  } catch (err) {
    return {
      ok: false,
      value: 0,
      error: err instanceof Error ? err.message : 'Expression error',
    };
  }
}

export function evalNumber(expr: string, env: EvalEnv): { value: number; error?: string } {
  const res = evalExpr(expr, env);
  if (!res.ok) return { value: 0, error: res.error };
  return { value: toNumber(res.value) };
}

export function evalBoolean(expr: string, env: EvalEnv): { value: boolean; error?: string } {
  const res = evalExpr(expr, env);
  if (!res.ok) return { value: false, error: res.error };
  return { value: toBool(res.value) };
}
