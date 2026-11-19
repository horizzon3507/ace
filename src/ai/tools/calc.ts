import type { ToolDefinition, ToolResult } from '../types.js';

const MAX_EXPRESSION_LENGTH = 256;
const MAX_PAREN_DEPTH = 32;
const MAX_RECURSION_DEPTH = 256;
const MAX_FACTORIAL = 170;

export type MathEvaluationResult = {
  readonly value: number;
  readonly formatted: string;
};

export type UnitConversionResult = {
  readonly value: number;
  readonly formatted: string;
  readonly from: string;
  readonly to: string;
};

type Token =
  | { readonly type: 'number'; readonly value: number; readonly raw: string }
  | { readonly type: 'ident'; readonly value: string }
  | { readonly type: 'op'; readonly value: '+' | '-' | '*' | '/' | '%' | '^' | '!' }
  | { readonly type: 'lparen' }
  | { readonly type: 'rparen' }
  | { readonly type: 'comma' }
  | { readonly type: 'eof' };

type EvalNode = {
  readonly value: number;
  readonly isPercent: boolean;
};

type MathFunctionSpec = {
  readonly minArgs: number;
  readonly maxArgs: number;
  readonly invoke: (args: readonly number[]) => number;
};

const CONSTANTS: Readonly<Record<string, number>> = {
  pi: Math.PI,
  'π': Math.PI,
  e: Math.E,
  tau: Math.PI * 2,
  'τ': Math.PI * 2,
  phi: (1 + Math.sqrt(5)) / 2,
  'φ': (1 + Math.sqrt(5)) / 2,
};

const FUNCTIONS: Readonly<Record<string, MathFunctionSpec>> = {
  sqrt: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! < 0) throw new Error('Raiz quadrada de número negativo não é real.');
      return Math.sqrt(x!);
    },
  },
  cbrt: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.cbrt(x!),
  },
  abs: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.abs(x!),
  },
  round: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.round(x!),
  },
  floor: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.floor(x!),
  },
  ceil: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.ceil(x!),
  },
  sin: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.sin(x!),
  },
  cos: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.cos(x!),
  },
  tan: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.tan(x!),
  },
  asin: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! < -1 || x! > 1) throw new Error('asin requer valor entre -1 e 1.');
      return Math.asin(x!);
    },
  },
  acos: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! < -1 || x! > 1) throw new Error('acos requer valor entre -1 e 1.');
      return Math.acos(x!);
    },
  },
  atan: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.atan(x!),
  },
  log: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! <= 0) throw new Error('log requer número positivo.');
      return Math.log10(x!);
    },
  },
  ln: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! <= 0) throw new Error('ln requer número positivo.');
      return Math.log(x!);
    },
  },
  log2: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => {
      if (x! <= 0) throw new Error('log2 requer número positivo.');
      return Math.log2(x!);
    },
  },
  exp: {
    minArgs: 1,
    maxArgs: 1,
    invoke: ([x]) => Math.exp(x!),
  },
  pow: {
    minArgs: 2,
    maxArgs: 2,
    invoke: ([a, b]) => Math.pow(a!, b!),
  },
  min: {
    minArgs: 1,
    maxArgs: Number.POSITIVE_INFINITY,
    invoke: (args) => Math.min(...args),
  },
  max: {
    minArgs: 1,
    maxArgs: Number.POSITIVE_INFINITY,
    invoke: (args) => Math.max(...args),
  },
};

const MULTI_ARG_FUNCTIONS = new Set<string>(['pow', 'min', 'max']);

function normalizeNumber(value: number, context = 'Resultado inválido (NaN ou infinito).'): number {
  if (!Number.isFinite(value)) {
    throw new Error(context);
  }
  if (value === 0) {
    return 0;
  }
  if (Number.isInteger(value)) {
    return value;
  }
  const cleaned = Number(value.toPrecision(15));
  return cleaned === 0 ? 0 : cleaned;
}

function formatNumber(value: number): string {
  const normalized = normalizeNumber(value);
  if (normalized === 0) return '0';
  const abs = Math.abs(normalized);
  if (abs >= 1e15 || abs < 1e-6) {
    return normalized.toExponential(6).replace(/\.?0+e/, 'e');
  }
  return String(normalized);
}

