import { formatINR, type LicenceClassItem, type ReceiptResponse } from '@pulikkal/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  buildPdfFromJpeg,
  PAGE_HEIGHT_PX,
  PAGE_WIDTH_PX,
  receiptFileName,
  renderReceiptJpeg,
} from './receipt-pdf';

/** A stand-in JPEG: the start and end markers around bytes that look like PDF syntax and binary. */
const JPEG = Uint8Array.from([
  0xff,
  0xd8,
  0xff,
  0xe0,
  ...Array.from({ length: 400 }, (_, i) => (i * 37 + 11) % 256),
  ...new TextEncoder().encode('\nendstream\nendobj\n9 0 obj\n'),
  0xff,
  0xd9,
]);

/** One character per byte, so a string index is a byte offset. */
function asText(bytes: Uint8Array): string {
  let text = '';
  for (const byte of bytes) text += String.fromCharCode(byte);
  return text;
}

function indexOfBytes(haystack: Uint8Array, needle: Uint8Array): number {
  outer: for (let i = 0; i + needle.length <= haystack.length; i += 1) {
    for (let j = 0; j < needle.length; j += 1) if (haystack[i + j] !== needle[j]) continue outer;
    return i;
  }
  return -1;
}

/** Every xref entry is 20 bytes, object n starts at its offset, and startxref points at "xref". */
function expectXrefPointsAtObjects(text: string): void {
  const start = Number(/startxref\n(\d+)\n%%EOF$/.exec(text)?.[1]);
  expect(text.slice(start, start + 5)).toBe('xref\n');
  const head = /^xref\n0 (\d+)\n/.exec(text.slice(start));
  const count = Number(head?.[1]);
  expect(count).toBe(7);
  expect(text).toContain(`/Size ${count}`);
  const entries = text.slice(start + head![0].length, start + head![0].length + 20 * count);
  for (let n = 0; n < count; n += 1) {
    const entry = entries.slice(20 * n, 20 * n + 20);
    expect(entry).toMatch(/^\d{10} \d{5} [nf] \n$/);
    if (n === 0) continue;
    const offset = Number(entry.slice(0, 10));
    expect(text.slice(offset, offset + `${n} 0 obj\n`.length)).toBe(`${n} 0 obj\n`);
  }
}

describe('buildPdfFromJpeg', () => {
  const pdf = buildPdfFromJpeg(JPEG, 1748, 2480, 'Receipt PLK-R-000123');
  const text = asText(pdf);

  it('is a PDF 1.4 file that starts and ends as one', () => {
    expect(text.startsWith('%PDF-1.4\n%')).toBe(true);
    expect(text.endsWith('%%EOF')).toBe(true);
  });

  it('has one page, A5, that shows the image over the whole page', () => {
    expect(text.split('/Type /Page ').length - 1).toBe(1);
    expect(text).toContain('/MediaBox [0 0 419.53 595.28]');
    expect(text).toContain('q 419.53 0 0 595.28 0 0 cm /Im0 Do Q');
    expect(text).toContain(
      '/Subtype /Image /Width 1748 /Height 2480 /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
    );
  });

  it('embeds the JPEG bytes unchanged', () => {
    const at = indexOfBytes(pdf, JPEG);
    expect(at).toBeGreaterThan(0);
    expect(text.slice(at - 'stream\n'.length, at)).toBe('stream\n');
    expect(text.slice(at + JPEG.length, at + JPEG.length + '\nendstream'.length)).toBe(
      '\nendstream',
    );
  });

  it('has an xref table whose offsets point at every object, and startxref at the table', () => {
    expectXrefPointsAtObjects(text);
  });

  it('writes the real byte length of every stream in its /Length', () => {
    const streams = [...text.matchAll(/\/Length (\d+) >>\nstream\n/g)];
    expect(streams).toHaveLength(2); // the page contents and the image
    for (const match of streams) {
      const begin = match.index! + match[0].length;
      const length = Number(match[1]);
      expect(text.slice(begin + length, begin + length + '\nendstream\nendobj\n'.length)).toBe(
        '\nendstream\nendobj\n',
      );
    }
    expect(streams[1]![1]).toBe(String(JPEG.length));
  });

  it('keeps the file valid for a title with a non-ASCII character or brackets', () => {
    const odd = asText(buildPdfFromJpeg(JPEG, 10, 10, 'രസീത് (PLK) \\ ₹'));
    expect(/\/Title (<[0-9A-Fa-f]+>)/.exec(odd)?.[1]).toMatch(/^<FEFF[0-9A-Fa-f]+>$/);
    expectXrefPointsAtObjects(odd);
    // A plain title keeps its text, with the brackets escaped.
    const plain = asText(buildPdfFromJpeg(JPEG, 10, 10, 'Receipt (PLK)'));
    expect(plain).toContain('/Title (Receipt \\(PLK\\))');
  });
});

