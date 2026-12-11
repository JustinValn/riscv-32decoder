import { describe, expect, it } from 'vitest';
import { decode } from '../src/core/decoder.js';
import { formatAssembly, formatBinary, formatHex, formatRegister } from '../src/core/format.js';

describe('formatHex', () => {
  it.each([
    [0xfe208ce3, '0xFE208CE3'],
    [0x00500093, '0x00500093'],
    [-8, '0xFFFFFFF8'],
    [0, '0x00000000'],
  ])('formats %i', (word, expected) => {
    expect(formatHex(word)).toBe(expected);
  });
});

describe('formatBinary', () => {
  it.each([
    ['R', 0x002081b3, '0000000 00010 00001 000 00011 0110011'],
    ['I', 0x00500093, '0000000 00101 00000 000 00001 0010011'],
    ['S', 0x00512623, '0000000 00101 00010 010 01100 0100011'],
    ['B', 0xfe208ce3, '1111111 00010 00001 000 11001 1100011'],
    ['U', 0x123452b7, '00010010001101000101 00101 0110111'],
    ['J', 0x010000ef, '00000001000000000000 00001 1101111'],
  ])('groups %s-type by field', (_, word, expected) => {
    expect(formatBinary(decode(word))).toBe(expected);
  });
});

describe('register names', () => {
  it('uses x names by default', () => {
    expect(formatAssembly(decode(0x00812283))).toBe('lw x5, 8(x2)');
  });

  it('uses ABI names when enabled', () => {
    expect(formatAssembly(decode(0x00812283), { abiNames: true })).toBe('lw t0, 8(sp)');
    expect(formatAssembly(decode(0x00008067), { abiNames: true })).toBe('jalr zero, 0(ra)');
  });

  it('names all 32 registers as in R3.5', () => {
    const names = Array.from({ length: 32 }, (_, number) => formatRegister(number, true));
    expect(names.join(' ')).toBe(
      'zero ra sp gp tp t0 t1 t2 s0 s1 a0 a1 a2 a3 a4 a5 a6 a7 ' +
        's2 s3 s4 s5 s6 s7 s8 s9 s10 s11 t3 t4 t5 t6',
    );
    expect(formatRegister(31)).toBe('x31');
  });
});

describe('U-type immediates', () => {
  it.each([
    [0x00000037, 'lui x0, 0x0'],
    [0xffffffb7, 'lui x31, 0xfffff'],
  ])('uses lowercase hex without leading zeros for %i', (word, expected) => {
    expect(formatAssembly(decode(word))).toBe(expected);
  });
});