function factorial(n: number): number {
  if (!Number.isInteger(n) || n < 0) {
    throw new Error('Fatorial requer número inteiro não negativo.');
  }
  if (n > MAX_FACTORIAL) {
    throw new Error(`Fatorial suportado apenas até ${MAX_FACTORIAL}.`);
  }
  let acc = 1;
  for (let i = 2; i <= n; i += 1) {
    acc *= i;
  }
  return normalizeNumber(acc, 'Fatorial excedeu o limite numérico.');
}

function isDigit(ch: string | undefined): boolean {
  return ch !== undefined && ch >= '0' && ch <= '9';
}

function isIdentStart(ch: string | undefined): boolean {
  if (ch === undefined) return false;
  return (
    (ch >= 'a' && ch <= 'z') ||
    (ch >= 'A' && ch <= 'Z') ||
    ch === '_' ||
    ch === 'π' ||
    ch === 'Π' ||
    ch === 'τ' ||
    ch === 'Τ' ||
    ch === 'φ' ||
    ch === 'Φ'
  );
}

function isIdentPart(ch: string | undefined): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

function readPrecedingIdent(input: string, parenIndex: number): string | null {
  let end = parenIndex - 1;
  while (end >= 0 && /\s/.test(input[end]!)) {
    end -= 1;
  }
  if (end < 0 || !isIdentPart(input[end])) return null;
  let start = end;
  while (start > 0 && isIdentPart(input[start - 1])) {
    start -= 1;
  }
  const ident = input.slice(start, end + 1);
  if (!isIdentStart(ident[0])) return null;
  return ident.toLowerCase();
}

function findMatchingParen(input: string, openIndex: number): number {
  let depth = 0;
  for (let i = openIndex; i < input.length; i += 1) {
    const ch = input[i];
    if (ch === '(') depth += 1;
    else if (ch === ')') {
      depth -= 1;
      if (depth === 0) return i;
    }
  }
  return input.length;
}

function isDecimalCommaCandidate(input: string, index: number): boolean {
  if (input[index] !== ',') return false;
  if (!isDigit(input[index - 1]) || !isDigit(input[index + 1])) return false;

  let left = index - 1;
  while (left >= 0 && isDigit(input[left])) left -= 1;
  if (
    left >= 0 &&
    (input[left] === '.' || (input[left] === ',' && isDigit(input[left - 1])))
  ) {
    return false;
  }

  let right = index + 1;
  while (right < input.length && isDigit(input[right])) right += 1;
  if (
    right < input.length &&
    (input[right] === '.' || (input[right] === ',' && isDigit(input[right + 1])))
  ) {
    return false;
  }

  return true;
}

function hasExplicitArgSeparator(input: string, start: number, end: number): boolean {
  let depth = 0;
  for (let i = start; i < end; i += 1) {
    const ch = input[i];
    if (ch === '(') {
      depth += 1;
    } else if (ch === ')') {
      depth -= 1;
    } else if (ch === ',' && depth === 0) {
      if (!isDecimalCommaCandidate(input, i)) {
        return true;
      }
    }
  }
  return false;
}

