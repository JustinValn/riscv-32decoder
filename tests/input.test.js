import { describe, expect, it } from 'vitest';
import { DecodeError } from '../src/core/errors.js';
import { parseMachineCode } from '../src/core/input.js';
import { captureError } from './vectors.js';

const BINARY = '00000000010100000000000010010011';

describe('parseMachineCode', () => {
  it.each([
    ['0x00500093', 0x00500093],
    ['0X00500093', 0x00500093],
    ['00500093', 0x00500093],
    ['0xfe208ce3', 0xfe208ce3],
    ['0xFE208CE3', 0xfe208ce3],
    ['  0x00500093\t', 0x00500093],
    [`0b${BINARY}`, 0x00500093],
    [`0B${BINARY}`, 0x00500093],
    [BINARY, 0x00500093],
    ['1'.repeat(32), 0xffffffff],
    ['0000000 00101 00000 000 00001 0010011', 0x00500093],
    ['0000 0000 0101 0000 0000 0000 1001 0011', 0x00500093],
    ['00000000\t01010000  00000000\t10010011', 0x00500093],
    ['0b 0000000 00101 00000 000 00001 0010011', 0x00500093],
    ['1111111 00010 00001 000 11001 1100011', 0xfe208ce3],
  ])('parses %j', (text, expected) => {
    expect(parseMachineCode(text)).toBe(expected);
  });

  it('treats eight 0/1 digits without a prefix as hex (R2.4)', () => {
    expect(parseMachineCode('10010011')).toBe(0x10010011);
  });

  it.each(['', '   ', '\t'])('reports EMPTY for %j', (text) => {
    const error = captureError(() => parseMachineCode(text));
    expect(error).toBeInstanceOf(DecodeError);
    expect(error.code).toBe('EMPTY');
    expect(error.message).toBe('Enter an instruction.');
  });

  it.each([
    '0x1234',
    '0x0050009G',
    '0x0050_0093',
    '0x0050 0093',
    '0050 0093',
    '0000 0001',
    '0000000 00101 00000 000 00001 001001',
    '0000000 00101 00000 000 00001 00100111',
    '0000000_00101_00000_000_00001_0010011',
    '0x005000930',
    '0x',
    `0b${BINARY.slice(1)}`,
    `${BINARY}0`,
    `0x${BINARY}`,
    'addi x1, x0, 5',
  ])('reports BAD_FORMAT for %j', (text) => {
    const error = captureError(() => parseMachineCode(text));
    expect(error).toBeInstanceOf(DecodeError);
    expect(error.code).toBe('BAD_FORMAT');
    expect(error.message).toBe(
      'Enter exactly 8 hex digits (like 0x00500093) or 32 binary digits.',
    );
  });
});