describe('receiptFileName', () => {
  it('names the file after the receipt number', () => {
    expect(receiptFileName('PLK-R-000123')).toBe('Receipt-PLK-R-000123.pdf');
  });

  it('keeps only A-Z a-z 0-9 . _ - and replaces the rest by -', () => {
    expect(receiptFileName('PLK R/9:1*')).toBe('Receipt-PLK-R-9-1-.pdf');
    expect(receiptFileName('A_b.c-1')).toBe('Receipt-A_b.c-1.pdf');
    expect(receiptFileName('രസീത്1')).toMatch(/^Receipt-[-]+1\.pdf$/);
  });
});

// ---------------------------------------------------------------------------------------------
// What the PDF shows: the canvas is replaced by a recorder, and the strings it was asked to draw
// are read back.
// ---------------------------------------------------------------------------------------------

interface Drawn {
  text: string;
  x: number;
  y: number;
}

const JPEG_STAND_IN = Uint8Array.of(0xff, 0xd8, 0xff, 0xd9);
const K = PAGE_WIDTH_PX / 559;

function installFakeCanvas(options: { roundRect?: boolean; blob?: boolean } = {}) {
  const drawn: Drawn[] = [];
  const calls: string[] = [];
  const state: Record<string, unknown> = { font: '10px sans-serif' };
  const ctx = new Proxy(
    {},
    {
      get(_target, name: string) {
        if (name === 'fillText') {
          return (text: string, x: number, y: number) => drawn.push({ text, x, y });
        }
        if (name === 'measureText') {
          // Half an em for every character.
          const size = Number(/([\d.]+)px/.exec(String(state.font))?.[1] ?? 10);
          return (text: string) => ({ width: text.length * size * 0.5 });
        }
        if (name === 'roundRect' && options.roundRect === false) return undefined;
        if (name in state) return state[name];
        return () => {
          calls.push(name);
        };
      },
      set(_target, name: string, value: unknown) {
        state[name] = value;
        return true;
      },
    },
  );
  const canvas = {
    width: 0,
    height: 0,
    getContext: () => ctx,
    toBlob: (done: (blob: Blob | null) => void) =>
      done(
        options.blob === false
          ? null
          : ({ arrayBuffer: async () => JPEG_STAND_IN } as unknown as Blob),
      ),
  };
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation(((tag: string) =>
    tag === 'canvas' ? canvas : create(tag)) as typeof document.createElement);
  return { drawn, calls, canvas, texts: () => drawn.map((d) => d.text) };
}

function receipt(
  payment: Partial<ReceiptResponse['payment']> = {},
  branch: Partial<ReceiptResponse['branch']> = {},
): ReceiptResponse {
  return {
    payment: {
      id: 1,
      kind: 'payment',
      receipt_no: 'PLK-R-000123',
      student: { id: 2, code: 'PLK-00002', name: 'Rahul Menon', whatsapp: '9000000002' },
      amount_paise: 200000,
      method: 'cash',
      reference: null,
      note: null,
      paid_on: '2026-12-15',
      opening: false,
      created_at: '2026-12-15T06:00:00Z',
      created_by_name: 'Priya',
      voided_at: null,
      voided_by_name: null,
      void_reason: null,
      collected_by: null,
      handed_over_on: null,
      ...payment,
    },
    money: {
      total_fee_paise: 1000000,
      paid_paise: 500000,
      balance_paise: 500000,
      payment_status: 'partial',
    },
    branch: { name: 'Pulikkal Motor Driving School', address: '', phone: '', ...branch },
    student: {
      code: 'PLK-00002',
      name: 'Rahul Menon',
      category: 'learning_licence',
      licence_class: 'LMV',
      whatsapp: '9000000002',
    },
  };
}

const LMV: LicenceClassItem = {
  code: 'LMV',
  label: 'LMV (Car)',
  fee_learning_licence_paise: 1000000,
  fee_learning_paise: 300000,
  fee_licence_only_paise: 500000,
  extra_class_fee_paise: 50000,
  active: true,
};