function normalizeExpression(raw: string): string {
  const asciiOps = raw
    .replace(/[×·]/g, '*')
    .replace(/÷/g, '/')
    .replace(/[−–]/g, '-');

  const out: string[] = [];
  const contextStack: { readonly allowDecimalComma: boolean }[] = [{ allowDecimalComma: true }];

  for (let i = 0; i < asciiOps.length; i += 1) {
    const ch = asciiOps[i]!;
    if (ch === '(') {
      const fnName = readPrecedingIdent(asciiOps, i);
      if (fnName !== null && MULTI_ARG_FUNCTIONS.has(fnName)) {
        const closeIndex = findMatchingParen(asciiOps, i);
        const allowDecimal = hasExplicitArgSeparator(asciiOps, i + 1, closeIndex);
        contextStack.push({ allowDecimalComma: allowDecimal });
      } else {
        contextStack.push({ allowDecimalComma: true });
      }
      out.push(ch);
    } else if (ch === ')') {
      if (contextStack.length > 1) {
        contextStack.pop();
      }
      out.push(ch);
    } else if (ch === ',') {
      const current = contextStack[contextStack.length - 1]!;
      if (current.allowDecimalComma && isDecimalCommaCandidate(asciiOps, i)) {
        out.push('.');
      } else {
        out.push(',');
      }
    } else {
      out.push(ch);
    }
  }

  return out.join('');
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i]!;

    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (isDigit(ch) || (ch === '.' && isDigit(input[i + 1]))) {
      const start = i;
      let hasDot = false;
      while (i < input.length && (isDigit(input[i]) || input[i] === '.')) {
        if (input[i] === '.') {
          if (hasDot) {
            throw new Error(`Número inválido próximo a "${input.slice(start, i + 2)}".`);
          }
          hasDot = true;
        }
        i += 1;
      }

      if (i < input.length && (input[i] === 'e' || input[i] === 'E')) {
        const next = input[i + 1];
        const afterNext = input[i + 2];
        const hasExponent =
          isDigit(next) || ((next === '+' || next === '-') && isDigit(afterNext));
        if (hasExponent) {
          i += 1;
          if (input[i] === '+' || input[i] === '-') {
            i += 1;
          }
          while (i < input.length && isDigit(input[i])) {
            i += 1;
          }
        }
      }

      const raw = input.slice(start, i);
      const value = Number(raw);
      if (!Number.isFinite(value)) {
        throw new Error(`Número inválido ou fora do limite: "${raw}".`);
      }
      tokens.push({ type: 'number', value, raw });
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      i += 1;
      while (i < input.length && isIdentPart(input[i])) {
        i += 1;
      }
      tokens.push({ type: 'ident', value: input.slice(start, i).toLowerCase() });
      continue;
    }

    if (ch === '*' && input[i + 1] === '*') {
      tokens.push({ type: 'op', value: '^' });
      i += 2;
      continue;
    }

    if (
      ch === '+' ||
      ch === '-' ||
      ch === '*' ||
      ch === '/' ||
      ch === '%' ||
      ch === '^' ||
      ch === '!'
    ) {
      tokens.push({ type: 'op', value: ch });
      i += 1;
      continue;
    }

    if (ch === '(') {
      tokens.push({ type: 'lparen' });
      i += 1;
      continue;
    }

    if (ch === ')') {
      tokens.push({ type: 'rparen' });
      i += 1;
      continue;
    }

    if (ch === ',') {
      tokens.push({ type: 'comma' });
      i += 1;
      continue;
    }

    throw new Error(`Caractere inválido na expressão: "${ch}".`);
  }

  tokens.push({ type: 'eof' });
  return tokens;
}

class MathParser {
  private readonly tokens: readonly Token[];
  private pos = 0;
  private parenDepth = 0;
  private recursionDepth = 0;

  constructor(tokens: readonly Token[]) {
    this.tokens = tokens;
  }

  parse(): number {
    const result = this.parseAdditive();
    const trailing = this.peek();
    if (trailing.type !== 'eof') {
      if (trailing.type === 'rparen') {
        throw new Error('Parêntese de fechamento sem abertura correspondente.');
      }
      throw new Error('Expressão inválida: há tokens inesperados.');
    }
    return normalizeNumber(result.value);
  }

  private peek(offset = 0): Token {
    return this.tokens[this.pos + offset] ?? { type: 'eof' };
  }

  private consume(): Token {
    const token = this.peek();
    if (this.pos < this.tokens.length - 1) {
      this.pos += 1;
    }
    return token;
  }

  private enterRecursion(): void {
    this.recursionDepth += 1;
    if (this.recursionDepth > MAX_RECURSION_DEPTH) {
      throw new Error('Expressão complexa demais.');
    }
  }

  private exitRecursion(): void {
    this.recursionDepth -= 1;
  }

  private isBinaryModulo(): boolean {
    const current = this.peek(0);
    if (current.type !== 'op' || current.value !== '%') return false;
    const next = this.peek(1);
    return next.type === 'number' || next.type === 'ident' || next.type === 'lparen';
  }

  private parseAdditive(): EvalNode {
    this.enterRecursion();
    try {
      let left = this.parseMultiplicative();
      while (true) {
        const next = this.peek();
        if (next.type !== 'op' || (next.value !== '+' && next.value !== '-')) {
          break;
        }
        const op = next.value;
        this.consume();
        const right = this.parseMultiplicative();

        if (right.isPercent && !left.isPercent) {
          const delta = left.value * right.value;
          left = {
            value: normalizeNumber(op === '+' ? left.value + delta : left.value - delta),
            isPercent: false,
          };
        } else {
          left = {
            value: normalizeNumber(op === '+' ? left.value + right.value : left.value - right.value),
            isPercent: left.isPercent && right.isPercent,
          };
        }
      }
      return left;
    } finally {
      this.exitRecursion();
    }
  }

