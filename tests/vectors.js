/** Decode vectors from §8.2 of the spec: [instruction word, canonical assembly]. */
export const DECODE_VECTORS = [
  [0x00500093, 'addi x1, x0, 5'],
  [0x002081b3, 'add x3, x1, x2'],
  [0x402081b3, 'sub x3, x1, x2'],
  [0x00812283, 'lw x5, 8(x2)'],
  [0xfff58503, 'lb x10, -1(x11)'],
  [0x00512623, 'sw x5, 12(x2)'],
  [0x80112023, 'sw x1, -2048(x2)'],
  [0xfe208ce3, 'beq x1, x2, -8'],
  [0x7e000fe3, 'beq x0, x0, 4094'],
  [0x80000063, 'beq x0, x0, -4096'],
  [0x123452b7, 'lui x5, 0x12345'],
  [0xffffffb7, 'lui x31, 0xfffff'],
  [0x00001517, 'auipc x10, 0x1'],
  [0x010000ef, 'jal x1, 16'],
  [0xffdff06f, 'jal x0, -4'],
  [0x7ffff06f, 'jal x0, 1048574'],
  [0x8000006f, 'jal x0, -1048576'],
  [0x00008067, 'jalr x0, 0(x1)'],
  [0xfff00093, 'addi x1, x0, -1'],
  [0x7ff00093, 'addi x1, x0, 2047'],
  [0x80000093, 'addi x1, x0, -2048'],
  [0x40315093, 'srai x1, x2, 3'],
];

/** Encode vectors from §8.3: [input, expected word, canonical form of the input]. */
export const ENCODE_VECTORS = [
  ['addi x1, x0, 5', 0x00500093, 'addi x1, x0, 5'],
  ['ADD   x3,x1 ,  x2', 0x002081b3, 'add x3, x1, x2'],
  ['addi t0, zero, 5', 0x00500293, 'addi x5, x0, 5'],
  ['lw a0, 0(sp)', 0x00012503, 'lw x10, 0(x2)'],
  ['addi x1, x0, 0x10', 0x01000093, 'addi x1, x0, 16'],
  ['sw x1, -2048(x2)', 0x80112023, 'sw x1, -2048(x2)'],
  ['beq x1, x2, -8', 0xfe208ce3, 'beq x1, x2, -8'],
  ['jal x0, -4', 0xffdff06f, 'jal x0, -4'],
  ['lui x31, 0xfffff', 0xffffffb7, 'lui x31, 0xfffff'],
  ['srai x1, x2, 3', 0x40315093, 'srai x1, x2, 3'],
];

/** Runs a function that should throw and returns the error for inspection. */
export function captureError(run) {
  try {
    run();
  } catch (error) {
    return error;
  }
  throw new Error('Expected an error, but none was thrown.');
}