describe('renderReceiptJpeg', () => {
  let logoDecode: () => Promise<void>;
  let fontsLoad: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    logoDecode = () => Promise.resolve();
    class FakeImage {
      src = '';
      decode() {
        return logoDecode();
      }
    }
    vi.stubGlobal('Image', FakeImage);
    fontsLoad = vi.fn().mockResolvedValue([]);
    Object.defineProperty(document, 'fonts', {
      value: { load: fontsLoad, ready: Promise.resolve() },
      configurable: true,
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
    delete (document as unknown as { fonts?: unknown }).fonts;
  });

  it('draws a payment: header, student box, amount, money row and footer', async () => {
    const { texts, calls, canvas } = installFakeCanvas();
    const jpeg = await renderReceiptJpeg(receipt(), { licenceClasses: [LMV] });

    expect(jpeg).toEqual(JPEG_STAND_IN);
    expect(texts()).toEqual(
      expect.arrayContaining([
        'PULIKKAL MOTOR DRIVING SCHOOL',
        'RECEIPT',
        'PLK-R-000123',
        '15 Dec 2026',
        'STUDENT',
        'Rahul Menon',
        'PLK-00002',
        'Learning + Licence',
        'LMV (Car)',
        'Fee payment',
        'Cash',
        formatINR(200000),
        'TOTAL FEE',
        formatINR(1000000),
        'PAID TO DATE',
        'BALANCE',
        'Received by Priya',
        'This is a computer-generated receipt.',
      ]),
    );
    expect(texts()).toContain('₹2,000');
    expect(texts().filter((t) => t === formatINR(500000))).toHaveLength(2); // paid and balance
    expect(texts()).not.toContain('CANCELLED');
    expect(texts().some((t) => t.startsWith('Cancelled on'))).toBe(false);
    expect(calls).toContain('drawImage'); // the logo
    expect(canvas.width).toBe(0); // the canvas is freed
  });

  it('draws a refund with the minus sign, and its note', async () => {
    const { texts } = installFakeCanvas();
    await renderReceiptJpeg(receipt({ kind: 'refund', note: 'Fee adjustment refund' }));

    expect(texts()).toEqual(
      expect.arrayContaining([
        'REFUND RECEIPT',
        'Refund',
        `\u2212${formatINR(200000)}`,
        'Fee adjustment refund',
      ]),
    );
    expect(texts()).not.toContain('Fee payment');
  });

  it('draws a cancelled receipt: the word, the box with the IST date of the cancellation', async () => {
    const { texts } = installFakeCanvas();
    await renderReceiptJpeg(
      receipt({
        reference: 'UPI-REF-77',
        voided_at: '2026-12-28T20:00:00Z', // 01:30 on 29 December in India
        voided_by_name: 'Voider Name',
        void_reason: 'Wrong student selected',
      }),
    );

    expect(texts()).toContain('CANCELLED');
    expect(texts()).toContain('Cancelled on 29 Dec 2026 by Voider Name: Wrong student selected');
    expect(texts()).toContain('Cash · UPI-REF-77');
    // Every character of the receipt is asked of the font loader, the reference and the name too.
    expect(fontsLoad).toHaveBeenCalled();
    for (const [, sample] of fontsLoad.mock.calls) {
      expect(sample).toContain('UPI-REF-77');
      expect(sample).toContain('Voider Name');
      expect(sample).toContain('Wrong student selected');
    }
  });

  it('gives up on a logo that never loads after about 6 s, and draws without it', async () => {
    vi.useFakeTimers();
    logoDecode = () => new Promise(() => {});
    const { texts, calls } = installFakeCanvas();
    const done = vi.fn();
    const rendering = renderReceiptJpeg(receipt()).then(done);

    await vi.advanceTimersByTimeAsync(5_999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await rendering;
    expect(done).toHaveBeenCalledTimes(1);
    expect(calls).not.toContain('drawImage');
    expect(texts()).toContain('RECEIPT');
  });

  it('gives up on fonts that never load after about 6 s, and draws with what there is', async () => {
    vi.useFakeTimers();
    fontsLoad.mockReturnValue(new Promise(() => {}));
    const { texts } = installFakeCanvas();
    const done = vi.fn();
    const rendering = renderReceiptJpeg(receipt()).then(done);

    await vi.advanceTimersByTimeAsync(5_999);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await rendering;
    expect(texts()).toContain('PULIKKAL MOTOR DRIVING SCHOOL');
  });

  it('cuts a 500-character note and a 200-character reason, so the footer stays on the page', async () => {
    const note = Array.from({ length: 140 }, (_, i) => `n${i}`).join(' ');
    const reason = Array.from({ length: 60 }, (_, i) => `r${i}`).join(' ');
    expect(note.length).toBeGreaterThan(500);
    expect(reason.length).toBeGreaterThan(200);
    const { drawn, texts } = installFakeCanvas();
    await renderReceiptJpeg(
      receipt({
        note,
        voided_at: '2026-12-28T20:00:00Z',
        voided_by_name: 'Owner',
        void_reason: reason,
      }),
    );

    const noteLines = texts().filter((t) => /^n\d/.test(t));
    expect(noteLines.length).toBeGreaterThan(0);
    expect(noteLines.length).toBeLessThanOrEqual(4);
    expect(noteLines.at(-1)).toMatch(/…$/);
    const reasonLines = texts().filter((t) => /^(Cancelled on|r\d)/.test(t));
    expect(reasonLines.length).toBeLessThanOrEqual(3);
    expect(reasonLines.at(-1)).toMatch(/…$/);

    const footer = drawn.find((d) => d.text === 'Received by Priya');
    expect(footer).toBeDefined();
    expect(footer!.y).toBeLessThan(PAGE_HEIGHT_PX - 20 * K);
    // Nothing at all is drawn below the page.
    expect(drawn.every((d) => d.y >= 0 && d.y < PAGE_HEIGHT_PX)).toBe(true);
  });

  it('draws without roundRect (older browsers) by a path of its own', async () => {
    const { calls, texts } = installFakeCanvas({ roundRect: false });
    await renderReceiptJpeg(receipt());
    expect(calls).toContain('arcTo');
    expect(texts()).toContain('RECEIPT');
  });

  it('frees the canvas even when the picture cannot be made', async () => {
    const { canvas } = installFakeCanvas({ blob: false });
    await expect(renderReceiptJpeg(receipt())).rejects.toThrow('Could not turn the receipt');
    expect(canvas.width).toBe(0);
    expect(canvas.height).toBe(0);
  });
});