  private parseMultiplicative(): EvalNode {
    this.enterRecursion();
    try {
      let left = this.parseUnary();
      while (true) {
        const next = this.peek();
        if (next.type === 'op' && (next.value === '*' || next.value === '/')) {
          const op = next.value;
          this.consume();
          const right = this.parseUnary();
          if (op === '/' && right.value === 0) {
            throw new Error('Divisão por zero.');
          }
          left = {
            value: normalizeNumber(op === '*' ? left.value * right.value : left.value / right.value),
            isPercent: false,
          };
          continue;
        }

        if (this.isBinaryModulo()) {
          this.consume();
          const right = this.parseUnary();
          if (right.value === 0) {
            throw new Error('Módulo por zero.');
          }
          left = {
            value: normalizeNumber(left.value % right.value),
            isPercent: false,
          };
          continue;
        }

        if (next.type === 'lparen' || next.type === 'ident') {
          const right = this.parseUnary();
          left = {
            value: normalizeNumber(left.value * right.value),
            isPercent: false,
          };
          continue;
        }

        break;
      }
      return left;
    } finally {
      this.exitRecursion();
    }
  }

  private parseUnary(): EvalNode {
    this.enterRecursion();
    try {
      const next = this.peek();
      if (next.type === 'op' && (next.value === '+' || next.value === '-')) {
        const op = next.value;
        this.consume();
        const operand = this.parseUnary();
        return {
          value: normalizeNumber(op === '-' ? -operand.value : operand.value),
          isPercent: operand.isPercent,
        };
      }
      return this.parsePower();
    } finally {
      this.exitRecursion();
    }
  }

  private parsePower(): EvalNode {
    this.enterRecursion();
    try {
      const base = this.parsePostfix();
      const next = this.peek();
      if (next.type === 'op' && next.value === '^') {
        this.consume();
        const exponent = this.parseUnary();
        const result = Math.pow(base.value, exponent.value);
        return {
          value: normalizeNumber(result, 'Resultado inválido ou fora do limite na potenciação.'),
          isPercent: false,
        };
      }
      return base;
    } finally {
      this.exitRecursion();
    }
  }

  private parsePostfix(): EvalNode {
    let node = this.parsePrimary();
    while (true) {
      const next = this.peek();
      if (next.type === 'op' && next.value === '!') {
        this.consume();
        node = { value: factorial(node.value), isPercent: false };
        continue;
      }
      if (next.type === 'op' && next.value === '%' && !this.isBinaryModulo()) {
        this.consume();
        node = { value: normalizeNumber(node.value / 100), isPercent: true };
        continue;
      }
      break;
    }
    return node;
  }

  private parsePrimary(): EvalNode {
    const token = this.peek();

    if (token.type === 'number') {
      this.consume();
      return { value: token.value, isPercent: false };
    }

    if (token.type === 'lparen') {
      this.consume();
      this.parenDepth += 1;
      if (this.parenDepth > MAX_PAREN_DEPTH) {
        throw new Error(`Profundidade máxima de parênteses (${MAX_PAREN_DEPTH}) excedida.`);
      }
      const inner = this.parseAdditive();
      if (this.peek().type !== 'rparen') {
        throw new Error('Parêntese não fechado.');
      }
      this.consume();
      this.parenDepth -= 1;
      return { value: inner.value, isPercent: false };
    }

    if (token.type === 'ident') {
      this.consume();
      const name = token.value;
      if (this.peek().type === 'lparen') {
        return this.parseFunctionCall(name);
      }
      const constant = CONSTANTS[name];
      if (constant !== undefined) {
        return { value: constant, isPercent: false };
      }
      if (FUNCTIONS[name] !== undefined) {
        throw new Error(`A função "${name}" requer parênteses.`);
      }
      throw new Error(`Identificador desconhecido: "${name}".`);
    }

    throw new Error('Expressão incompleta ou inesperada.');
  }

