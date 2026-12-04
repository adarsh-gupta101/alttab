/* BigInt number theory for the RSA / Shor tools. Everything here is exact; nothing is sent anywhere. */

export const abs = (a: bigint) => (a < 0n ? -a : a);

export function gcd(a: bigint, b: bigint): bigint {
  a = abs(a);
  b = abs(b);
  while (b) [a, b] = [b, a % b];
  return a;
}

export function modPow(base: bigint, exp: bigint, mod: bigint): bigint {
  if (mod === 1n) return 0n;
  let r = 1n;
  base %= mod;
  if (base < 0n) base += mod;
  while (exp > 0n) {
    if (exp & 1n) r = (r * base) % mod;
    base = (base * base) % mod;
    exp >>= 1n;
  }
  return r;
}

export function modInv(a: bigint, m: bigint): bigint {
  let [r0, r1] = [((a % m) + m) % m, m];
  let [s0, s1] = [1n, 0n];
  while (r1) {
    const q = r0 / r1;
    [r0, r1] = [r1, r0 - q * r1];
    [s0, s1] = [s1, s0 - q * s1];
  }
  if (r0 !== 1n) throw new Error("No modular inverse (values are not coprime).");
  return ((s0 % m) + m) % m;
}

export function isqrt(n: bigint): bigint {
  if (n < 0n) throw new Error("negative");
  if (n < 2n) return n;
  // integer Newton iteration from an over-estimate; decreases monotonically to floor(√n)
  let x = 1n << BigInt((bitLength(n) >> 1) + 1);
  for (;;) {
    const y = (x + n / x) >> 1n;
    if (y >= x) return x;
    x = y;
  }
}

export const bitLength = (n: bigint) => (n === 0n ? 0 : n.toString(2).length);

export function randomBigInt(bits: number): bigint {
  const bytes = crypto.getRandomValues(new Uint8Array(Math.ceil(bits / 8)));
  let n = 0n;
  for (const b of bytes) n = (n << 8n) | BigInt(b);
  return n & ((1n << BigInt(bits)) - 1n);
}

/** Random integer in [lo, hi). */
export function randomBelow(lo: bigint, hi: bigint): bigint {
  const span = hi - lo;
  const bits = bitLength(span) + 16;
  return lo + (randomBigInt(bits) % span);
}

const SMALL_PRIMES = (() => {
  const out: number[] = [];
  const sieve = new Uint8Array(2000);
  for (let i = 2; i < 2000; i++) {
    if (sieve[i]) continue;
    out.push(i);
    for (let j = i * i; j < 2000; j += i) sieve[j] = 1;
  }
  return out;
})();
export const smallPrimes = () => SMALL_PRIMES;

export function isProbablePrime(n: bigint, rounds = 24): boolean {
  if (n < 2n) return false;
  for (const p of SMALL_PRIMES) {
    const bp = BigInt(p);
    if (n === bp) return true;
    if (n % bp === 0n) return false;
  }
  let d = n - 1n;
  let s = 0;
  while (!(d & 1n)) {
    d >>= 1n;
    s++;
  }
  outer: for (let i = 0; i < rounds; i++) {
    const a = randomBelow(2n, n - 2n);
    let x = modPow(a, d, n);
    if (x === 1n || x === n - 1n) continue;
    for (let r = 1; r < s; r++) {
      x = (x * x) % n;
      if (x === n - 1n) continue outer;
    }
    return false;
  }
  return true;
}

export function randomPrime(bits: number): bigint {
  for (;;) {
    // top two bits set so p*q has exactly 2*bits bits; odd
    const c = randomBigInt(bits) | (3n << BigInt(bits - 2)) | 1n;
    if (isProbablePrime(c)) return c;
  }
}

export type RsaKey = { n: bigint; e: bigint; p: bigint; q: bigint; d: bigint; bits: number };

export function makeRsaKey(bits: number, e = 65537n): RsaKey {
  const half = Math.ceil(bits / 2);
  for (;;) {
    const p = randomPrime(half);
    const q = randomPrime(bits - half);
    if (p === q) continue;
    const phi = (p - 1n) * (q - 1n);
    let ee = e;
    if (gcd(ee, phi) !== 1n) {
      if (bits > 24) continue;
      ee = 3n;
      while (gcd(ee, phi) !== 1n) ee += 2n;
    }
    const n = p * q;
    return { n, e: ee, p, q, d: modInv(ee, phi), bits: bitLength(n) };
  }
}

/* ───────────── factoring, cooperative (yields to the UI) ───────────── */

export type Progress = { iterations: number; method: string };
type Opts = { signal?: AbortSignal; onProgress?: (p: Progress) => void; budgetMs?: number };

const tick = () => new Promise((r) => setTimeout(r, 0));

/** Trial division by small primes. */
export function trialDivide(n: bigint): bigint | null {
  for (const p of SMALL_PRIMES) {
    const bp = BigInt(p);
    if (bp * bp > n) break;
    if (n % bp === 0n) return bp;
  }
  return null;
}

