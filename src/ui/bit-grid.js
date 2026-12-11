import { toBinary } from '../core/bits.js';
import { createElement } from './dom.js';

const CATEGORIES = [
  ['funct7', 'funct7'],
  ['rs2', 'rs2 (source register 2)'],
  ['rs1', 'rs1 (source register 1)'],
  ['funct3', 'funct3'],
  ['rd', 'rd (destination register)'],
  ['imm', 'immediate'],
  ['opcode', 'opcode'],
];

/** Formats a bit range, e.g. '11–7', or '31' for a single bit. */
export function formatRange(hi, lo) {
  return hi === lo ? `${hi}` : `${hi}–${lo}`;
}

/** Renders the cells and labels for instruction bits rowHi down to rowLo. */
function renderRow(decoded, rowHi, rowLo) {
  const bits = toBinary(decoded.word, 32);
  const indices = [];
  const cells = [];
  const labels = [];

  for (const { name, hi, lo, category } of decoded.fields) {
    const top = Math.min(hi, rowHi);
    const bottom = Math.max(lo, rowLo);
    if (top < bottom) {
      continue;
    }
    for (let bit = top; bit >= bottom; bit -= 1) {
      const edge = bit === top && bit !== rowHi ? ' field-start' : '';
      indices.push(createElement('span', { class: 'bit-index' }, `${bit}`));
      cells.push(
        createElement('span', { class: `bit${edge}`, 'data-category': category }, bits[31 - bit]),
      );
    }
    labels.push(
      createElement(
        'span',
        {
          class: 'field-label',
          'data-category': category,
          style: `grid-column: span ${top - bottom + 1}`,
        },
        // A field that wraps onto the second row repeats only its short name
        // there ('imm', not 'imm[31:12]'), because few cells are left for it.
        top === hi ? name : name.split('[')[0],
      ),
    );
  }

  const row = createElement('div', { class: 'bit-row' }, ...indices, ...cells, ...labels);
  row.style.setProperty('--columns', rowHi - rowLo + 1);
  return row;
}

/**
 * Renders the 32-bit grid and its legend.
 * @param {object} decoded DecodedInstruction.
 * @param {boolean} narrow Use two rows of 16 bits instead of one row of 32.
 * @returns {HTMLElement}
 */
export function renderBitGrid(decoded, narrow) {
  const rows = narrow
    ? [renderRow(decoded, 31, 16), renderRow(decoded, 15, 0)]
    : [renderRow(decoded, 31, 0)];
  const summary = decoded.fields
    .map(({ name, hi, lo, value }) => `${name}, bits ${formatRange(hi, lo)}: ${toBinary(value, hi - lo + 1)}`)
    .join('; ');
  const used = new Set(decoded.fields.map((field) => field.category));
  const legend = CATEGORIES.filter(([category]) => used.has(category)).map(([category, label]) =>
    createElement(
      'li',
      {},
      createElement('span', { class: 'swatch', 'data-category': category, 'aria-hidden': 'true' }),
      label,
    ),
  );
  return createElement(
    'div',
    { class: 'bit-grid' },
    // Screen readers get one summary instead of 32 separate digits.
    createElement('div', { role: 'img', 'aria-label': `Bit layout. ${summary}` }, ...rows),
    createElement('ul', { class: 'legend', 'aria-label': 'Field colors' }, ...legend),
  );
}