  private parseFunctionCall(name: string): EvalNode {
    const spec = FUNCTIONS[name];
    if (spec === undefined) {
      throw new Error(`Função desconhecida: "${name}".`);
    }

    this.consume(); // '('
    this.parenDepth += 1;
    if (this.parenDepth > MAX_PAREN_DEPTH) {
      throw new Error(`Profundidade máxima de parênteses (${MAX_PAREN_DEPTH}) excedida.`);
    }

    const args: number[] = [];
    if (this.peek().type !== 'rparen') {
      while (true) {
        const arg = this.parseAdditive();
        args.push(arg.value);
        if (this.peek().type === 'comma') {
          this.consume();
          continue;
        }
        break;
      }
    }

    if (this.peek().type !== 'rparen') {
      throw new Error(`Parêntese não fechado na chamada de "${name}".`);
    }
    this.consume(); // ')'
    this.parenDepth -= 1;

    if (args.length < spec.minArgs || args.length > spec.maxArgs) {
      const expected =
        spec.minArgs === spec.maxArgs
          ? `${spec.minArgs}`
          : spec.maxArgs === Number.POSITIVE_INFINITY
            ? `pelo menos ${spec.minArgs}`
            : `entre ${spec.minArgs} e ${spec.maxArgs}`;
      throw new Error(`A função "${name}" espera ${expected} argumento(s), recebeu ${args.length}.`);
    }

    const value = spec.invoke(args);
    return {
      value: normalizeNumber(value, `Resultado inválido na função "${name}".`),
      isPercent: false,
    };
  }
}

export function evaluateMath(expression: string): MathEvaluationResult {
  if (typeof expression !== 'string') {
    throw new Error('A expressão deve ser uma string.');
  }
  if (expression.length > MAX_EXPRESSION_LENGTH) {
    throw new Error(`Expressão excede o limite de ${MAX_EXPRESSION_LENGTH} caracteres.`);
  }
  const trimmed = expression.trim();
  if (trimmed.length === 0) {
    throw new Error('Expressão vazia.');
  }

  const normalized = normalizeExpression(trimmed.replace(/%\s+(?:de|of)\s+/gi, '% * '));
  const tokens = tokenize(normalized);
  const parser = new MathParser(tokens);
  const value = parser.parse();

  return {
    value,
    formatted: formatNumber(value),
  };
}

type UnitCategory = 'temperature' | 'length' | 'mass' | 'time' | 'data';

const CATEGORY_LABELS: Readonly<Record<UnitCategory, string>> = {
  temperature: 'temperatura',
  length: 'comprimento',
  mass: 'massa',
  time: 'tempo',
  data: 'dados',
};

type LinearUnitSpec = {
  readonly code: string;
  readonly label: string;
  readonly category: Exclude<UnitCategory, 'temperature'>;
  readonly toBase: number;
};

type TemperatureUnitSpec = {
  readonly code: 'c' | 'f' | 'k';
  readonly label: string;
  readonly category: 'temperature';
};

type UnitSpec = LinearUnitSpec | TemperatureUnitSpec;

