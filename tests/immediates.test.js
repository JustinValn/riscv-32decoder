import { describe, expect, it } from 'vitest';
import { decode } from '../src/core/decoder.js';
import {
  explainImmediate,
  extractImmediate,
  insertImmediate,
  signExtend,
} from '../src/core/immediates.js';

describe('signExtend', () => {
  it.each([
    [0x7ff, 11, 2047],
    [0x800, 11, -2048],
    [0xfff, 11, -1],
    [0x1000, 12, -4096],
    [0x100000, 20, -1048576],
    [0xffffffff, 31, -1],
  ])('extends %i from bit %i', (value, signBit, expected) => {
    expect(signExtend(value, signBit)).toBe(expected);
  });
});

// Words contain only immediate bits, worked out by hand from R3.3.
const CASES = [
  ['I', 0x00000000, 0],
  ['I', 0x7ff00000, 2047],
  ['I', 0x80000000, -2048],
  ['I', 0xfff00000, -1],
  ['I_SHAMT', 0x00000000, 0],
  ['I_SHAMT', 0x01f00000, 31],
  ['S', 0x7e000f80, 2047],
  ['S', 0x80000000, -2048],
  ['S', 0xfe000f80, -1],
  ['S', 0x00000600, 12],
  ['B', 0x7e000f80, 4094],
  ['B', 0x80000000, -4096],
  ['B', 0xfe000f80, -2],
  ['B', 0x00000080, 2048],
  ['U', 0x00000000, 0],
  ['U', 0xfffff000, 0xfffff],
  ['U', 0x80000000, 0x80000],
  ['J', 0x7ffff000, 1048574],
  ['J', 0x80000000, -1048576],
  ['J', 0xfffff000, -2],
  ['J', 0x00100000, 2048],
  ['J', 0x00001000, 4096],
];

describe('immediate extraction and insertion', () => {
  it.each(CASES)('%s: extracts from %i', (layout, word, imm) => {
    expect(extractImmediate(word, layout).imm).toBe(imm);
  });

  it.each(CASES)('%s: extraction ignores all other bits of %i', (layout, word, imm) => {
    const nonImmediateBits = ~insertImmediate(-1, layout);
    expect(extractImmediate(word | nonImmediateBits, layout).imm).toBe(imm);
  });

  it.each(CASES)('%s: inserts to %i', (layout, word, imm) => {
    expect(insertImmediate(imm, layout) >>> 0).toBe(word);
  });

  it('has no immediate for R-type', () => {
    expect(extractImmediate(0xffffffff, 'R')).toEqual({ imm: null, immSegments: [] });
  });
});

describe('immediate segments and explanation (R5.5)', () => {
  it('lists the B-type segments in R3.3 order', () => {
    expect(decode(0xfe208ce3).immSegments).toEqual([
      { immHi: 12, immLo: 12, instHi: 31, instLo: 31, bits: '1' },
      { immHi: 11, immLo: 11, instHi: 7, instLo: 7, bits: '1' },
      { immHi: 10, immLo: 5, instHi: 30, instLo: 25, bits: '111111' },
      { immHi: 4, immLo: 1, instHi: 11, instLo: 8, bits: '1100' },
    ]);
  });

  it('lists the J-type segments in R3.3 order', () => {
    const ranges = decode(0x010000ef).immSegments.map((segment) => [
      segment.immHi, segment.immLo, segment.instHi, segment.instLo, segment.bits,
    ]);
    expect(ranges).toEqual([
      [20, 20, 31, 31, '0'],
      [19, 12, 19, 12, '00000000'],
      [11, 11, 20, 20, '0'],
      [10, 1, 30, 21, '0000001000'],
    ]);
  });

  it('shows the implicit low zero and the sign extension of a B-type immediate', () => {
    expect(explainImmediate(decode(0xfe208ce3))).toEqual({
      kind: 'imm',
      assembled: '1111111111000',
      implicitLowBits: 1,
      extended: '11111111111111111111111111111000',
      value: -8,
    });
  });

  it('shows an S-type immediate with no implicit bits', () => {
    expect(explainImmediate(decode(0x00512623))).toEqual({
      kind: 'imm',
      assembled: '000000001100',
      implicitLowBits: 0,
      extended: '00000000000000000000000000001100',
      value: 12,
    });
  });

  it('shows the 12 zero-filled low bits of a U-type immediate', () => {
    expect(explainImmediate(decode(0xffffffb7))).toEqual({
      kind: 'imm',
      assembled: '11111111111111111111000000000000',
      implicitLowBits: 12,
      extended: null,
      value: -4096,
    });
  });

  it('shows a shift amount as unsigned', () => {
    expect(explainImmediate(decode(0x41f15093))).toEqual({ kind: 'shamt', bits: '11111', value: 31 });
  });

  it('returns null for R-type', () => {
    expect(explainImmediate(decode(0x002081b3))).toBeNull();
  });
});