// quadratic residues mod 64 and 63: cheap filters that reject most non-squares before a full isqrt
const QR64 = new Uint8Array(64);
const QR63 = new Uint8Array(63);
for (let i = 0; i < 64; i++) QR64[(i * i) % 64] = 1;
for (let i = 0; i < 63; i++) QR63[(i * i) % 63] = 1;

/** Fermat's method: fast when p and q are close together (a classic key-generation bug). */
export async function fermat(n: bigint, maxSteps: number, o: Opts = {}): Promise<bigint | null> {
  if (!(n & 1n)) return 2n;
  let a = isqrt(n);
  if (a * a < n) a++;
  for (let i = 0; i < maxSteps; i++) {
    const b2 = a * a - n;
    const b = QR64[Number(b2 & 63n)] && QR63[Number(b2 % 63n)] ? isqrt(b2) : -1n;
    if (b >= 0n && b * b === b2) {
      const f = a - b;
      return f > 1n && f < n ? f : null;
    }
    a++;
    if ((i & 4095) === 4095) {
      o.onProgress?.({ iterations: i, method: "fermat" });
      if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
      await tick();
    }
  }
  return null;
}

/** Pollard's rho, Brent's variant with batched gcds. Expected ~√p steps for the smallest factor p. */
export async function pollardRho(n: bigint, o: Opts = {}): Promise<bigint> {
  if (!(n & 1n)) return 2n;
  const small = trialDivide(n);
  if (small) return small;
  let total = 0;
  let last = performance.now();
  for (let attempt = 0; ; attempt++) {
    const c = randomBelow(1n, n - 1n);
    const f = (x: bigint) => (x * x + c) % n;
    let y = randomBelow(0n, n);
    const m = 128;
    let g = 1n, r = 1, q = 1n, x = 0n, ys = 0n;
    while (g === 1n) {
      x = y;
      for (let i = 0; i < r; i++) y = f(y);
      let k = 0;
      while (k < r && g === 1n) {
        ys = y;
        const lim = Math.min(m, r - k);
        for (let i = 0; i < lim; i++) {
          y = f(y);
          q = (q * abs(x - y)) % n;
        }
        g = gcd(q, n);
        k += m;
        total += lim;
        if (performance.now() - last > 30) {
          o.onProgress?.({ iterations: total, method: "rho" });
          if (o.signal?.aborted) throw new DOMException("Stopped", "AbortError");
          await tick();
          last = performance.now();
        }
      }
      r *= 2;
    }
    if (g === n) {
      do {
        ys = f(ys);
        g = gcd(abs(x - ys), n);
      } while (g === 1n);
    }
    if (g !== n) {
      o.onProgress?.({ iterations: total, method: "rho" });
      return g;
    }
  }
}

/* ───────────── continued fractions (Shor's classical post-processing) ───────────── */

/** Convergents p/q of y/Q, as [p, q] pairs. */
export function convergents(y: number, Q: number): [number, number][] {
  const out: [number, number][] = [];
  let [a, b] = [y, Q];
  let [p0, p1] = [0, 1];
  let [q0, q1] = [1, 0];
  while (b) {
    const t = Math.floor(a / b);
    [p0, p1] = [p1, t * p1 + p0];
    [q0, q1] = [q1, t * q1 + q0];
    out.push([p1, q1]);
    [a, b] = [b, a - t * b];
  }
  return out;
}

/** Multiplicative order of a mod N (small N only). */
export function order(a: number, N: number): number {
  let x = a % N;
  for (let r = 1; r <= N; r++) {
    if (x === 1) return r;
    x = (x * a) % N;
  }
  return 0;
}

/* ───────────── work estimates ───────────── */

/** log2 of the GNFS heuristic cost L_n[1/3, (64/9)^(1/3)] for an n-bit modulus. */
export function gnfsLog2(bits: number): number {
  const lnN = bits * Math.LN2;
  const c = Math.cbrt(64 / 9);
  return (c * Math.cbrt(lnN) * Math.cbrt(Math.log(lnN) ** 2)) / Math.LN2;
}

/** Human duration from seconds, scaling up to "10^x years". */
export function humanSeconds(s: number): string {
  if (!Number.isFinite(s)) return "forever";
  if (s < 1e-3) return "instantly";
  if (s < 1) return `${(s * 1000).toFixed(0)} ms`;
  const units: [number, string][] = [[60, "seconds"], [60, "minutes"], [24, "hours"], [365.25, "days"]];
  let v = s;
  for (const [k, name] of units) {
    if (v < k) return `${v < 10 ? v.toFixed(1) : Math.round(v)} ${name}`;
    v /= k;
  }
  if (v < 1e3) return `${v < 10 ? v.toFixed(1) : Math.round(v)} years`;
  if (v < 1e6) return `${Math.round(v / 1e3)} thousand years`;
  if (v < 1e9) return `${Math.round(v / 1e6)} million years`;
  if (v < 1e12) return `${Math.round(v / 1e9)} billion years`;
  return `10^${Math.floor(Math.log10(v))} years`;
}

/** Same as humanSeconds but takes log10(seconds), for values far beyond float range. */
export function humanLog10Seconds(l10: number): string {
  if (l10 < 15) return humanSeconds(10 ** l10);
  const years = l10 - Math.log10(31557600);
  return `10^${Math.floor(years)} years`;
}