const UNIT_SPECS: readonly (UnitSpec & { readonly aliases: readonly string[] })[] = [
  // Temperatura
  { code: 'c', label: '°C', category: 'temperature', aliases: ['c', '°c', 'ºc', 'celsius'] },
  { code: 'f', label: '°F', category: 'temperature', aliases: ['f', '°f', 'ºf', 'fahrenheit'] },
  { code: 'k', label: 'K', category: 'temperature', aliases: ['k', 'kelvin'] },

  // Comprimento (base: m)
  { code: 'mm', label: 'mm', category: 'length', toBase: 0.001, aliases: ['mm', 'milimetro', 'milimetros'] },
  { code: 'cm', label: 'cm', category: 'length', toBase: 0.01, aliases: ['cm', 'centimetro', 'centimetros'] },
  { code: 'm', label: 'm', category: 'length', toBase: 1, aliases: ['m', 'metro', 'metros', 'meter', 'meters'] },
  { code: 'km', label: 'km', category: 'length', toBase: 1000, aliases: ['km', 'quilometro', 'quilometros', 'kilometer', 'kilometers'] },
  { code: 'in', label: 'in', category: 'length', toBase: 0.0254, aliases: ['in', 'inch', 'inches', 'polegada', 'polegadas'] },
  { code: 'ft', label: 'ft', category: 'length', toBase: 0.3048, aliases: ['ft', 'foot', 'feet', 'pe', 'pes'] },
  { code: 'yd', label: 'yd', category: 'length', toBase: 0.9144, aliases: ['yd', 'yard', 'yards', 'jarda', 'jardas'] },
  { code: 'mi', label: 'mi', category: 'length', toBase: 1609.344, aliases: ['mi', 'mile', 'miles', 'milha', 'milhas'] },

  // Massa (base: g)
  { code: 'mg', label: 'mg', category: 'mass', toBase: 0.001, aliases: ['mg', 'miligrama', 'miligramas'] },
  { code: 'g', label: 'g', category: 'mass', toBase: 1, aliases: ['g', 'grama', 'gramas', 'gram', 'grams'] },
  { code: 'kg', label: 'kg', category: 'mass', toBase: 1000, aliases: ['kg', 'quilo', 'quilos', 'quilograma', 'quilogramas', 'kilogram', 'kilograms'] },
  { code: 't', label: 't', category: 'mass', toBase: 1_000_000, aliases: ['t', 'ton', 'tons', 'tonelada', 'toneladas'] },
  { code: 'oz', label: 'oz', category: 'mass', toBase: 28.349523125, aliases: ['oz', 'ounce', 'ounces', 'onca', 'oncas'] },
  { code: 'lb', label: 'lb', category: 'mass', toBase: 453.59237, aliases: ['lb', 'lbs', 'pound', 'pounds', 'libra', 'libras'] },

  // Tempo (base: s)
  { code: 'ms', label: 'ms', category: 'time', toBase: 0.001, aliases: ['ms', 'milissegundo', 'milissegundos'] },
  { code: 's', label: 's', category: 'time', toBase: 1, aliases: ['s', 'sec', 'secs', 'seg', 'segundo', 'segundos', 'second', 'seconds'] },
  { code: 'min', label: 'min', category: 'time', toBase: 60, aliases: ['min', 'mins', 'minuto', 'minutos', 'minute', 'minutes'] },
  { code: 'h', label: 'h', category: 'time', toBase: 3600, aliases: ['h', 'hr', 'hrs', 'hora', 'horas', 'hour', 'hours'] },
  { code: 'd', label: 'd', category: 'time', toBase: 86400, aliases: ['d', 'dia', 'dias', 'day', 'days'] },

  // Dados (base: b, potência de 1024)
  { code: 'b', label: 'B', category: 'data', toBase: 1, aliases: ['b', 'byte', 'bytes'] },
  { code: 'kb', label: 'KB', category: 'data', toBase: 1024, aliases: ['kb', 'kilobyte', 'kilobytes'] },
  { code: 'mb', label: 'MB', category: 'data', toBase: 1024 ** 2, aliases: ['mb', 'megabyte', 'megabytes'] },
  { code: 'gb', label: 'GB', category: 'data', toBase: 1024 ** 3, aliases: ['gb', 'gigabyte', 'gigabytes'] },
  { code: 'tb', label: 'TB', category: 'data', toBase: 1024 ** 4, aliases: ['tb', 'terabyte', 'terabytes'] },
];

const UNIT_LOOKUP: ReadonlyMap<string, UnitSpec> = (() => {
  const map = new Map<string, UnitSpec>();
  for (const spec of UNIT_SPECS) {
    for (const alias of spec.aliases) {
      map.set(alias, spec);
    }
  }
  return map;
})();

function normalizeUnitKey(unit: string): string {
  return unit
    .trim()
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function resolveUnit(raw: string, role: 'origem' | 'destino'): UnitSpec {
  if (typeof raw !== 'string' || raw.trim().length === 0) {
    throw new Error(`Unidade de ${role} inválida.`);
  }
  const key = normalizeUnitKey(raw);
  const spec = UNIT_LOOKUP.get(key);
  if (spec === undefined) {
    throw new Error(`Unidade de ${role} desconhecida: "${raw}".`);
  }
  return spec;
}

function convertTemperature(value: number, from: 'c' | 'f' | 'k', to: 'c' | 'f' | 'k'): number {
  if (from === to) return value;
  const celsius =
    from === 'c' ? value : from === 'f' ? (value - 32) * (5 / 9) : value - 273.15;
  if (to === 'c') return celsius;
  if (to === 'f') return celsius * (9 / 5) + 32;
  return celsius + 273.15;
}

export function convertUnit(value: number, from: string, to: string): UnitConversionResult {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error('Valor numérico inválido para conversão.');
  }

  const fromSpec = resolveUnit(from, 'origem');
  const toSpec = resolveUnit(to, 'destino');

  if (fromSpec.category !== toSpec.category) {
    throw new Error(
      `Não é possível converter "${fromSpec.code}" (${CATEGORY_LABELS[fromSpec.category]}) para "${toSpec.code}" (${CATEGORY_LABELS[toSpec.category]}).`,
    );
  }

  let rawResult: number;
  if (fromSpec.category === 'temperature' && toSpec.category === 'temperature') {
    rawResult = convertTemperature(value, fromSpec.code, toSpec.code);
  } else if (fromSpec.category !== 'temperature' && toSpec.category !== 'temperature') {
    rawResult = fromSpec.code === toSpec.code ? value : (value * fromSpec.toBase) / toSpec.toBase;
  } else {
    throw new Error('Categorias de unidade incompatíveis.');
  }

  const converted = normalizeNumber(rawResult, 'Resultado da conversão fora do limite.');

  return {
    value: converted,
    formatted: `${formatNumber(converted)} ${toSpec.label}`,
    from: fromSpec.code,
    to: toSpec.code,
  };
}

