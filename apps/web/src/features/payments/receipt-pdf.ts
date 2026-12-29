/**
 * The receipt as a PDF file, made in the browser (D-039: the server makes no PDF, and no library
 * is added). The receipt is drawn on a canvas, so the browser's own text shaping renders any script
 * (student names can be Malayalam) and the rupee sign; the canvas becomes a JPEG; the JPEG is wrapped
 * in a one-page PDF 1.4 file. Loaded only when a button of SCR-RECEIPT is pressed.
 */
import {
  colors,
  formatDate,
  formatINR,
  studentCategoryLabel,
  type LicenceClassItem,
  type ReceiptResponse,
} from '@pulikkal/shared';
import { licenceClassLabel } from '../students/labels';
import { PAYMENT_METHOD_LABELS } from './labels';

// ---------------------------------------------------------------------------------------------
// PDF writer
// ---------------------------------------------------------------------------------------------

const A5_WIDTH_PT = 419.53;
const A5_HEIGHT_PT = 595.28;
const utf8 = new TextEncoder();

/** `(text)` for plain ASCII, else the UTF-16 hex form, so any title keeps the file valid. */
function pdfString(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return `(${text.replace(/[\\()]/g, '\\$&')})`;
  let hex = 'FEFF';
  for (let i = 0; i < text.length; i += 1) hex += text.charCodeAt(i).toString(16).padStart(4, '0');
  return `<${hex}>`;
}

/**
 * A one-page A5 PDF 1.4 file that shows `jpeg` over the whole page. The JPEG bytes are embedded
 * unchanged (DCTDecode); every other part is ASCII, written with exact byte offsets.
 */
