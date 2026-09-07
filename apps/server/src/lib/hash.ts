import { createHash } from 'node:crypto'

export function sha256Hex(input: string): string {
  return createHash('sha256').update(input, 'utf8').digest('hex')
}

/** FNV-1a 32 位（simhash 的基础哈希；seed 版本用于拼出 64 位） */
function fnv1a32(text: string, seed: number): number {
  let hash = seed >>> 0
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193) >>> 0
  }
  return hash >>> 0
}

const FNV_SEED_A = 0x811c9dc5
const FNV_SEED_B = 0x9747b28c

/**
 * 64 位 SimHash（标题近聚簇用，DATABASE_DESIGN §3.4 clusterKey）。
 * 字符 3-gram 兼顾中英文（CJK 单字即高区分度 n-gram）。
 * 返回 16 位 hex；低位 32 位来自 seed A，高位来自 seed B。
 */
export function simhash64(text: string): string {
  const weights = new Array<number>(64).fill(0)
  const normalized = text.toLowerCase().replace(/\s+/g, ' ').trim()
  for (let i = 0; i + 3 <= normalized.length; i++) {
    const gram = normalized.slice(i, i + 3)
    const lo = fnv1a32(gram, FNV_SEED_A)
    const hi = fnv1a32(gram, FNV_SEED_B)
    for (let bit = 0; bit < 32; bit++) {
      weights[bit] = (weights[bit] ?? 0) + (((lo >>> bit) & 1) === 1 ? 1 : -1)
      weights[32 + bit] = (weights[32 + bit] ?? 0) + (((hi >>> bit) & 1) === 1 ? 1 : -1)
    }
  }
  let lo = 0
  let hi = 0
  for (let bit = 0; bit < 32; bit++) {
    const loWeight = weights[bit] ?? 0
    const hiWeight = weights[32 + bit] ?? 0
    if (loWeight > 0) lo |= 1 << bit
    if (hiWeight > 0) hi |= 1 << bit
  }
  return (hi >>> 0).toString(16).padStart(8, '0') + (lo >>> 0).toString(16).padStart(8, '0')
}

/** 两个 16 位 hex simhash 的汉明距离（≤3 视为近似重复） */
export function hammingDistanceHex(a: string, b: string): number {
  const aHi = parseInt(a.slice(0, 8), 16)
  const aLo = parseInt(a.slice(8), 16)
  const bHi = parseInt(b.slice(0, 8), 16)
  const bLo = parseInt(b.slice(8), 16)
  let diff = (aHi ^ bHi) >>> 0
  let distance = 0
  while (diff) {
    diff &= diff - 1
    distance++
  }
  diff = (aLo ^ bLo) >>> 0
  while (diff) {
    diff &= diff - 1
    distance++
  }
  return distance
}

export const NEAR_DUP_MAX_HAMMING = 3