function parseNumericArg(raw: unknown): number | null {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) ? raw : null;
  }
  if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (trimmed.length === 0) return null;
    const parsed = Number(trimmed.replace(',', '.'));
    return Number.isFinite(parsed) ? parsed : null;
  }
  return null;
}

export const calcTool: ToolDefinition = {
  name: 'calculate',
  schema: {
    type: 'function',
    function: {
      name: 'calculate',
      description:
        'Avalia expressões matemáticas seguras (operadores, porcentagens, potências, fatorial, constantes e funções científicas) e/ou converte unidades de temperatura, comprimento, massa, tempo e dados.',
      parameters: {
        type: 'object',
        properties: {
          expression: {
            type: 'string',
            description:
              'Expressão matemática para avaliar (ex: "200 + 10%", "3,5 * 2", "sqrt(144) + 2^3", "5!").',
          },
          convert: {
            type: 'object',
            description: 'Conversão entre unidades da mesma categoria.',
            properties: {
              value: {
                type: 'number',
                description: 'Valor numérico a converter.',
              },
              from: {
                type: 'string',
                description:
                  'Unidade de origem (temperatura: c/f/k; comprimento: mm/cm/m/km/in/ft/yd/mi; massa: mg/g/kg/t/oz/lb; tempo: ms/s/min/h/d; dados: b/kb/mb/gb/tb).',
              },
              to: {
                type: 'string',
                description: 'Unidade de destino da mesma categoria.',
              },
            },
            required: ['value', 'from', 'to'],
          },
        },
      },
    },
  },
  async execute(args: Record<string, unknown>): Promise<ToolResult> {
    const hasExpression = args.expression !== undefined;
    const hasConvert = args.convert !== undefined;

    if (!hasExpression && !hasConvert) {
      return {
        ok: false,
        error: 'Informe "expression" para calcular ou "convert" para converter unidades.',
      };
    }

    try {
      let mathResult: (MathEvaluationResult & { readonly expression: string }) | undefined;
      if (hasExpression) {
        if (typeof args.expression !== 'string') {
          return { ok: false, error: 'O campo "expression" deve ser uma string.' };
        }
        const evaluated = evaluateMath(args.expression);
        mathResult = {
          expression: args.expression.trim(),
          ...evaluated,
        };
      }

      let convertResult: UnitConversionResult | undefined;
      if (hasConvert) {
        if (typeof args.convert !== 'object' || args.convert === null || Array.isArray(args.convert)) {
          return { ok: false, error: 'O campo "convert" deve ser um objeto com value, from e to.' };
        }
        const conv = args.convert as Record<string, unknown>;
        const numericValue =
          conv.value === undefined && mathResult !== undefined
            ? mathResult.value
            : parseNumericArg(conv.value);
        if (numericValue === null) {
          return { ok: false, error: 'O campo "convert.value" deve ser um número válido.' };
        }
        if (typeof conv.from !== 'string' || typeof conv.to !== 'string') {
          return { ok: false, error: 'Os campos "convert.from" e "convert.to" devem ser strings.' };
        }
        convertResult = convertUnit(numericValue, conv.from, conv.to);
      }

      if (mathResult !== undefined && convertResult !== undefined) {
        return {
          ok: true,
          data: {
            expression: mathResult,
            convert: convertResult,
          },
        };
      }

      return {
        ok: true,
        data: mathResult ?? convertResult,
      };
    } catch (error) {
      return {
        ok: false,
        error: error instanceof Error ? error.message : 'Erro ao executar cálculo.',
      };
    }
  },
};
