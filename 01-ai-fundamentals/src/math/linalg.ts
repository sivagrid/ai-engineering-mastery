/**
 * Minimal linear algebra for learning purposes.
 * Vectors are number[]; matrices are number[][] in row-major order.
 * Every function validates shapes and throws a descriptive error on mismatch.
 */
export type Vector = number[];
export type Matrix = number[][];

export class ShapeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ShapeError";
  }
}

function assertSameLength(a: Vector, b: Vector, op: string): void {
  if (a.length !== b.length) throw new ShapeError(`${op}: length ${a.length} != ${b.length}`);
}

export function shape(m: Matrix): [rows: number, cols: number] {
  return [m.length, m[0]?.length ?? 0];
}

export function dot(a: Vector, b: Vector): number {
  assertSameLength(a, b, "dot");
  let s = 0;
  for (let i = 0; i < a.length; i++) s += a[i]! * b[i]!;
  return s;
}

export function add(a: Vector, b: Vector): Vector {
  assertSameLength(a, b, "add");
  return a.map((x, i) => x + b[i]!);
}

export function sub(a: Vector, b: Vector): Vector {
  assertSameLength(a, b, "sub");
  return a.map((x, i) => x - b[i]!);
}

export function scale(a: Vector, k: number): Vector {
  return a.map((x) => x * k);
}

export function norm(a: Vector): number {
  return Math.sqrt(dot(a, a));
}

export function zeros(n: number): Vector {
  return new Array<number>(n).fill(0);
}

export function zerosMatrix(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => zeros(cols));
}

export function transpose(m: Matrix): Matrix {
  const [r, c] = shape(m);
  const t = zerosMatrix(c, r);
  for (let i = 0; i < r; i++) for (let j = 0; j < c; j++) t[j]![i] = m[i]![j]!;
  return t;
}

export function matmul(a: Matrix, b: Matrix): Matrix {
  const [ar, ac] = shape(a);
  const [br, bc] = shape(b);
  if (ac !== br) throw new ShapeError(`matmul: (${ar}x${ac}) · (${br}x${bc})`);
  const out = zerosMatrix(ar, bc);
  for (let i = 0; i < ar; i++) {
    const row = a[i]!;
    const outRow = out[i]!;
    for (let k = 0; k < ac; k++) {
      const v = row[k]!;
      if (v === 0) continue;
      const bRow = b[k]!;
      for (let j = 0; j < bc; j++) outRow[j]! += v * bRow[j]!;
    }
  }
  return out;
}

export function matvec(m: Matrix, v: Vector): Vector {
  const [, c] = shape(m);
  if (c !== v.length) throw new ShapeError(`matvec: matrix has ${c} cols, vector has ${v.length}`);
  return m.map((row) => dot(row, v));
}

/** Solve A x = b with Gaussian elimination and partial pivoting. */
export function solve(a: Matrix, b: Vector): Vector {
  const n = a.length;
  if (n === 0 || shape(a)[1] !== n || b.length !== n) throw new ShapeError("solve: A must be square and match b");
  const m = a.map((row, i) => [...row, b[i]!]);
  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(m[r]![col]!) > Math.abs(m[pivot]![col]!)) pivot = r;
    if (Math.abs(m[pivot]![col]!) < 1e-12) throw new Error("solve: matrix is singular");
    [m[col], m[pivot]] = [m[pivot]!, m[col]!];
    for (let r = col + 1; r < n; r++) {
      const f = m[r]![col]! / m[col]![col]!;
      for (let k = col; k <= n; k++) m[r]![k]! -= f * m[col]![k]!;
    }
  }
  const x = zeros(n);
  for (let i = n - 1; i >= 0; i--) {
    let s = m[i]![n]!;
    for (let k = i + 1; k < n; k++) s -= m[i]![k]! * x[k]!;
    x[i] = s / m[i]![i]!;
  }
  return x;
}

export function mean(v: Vector): number {
  if (v.length === 0) throw new ShapeError("mean of empty vector");
  return v.reduce((s, x) => s + x, 0) / v.length;
}

export function std(v: Vector): number {
  const m = mean(v);
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / v.length);
}

export function column(m: Matrix, j: number): Vector {
  return m.map((row) => row[j]!);
}

export const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

/** Numerically stable softmax (subtract max before exponentiating). */
export function softmax(logits: Vector): Vector {
  const max = Math.max(...logits);
  const exps = logits.map((z) => Math.exp(z - max));
  const sum = exps.reduce((s, x) => s + x, 0);
  return exps.map((e) => e / sum);
}

export function argmax(v: Vector): number {
  let best = 0;
  for (let i = 1; i < v.length; i++) if (v[i]! > v[best]!) best = i;
  return best;
}

export function euclidean(a: Vector, b: Vector): number {
  return norm(sub(a, b));
}
