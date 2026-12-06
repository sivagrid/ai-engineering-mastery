/** Synthetic clustered vectors (more realistic than uniform noise: real embeddings form clusters). */
export function clusteredVectors(n: number, dims: number, clusters = 20, spread = 0.35, seed = 7): Float32Array[] {
  let s = seed >>> 0;
  const rand = () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const gauss = () => Math.sqrt(-2 * Math.log(Math.max(rand(), 1e-12))) * Math.cos(2 * Math.PI * rand());
  const centers = Array.from({ length: clusters }, () => Float32Array.from({ length: dims }, gauss));
  return Array.from({ length: n }, () => {
    const c = centers[Math.floor(rand() * clusters)]!;
    return Float32Array.from(c, (x) => x + spread * gauss());
  });
}