export function buildPdfFromJpeg(
  jpeg: Uint8Array,
  widthPx: number,
  heightPx: number,
  title: string,
): Uint8Array<ArrayBuffer> {
  const chunks: Uint8Array[] = [];
  const offsets: number[] = [];
  let length = 0;
  const add = (...parts: (string | Uint8Array)[]) => {
    for (const part of parts) {
      const bytes = typeof part === 'string' ? utf8.encode(part) : part;
      chunks.push(bytes);
      length += bytes.length;
    }
  };
  const object = (n: number, entries: string, stream?: Uint8Array) => {
    offsets[n] = length;
    add(`${n} 0 obj\n<< ${entries}${stream ? ` /Length ${stream.length}` : ''} >>\n`);
    if (stream) add('stream\n', stream, '\nendstream\n');
    add('endobj\n');
  };

  // The second line of binary bytes tells transfer programs that the file is not text.
  add('%PDF-1.4\n%', Uint8Array.of(0xe2, 0xe3, 0xcf, 0xd3), '\n');
  object(1, '/Type /Catalog /Pages 2 0 R');
  object(2, '/Type /Pages /Kids [3 0 R] /Count 1');
  object(
    3,
    `/Type /Page /Parent 2 0 R /MediaBox [0 0 ${A5_WIDTH_PT} ${A5_HEIGHT_PT}] ` +
      '/Resources << /XObject << /Im0 5 0 R >> >> /Contents 4 0 R',
  );
  object(4, '', utf8.encode(`q ${A5_WIDTH_PT} 0 0 ${A5_HEIGHT_PT} 0 0 cm /Im0 Do Q`));
  object(
    5,
    `/Type /XObject /Subtype /Image /Width ${widthPx} /Height ${heightPx} ` +
      '/ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode',
    jpeg,
  );
  object(6, `/Title ${pdfString(title)} /Producer (Pulikkal Motor Driving School)`);

  const xref = length;
  add(`xref\n0 ${offsets.length}\n0000000000 65535 f \n`);
  for (let n = 1; n < offsets.length; n += 1) {
    add(`${String(offsets[n]).padStart(10, '0')} 00000 n \n`);
  }
  add(`trailer\n<< /Size ${offsets.length} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF`);

  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) {
    out.set(chunk, at);
    at += chunk.length;
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

/** A5 at 300 dpi. */
export const PAGE_WIDTH_PX = 1748;
export const PAGE_HEIGHT_PX = 2480;

// Layout is written in the CSS pixels of the 148 mm sheet on screen (559 px wide), so the numbers
// can be read against SCR-RECEIPT; `K` turns them into canvas pixels. No canvas transform is used,
// because the browser measures tiny scaled fonts less exactly than real ones.
const W = 559;
const M = 38; // the 10 mm print margin
const CW = W - 2 * M;
const K = PAGE_WIDTH_PX / W;

const BODY = '"Inter", "Noto Sans Malayalam", ui-sans-serif, system-ui, sans-serif';
const DISPLAY = '"Barlow Condensed", "Inter", "Noto Sans Malayalam", sans-serif';

type Ctx = CanvasRenderingContext2D;

interface Style {
  size: number;
  weight?: number;
  display?: boolean;
  color: string;
  /** Letter spacing in em. */
  tracking?: number;
}

// A long note or reason is cut (with "…") so the receipt always fits on its one page.
const MAX_NOTE_LINES = 4;
const MAX_REASON_LINES = 3;
/** Fonts and the logo may take this long; after that the receipt is drawn with what there is. */
const GIVE_UP_MS = 6000;

const LABEL: Style = { size: 11, weight: 600, color: colors.textMuted, tracking: 0.04 };

function setStyle(ctx: Ctx, s: Style, align: CanvasTextAlign = 'left'): void {
  ctx.font = `${s.weight ?? 400} ${s.size * K}px ${s.display ? DISPLAY : BODY}`;
  ctx.letterSpacing = `${(s.tracking ?? 0) * s.size * K}px`;
  ctx.fillStyle = s.color;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
}

/** Width of one line in sheet pixels. */
function measure(ctx: Ctx, text: string, s: Style): number {
  setStyle(ctx, s);
  return ctx.measureText(text).width / K;
}

/** Breaks `text` into lines of at most `maxW`; a word wider than a line is cut by characters. */
function wrap(ctx: Ctx, text: string, maxW: number, s: Style): string[] {
  setStyle(ctx, s);
  const fits = (t: string) => ctx.measureText(t).width / K <= maxW;
  const lines: string[] = [];
  let line = '';
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = line ? `${line} ${word}` : word;
    if (fits(next)) {
      line = next;
      continue;
    }
    if (line) lines.push(line);
    let chars = Array.from(word);
    while (chars.length > 1 && !fits(chars.join(''))) {
      let n = chars.length - 1;
      while (n > 1 && !fits(chars.slice(0, n).join(''))) n -= 1;
      lines.push(chars.slice(0, n).join(''));
      chars = chars.slice(n);
    }
    line = chars.join('');
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [''];
}

/** Draws lines of equal height from `top`, and returns the y below the last one. */
function drawLines(
  ctx: Ctx,
  lines: string[],
  x: number,
  top: number,
  lineHeight: number,
  s: Style,
  align: CanvasTextAlign = 'left',
): number {
  setStyle(ctx, s, align);
  lines.forEach((line, i) => ctx.fillText(line, x * K, (top + lineHeight * (i + 0.5)) * K));
  return top + lineHeight * lines.length;
}

/** Adds a rounded rectangle to the path; `roundRect` is missing in older browsers. */
function roundedRect(ctx: Ctx, x: number, y: number, w: number, h: number, r: number): void {
  if (typeof ctx.roundRect === 'function') {
    ctx.roundRect(x, y, w, h, r);
    return;
  }
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

/** Keeps the first `max` lines; when text is cut, the last line ends with "…" and still fits. */
function clamp(ctx: Ctx, lines: string[], max: number, maxW: number, s: Style): string[] {
  if (lines.length <= max) return lines;
  setStyle(ctx, s);
  const chars = Array.from(lines[max - 1]!);
  while (chars.length > 0 && ctx.measureText(`${chars.join('')}…`).width / K > maxW) chars.pop();
  return [...lines.slice(0, max - 1), `${chars.join('').trimEnd()}…`];
}

function box(ctx: Ctx, y: number, h: number, fill: string | null, stroke: string): void {
  ctx.beginPath();
  roundedRect(ctx, M * K, y * K, CW * K, h * K, 8 * K);
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  ctx.lineWidth = K;
  ctx.strokeStyle = stroke;
  ctx.stroke();
}

function drawHeader(
  ctx: Ctx,
  branch: ReceiptResponse['branch'],
  logo: HTMLImageElement | null,
  top: number,
): number {
  let y = top;
  if (logo) {
    const r = 28;
    ctx.save();
    ctx.beginPath();
    ctx.arc((W / 2) * K, (y + r) * K, r * K, 0, Math.PI * 2);
    ctx.clip();
    ctx.drawImage(logo, (W / 2 - r) * K, y * K, 2 * r * K, 2 * r * K);
    ctx.restore();
    y += 2 * r + 8;
  }
  const name: Style = { size: 26, weight: 700, display: true, color: colors.text, tracking: 0.02 };
  y = drawLines(
    ctx,
    wrap(ctx, branch.name.toUpperCase(), CW, name),
    W / 2,
    y,
    28.6,
    name,
    'center',
  );
  const contact = [branch.address, branch.phone].filter(Boolean).join(' · ');
  if (contact) {
    const s: Style = { size: 12, color: colors.textSecondary };
    y = drawLines(ctx, wrap(ctx, contact, CW, s), W / 2, y + 8, 16.8, s, 'center');
  }
  // CMP-LaneDivider: 16 px dash, 12 px gap, 2 px thick.
  y += 16;
  ctx.strokeStyle = colors.border;
  ctx.lineWidth = 2 * K;
  ctx.setLineDash([16 * K, 12 * K]);
  ctx.beginPath();
  ctx.moveTo(M * K, (y + 1) * K);
  ctx.lineTo((W - M) * K, (y + 1) * K);
  ctx.stroke();
  ctx.setLineDash([]);
  return y + 2 + 16;
}

function drawTitleRow(ctx: Ctx, payment: ReceiptResponse['payment'], top: number): number {
  const title: Style = { size: 20, weight: 700, display: true, color: colors.text, tracking: 0.04 };
  drawLines(ctx, [payment.kind === 'refund' ? 'REFUND RECEIPT' : 'RECEIPT'], M, top, 24, title);
  drawLines(
    ctx,
    [payment.receipt_no],
    W - M,
    top,
    18,
    { size: 13, weight: 700, color: colors.text },
    'right',
  );
  drawLines(
    ctx,
    [formatDate(payment.paid_on)],
    W - M,
    top + 18,
    18,
    { size: 13, color: colors.textSecondary },
    'right',
  );
  return top + 36;
}

function drawStudentBox(
  ctx: Ctx,
  student: ReceiptResponse['student'],
  classes: LicenceClassItem[] | undefined,
  top: number,
): number {
  const PAD = 14;
  const GAP = 8;
  const colW = (CW - 2 * PAD - GAP) / 2;
  const cell = (label: string, value: string, weight: number) => {
    const s: Style = { size: 13, weight, color: colors.text };
    return { label, s, lines: wrap(ctx, value, colW, s) };
  };
  const rows = [
    [cell('Student', student.name, 600), cell('Code', student.code, 500)],
    [
      cell('Type', studentCategoryLabel(student.category), 400),
      cell('Licence class', licenceClassLabel(student.licence_class, classes), 400),
    ],
  ];
  const heights = rows.map((pair) => 17 + 18 * Math.max(...pair.map((c) => c.lines.length)));
  const h = 2 * PAD + heights[0]! + GAP + heights[1]!;
  box(ctx, top, h, colors.subtle, colors.border);
  let y = top + PAD;
  rows.forEach((pair, i) => {
    pair.forEach((c, j) => {
      const x = M + PAD + j * (colW + GAP);
      drawLines(ctx, [c.label.toUpperCase()], x, y, 15, LABEL);
      drawLines(ctx, c.lines, x, y + 17, 18, c.s);
    });
    y += heights[i]! + GAP;
  });
  return top + h;
}

function drawPaymentBox(
  ctx: Ctx,
  { payment, money }: Pick<ReceiptResponse, 'payment' | 'money'>,
  top: number,
): number {
  const PX = 16;
  const PY = 12;
  const inner = CW - 2 * PX;
  const cancelled = payment.voided_at !== null;
  const refund = payment.kind === 'refund';

  const amount = refund ? `−${formatINR(payment.amount_paise)}` : formatINR(payment.amount_paise);
  const amountStyle: Style = {
    size: 18,
    weight: 700,
    color: cancelled ? colors.textMuted : colors.text,
  };
  const amountW = measure(ctx, amount, amountStyle);

  const leftW = inner - amountW - 12;
  const methodStyle: Style = { size: 12, color: colors.textSecondary };
  const noteStyle: Style = { size: 12, color: colors.textMuted };
  const method = wrap(
    ctx,
    `${PAYMENT_METHOD_LABELS[payment.method]}${payment.reference ? ` · ${payment.reference}` : ''}`,
    leftW,
    methodStyle,
  );
  const note = payment.note
    ? clamp(ctx, wrap(ctx, payment.note, leftW, noteStyle), MAX_NOTE_LINES, leftW, noteStyle)
    : [];
  const leftH = 20 + 17 * method.length + (note.length > 0 ? 4 + 17 * note.length : 0);
  const topH = 2 * PY + Math.max(leftH, 27);
  const statsH = 2 * PY + 17 + 2 + 17;
  const h = topH + statsH;

  // Grey lower part, cut to the rounded corners, then the border and the line between the parts.
  ctx.save();
  ctx.beginPath();
  roundedRect(ctx, M * K, top * K, CW * K, h * K, 8 * K);
  ctx.clip();
  ctx.fillStyle = colors.subtle;
  ctx.fillRect(M * K, (top + topH) * K, CW * K, statsH * K);
  ctx.restore();
  box(ctx, top, h, null, colors.border);
  ctx.fillStyle = colors.border;
  ctx.fillRect(M * K, (top + topH) * K - K / 2, CW * K, K);

  const x = M + PX;
  let y = drawLines(ctx, [refund ? 'Refund' : 'Fee payment'], x, top + PY, 20, {
    size: 14,
    weight: 600,
    color: colors.text,
  });
  y = drawLines(ctx, method, x, y, 17, methodStyle);
  if (note.length > 0) drawLines(ctx, note, x, y + 4, 17, noteStyle);

  const right = W - M - PX;
  drawLines(ctx, [amount], right, top + PY, 27, amountStyle, 'right');
  if (cancelled) {
    ctx.fillStyle = colors.textMuted;
    ctx.fillRect((right - amountW) * K, (top + PY + 13.5) * K - K / 2, amountW * K, 1.5 * K);
  }

  const colW = (inner - 2 * 8) / 3;
  const stats: [string, number, string][] = [
    ['Total fee', money.total_fee_paise, colors.text],
    ['Paid to date', money.paid_paise, colors.successText],
    ['Balance', money.balance_paise, colors.dangerText],
  ];
  stats.forEach(([label, paise, color], i) => {
    const cx = x + i * (colW + 8) + colW / 2;
    const labelStyle: Style = { size: 12, weight: 600, color: colors.textMuted, tracking: 0.03 };
    drawLines(ctx, [label.toUpperCase()], cx, top + topH + PY, 17, labelStyle, 'center');
    drawLines(
      ctx,
      [formatINR(paise)],
      cx,
      top + topH + PY + 19,
      17,
      { size: 12, weight: 700, color },
      'center',
    );
  });
  return top + h;
}

function drawCancelledNote(ctx: Ctx, payment: ReceiptResponse['payment'], top: number): number {
  const s: Style = { size: 13, weight: 500, color: colors.dangerText };
  const message =
    `Cancelled on ${formatDate(payment.voided_at ?? payment.paid_on)} by ` +
    `${payment.voided_by_name ?? 'Staff'}: ${payment.void_reason ?? ''}`;
  const lines = clamp(ctx, wrap(ctx, message, CW - 28, s), MAX_REASON_LINES, CW - 28, s);
  const h = 20 + 18 * lines.length;
  box(ctx, top, h, colors.redSoft, colors.redBorder);
  drawLines(ctx, lines, M + 14, top + 10, 18, s);
  return top + h;
}

function drawFooter(ctx: Ctx, receivedBy: string, top: number): number {
  ctx.fillStyle = colors.border;
  ctx.fillRect(M * K, top * K, CW * K, K);
  const s: Style = { size: 12, color: colors.textSecondary };
  const left = `Received by ${receivedBy}`;
  const right = 'This is a computer-generated receipt.';
  const y = top + 1 + 16;
  if (measure(ctx, left, s) + measure(ctx, right, s) + 8 <= CW) {
    drawLines(ctx, [left], M, y, 17, s);
    drawLines(ctx, [right], W - M, y, 17, s, 'right');
    return y + 17;
  }
  return drawLines(ctx, [right], M, drawLines(ctx, wrap(ctx, left, CW, s), M, y, 17, s), 17, s);
}

/** The diagonal word across a cancelled receipt: red at 20% opacity. */
function drawWatermark(ctx: Ctx, centreY: number): void {
  ctx.save();
  ctx.translate((W / 2) * K, centreY * K);
  ctx.rotate((-25 * Math.PI) / 180);
  ctx.globalAlpha = 0.2;
  drawLines(
    ctx,
    ['CANCELLED'],
    0,
    -43,
    86,
    { size: 72, weight: 700, display: true, color: colors.red, tracking: 0.16 },
    'center',
  );
  ctx.restore();
}

/** `work`, or `fallback` when it fails or has not finished after GIVE_UP_MS. */
function orFallback<T>(work: Promise<T>, fallback: T): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<T>((resolve) => {
    timer = setTimeout(() => resolve(fallback), GIVE_UP_MS);
  });
  return Promise.race([work.catch(() => fallback), late]).finally(() => clearTimeout(timer));
}

async function loadLogo(): Promise<HTMLImageElement | null> {
  const image = new Image();
  image.src = '/brand/logo-256.webp';
  try {
    await image.decode();
    return image;
  } catch {
    return null; // draw the receipt without the logo rather than not at all
  }
}

/** The fonts the page already uses, loaded for every character the receipt shows. */
async function loadFonts(sample: string): Promise<void> {
  const faces = [
    '700 20px "Barlow Condensed"',
    ...[400, 500, 600, 700].map((w) => `${w} 13px Inter`),
  ];
  if (/[ഀ-ൿ]/.test(sample)) {
    await import('../../styles/malayalam-font.css').catch(() => undefined);
    faces.push('400 13px "Noto Sans Malayalam"', '600 13px "Noto Sans Malayalam"');
  }
  const text = `${sample}₹−0123456789`;
  await Promise.all(faces.map((face) => document.fonts.load(face, text).catch(() => [])));
  await document.fonts.ready;
}

/** Draws the receipt on an A5 canvas (1748 × 2480 px) and returns it as JPEG bytes. */
export async function renderReceiptJpeg(
  data: ReceiptResponse,
  opts: { licenceClasses?: LicenceClassItem[] } = {},
): Promise<Uint8Array<ArrayBuffer>> {
  const { payment, money, branch, student } = data;
  const sample = [
    branch.name,
    branch.address,
    student.name,
    payment.reference,
    payment.note,
    payment.voided_by_name,
    payment.void_reason,
    payment.created_by_name,
  ].join(' ');
  // A logo or a font that never arrives must not leave the person looking at a spinner.
  const [logo] = await Promise.all([
    orFallback(loadLogo(), null),
    orFallback(loadFonts(sample), undefined),
  ]);

  const canvas = document.createElement('canvas');
  try {
    canvas.width = PAGE_WIDTH_PX;
    canvas.height = PAGE_HEIGHT_PX;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('The canvas is not available.');

    ctx.fillStyle = colors.white;
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    let y = drawHeader(ctx, branch, logo, M);
    y = drawTitleRow(ctx, payment, y) + 20;
    y = drawStudentBox(ctx, student, opts.licenceClasses, y) + 20;
    y = drawPaymentBox(ctx, { payment, money }, y) + 20;
    if (payment.voided_at !== null) y = drawCancelledNote(ctx, payment, y) + 20;
    const end = drawFooter(ctx, payment.created_by_name, y);

    // On top of the boxes too (the screen hides part of the word behind them): a cancelled receipt
    // must be unmistakable on paper, and 20% red leaves the text under it readable.
    if (payment.voided_at !== null) drawWatermark(ctx, (M + end) / 2);

    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, 'image/jpeg', 0.92),
    );
    if (!blob) throw new Error('Could not turn the receipt into an image.');
    return new Uint8Array(await blob.arrayBuffer());
  } finally {
    // A 4 MP canvas is memory the browser may keep for a long time otherwise.
    canvas.width = canvas.height = 0;
  }
}

// ---------------------------------------------------------------------------------------------
// The file
// ---------------------------------------------------------------------------------------------

/** `Receipt-PLK-R-000123.pdf`: only A-Z a-z 0-9 . _ - are kept. */
export function receiptFileName(receiptNo: string): string {
  return `Receipt-${receiptNo.replace(/[^A-Za-z0-9._-]/g, '-')}.pdf`;
}

export async function makeReceiptPdf(
  data: ReceiptResponse,
  licenceClasses?: LicenceClassItem[],
): Promise<{ file: File; blob: Blob }> {
  const { receipt_no: receiptNo } = data.payment;
  const jpeg = await renderReceiptJpeg(data, { licenceClasses });
  const bytes = buildPdfFromJpeg(jpeg, PAGE_WIDTH_PX, PAGE_HEIGHT_PX, `Receipt ${receiptNo}`);
  const blob = new Blob([bytes], { type: 'application/pdf' });
  return { file: new File([blob], receiptFileName(receiptNo), { type: 'application/pdf' }), blob };
}
