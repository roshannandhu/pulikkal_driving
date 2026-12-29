import { formatDate } from '@pulikkal/shared/dates';
import { formatINR } from '@pulikkal/shared/money';
import { studentCategoryLabel } from '@pulikkal/shared/student-rules';
import { colors } from '@pulikkal/shared/tokens';
import type { Payment, StudentCategory } from '@pulikkal/shared/types';
import type { PDFFont, PDFPage } from 'pdf-lib';
import { createBranchDb } from '../db/client';
import { findJoinedPaymentByUid } from '../modules/payments/queries';
import { getBranchSettings } from '../modules/settings/service';
import { computeStudentMoney } from '../modules/students/mappers';

/**
 * The receipt PDF that goes with a `payment_received` WhatsApp message (D-134, BR-WA-65). Drawn on the
 * server when the gateway fetches EP-GW-05, kept nowhere. One A5 page with the content of the printed
 * receipt (D-125 point 1) without the logo: English, "Rs.", the built-in Helvetica (WinAnsi). The library
 * shapes no text and that font has no Malayalam, so any character it cannot draw is printed as "?".
 */

export interface ReceiptData {
  payment: Payment;
  money: { total_fee_paise: number; paid_paise: number; balance_paise: number };
  branch: { name: string; address: string; phone: string };
  student: { code: string; name: string; category: StudentCategory; licence_class: string };
}

/** `Receipt-PLK-R-000123.pdf`: only A-Z a-z 0-9 . _ - are kept (D-125, the same rule as the browser). */
export function receiptFileName(receiptNo: string): string {
  return `Receipt-${receiptNo.replace(/[^A-Za-z0-9._-]/g, '-')}.pdf`;
}

/** The figures of EP-PAY-04 for one payment of this branch's database; null when the payment is not there. */
export async function loadReceipt(d1: D1Database, paymentUid: string): Promise<ReceiptData | null> {
  const payment = await findJoinedPaymentByUid(d1, paymentUid);
  if (!payment) return null;
  const [student, settings] = await Promise.all([
    d1
      .prepare(
        'SELECT category, licence_class, total_fee_paise, paid_paise FROM students WHERE id = ?1',
      )
      .bind(payment.student.id)
      .first<{
        category: StudentCategory;
        licence_class: string;
        total_fee_paise: number;
        paid_paise: number;
      }>(),
    getBranchSettings(createBranchDb(d1)),
  ]);
  if (!student) return null;
  const licenceClass =
    settings.licence_classes.find((c) => c.code === student.licence_class)?.label ??
    student.licence_class;
  return {
    payment,
    money: computeStudentMoney(student.total_fee_paise, student.paid_paise),
    branch: settings.profile,
    student: {
      code: payment.student.code,
      name: payment.student.name,
      category: student.category,
      licence_class: licenceClass,
    },
  };
}

/** Loads and draws the receipt of one payment, or null when this branch has no such payment. */
export async function buildReceiptPdf(
  d1: D1Database,
  paymentUid: string,
): Promise<{ bytes: Uint8Array; fileName: string } | null> {
  const data = await loadReceipt(d1, paymentUid);
  if (!data) return null;
  return {
    bytes: await renderReceiptPdf(data),
    fileName: receiptFileName(data.payment.receipt_no),
  };
}

// ---------------------------------------------------------------------------------------------
// Drawing
// ---------------------------------------------------------------------------------------------

const W = 419.53; // A5 in points
const H = 595.28;
const M = 32;
const CW = W - 2 * M;
const MAX_NOTE_LINES = 4;
const MAX_REASON_LINES = 3;

function rupees(paise: number): string {
  return `${paise < 0 ? '-' : ''}Rs. ${formatINR(Math.abs(paise), { showSymbol: false })}`;
}

export async function renderReceiptPdf(data: ReceiptData): Promise<Uint8Array> {
  // Loaded on the first receipt only, so the library stays out of every other request's start-up.
  const { degrees, PDFDocument, rgb, StandardFonts } = await import('pdf-lib');
  const hex = (value: string) => {
    const n = Number.parseInt(value.slice(1), 16);
    return rgb(((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255);
  };
  const { payment, money, branch, student } = data;
  const doc = await PDFDocument.create();
  doc.setTitle(`Receipt ${payment.receipt_no}`);
  const page = doc.addPage([W, H]);
  const regular = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const drawable = new Set(regular.getCharacterSet());

  /** The text with every character the font cannot draw replaced by "?" (never throws). */
  const latin = (text: string): string =>
    Array.from(text.replace(/\s+/g, ' ').trim(), (ch) =>
      drawable.has(ch.codePointAt(0)!) ? ch : '?',
    ).join('');

  interface Style {
    font: PDFFont;
    size: number;
    color: string;
  }
  const width = (text: string, s: Style) => s.font.widthOfTextAtSize(text, s.size);

  /** Lines no wider than `maxW`; a word longer than a line is cut between characters. */
  const wrap = (text: string, s: Style, maxW: number): string[] => {
    const lines: string[] = [];
    let line = '';
    for (const word of latin(text).split(' ')) {
      const joined = line ? `${line} ${word}` : word;
      if (width(joined, s) <= maxW) {
        line = joined;
        continue;
      }
      if (line) lines.push(line);
      line = '';
      for (const ch of word) {
        if (line && width(line + ch, s) > maxW) {
          lines.push(line);
          line = '';
        }
        line += ch;
      }
    }
    if (line) lines.push(line);
    return lines;
  };

  /** The first `max` lines; when text is cut, the last one ends with "…" and still fits. */
  const clamp = (lines: string[], max: number, s: Style, maxW: number): string[] => {
    if (lines.length <= max) return lines;
    let last = lines[max - 1]!;
    while (last && width(`${last}…`, s) > maxW) last = last.slice(0, -1);
    return [...lines.slice(0, max - 1), `${last.trimEnd()}…`];
  };

  /** Draws `lines` from `top` (distance from the page top) and returns the top of the next line. */
  const text = (
    target: PDFPage,
    lines: string[],
    x: number,
    top: number,
    lead: number,
    s: Style,
    align: 'left' | 'right' | 'center' = 'left',
  ): number => {
    let y = top;
    for (const line of lines) {
      const w = width(line, s);
      const left = align === 'left' ? x : align === 'right' ? x - w : x - w / 2;
      target.drawText(line, {
        x: left,
        y: H - y - s.size,
        size: s.size,
        font: s.font,
        color: hex(s.color),
      });
      y += lead;
    }
    return y;
  };

  const rect = (top: number, h: number, fill: string | null, stroke: string) =>
    page.drawRectangle({
      x: M,
      y: H - top - h,
      width: CW,
      height: h,
      color: fill ? hex(fill) : undefined,
      borderColor: hex(stroke),
      borderWidth: 0.75,
    });

  const cancelled = payment.voided_at !== null;
  const refund = payment.kind === 'refund';

  // Header: branch name, address and phone, then the dashed lane divider.
  let y = text(
    page,
    wrap(branch.name.toUpperCase(), { font: bold, size: 16, color: colors.text }, CW),
    W / 2,
    M,
    19,
    { font: bold, size: 16, color: colors.text },
    'center',
  );
  const contactStyle: Style = { font: regular, size: 8.5, color: colors.textSecondary };
  const contact = [branch.address, branch.phone].filter(Boolean).join(' · ');
  if (contact)
    y = text(page, wrap(contact, contactStyle, CW), W / 2, y + 4, 11, contactStyle, 'center');
  y += 10;
  page.drawLine({
    start: { x: M, y: H - y },
    end: { x: W - M, y: H - y },
    thickness: 1.2,
    color: hex(colors.border),
    dashArray: [8, 6],
  });
  y += 14;

  // Title row: RECEIPT or REFUND RECEIPT, the receipt number and the date.
  text(page, [refund ? 'REFUND RECEIPT' : 'RECEIPT'], M, y, 18, {
    font: bold,
    size: 14,
    color: colors.text,
  });
  text(
    page,
    [latin(payment.receipt_no)],
    W - M,
    y,
    12,
    { font: bold, size: 9.5, color: colors.text },
    'right',
  );
  text(
    page,
    [formatDate(payment.paid_on)],
    W - M,
    y + 12,
    12,
    { font: regular, size: 9.5, color: colors.textSecondary },
    'right',
  );
  y += 34;

  // Student box: name, code, type and licence class in two columns.
  const PAD = 10;
  const colW = (CW - 2 * PAD - 8) / 2;
  const labelStyle: Style = { font: bold, size: 7, color: colors.textMuted };
  const cells: [string, string, Style][][] = [
    [
      ['Student', student.name, { font: bold, size: 9.5, color: colors.text }],
      ['Code', student.code, { font: bold, size: 9.5, color: colors.text }],
    ],
    [
      [
        'Type',
        studentCategoryLabel(student.category),
        { font: regular, size: 9.5, color: colors.text },
      ],
      ['Licence class', student.licence_class, { font: regular, size: 9.5, color: colors.text }],
    ],
  ];
  const wrapped = cells.map((row) =>
    row.map(([label, value, s]) => ({ label, s, lines: wrap(value, s, colW) })),
  );
  const rowH = wrapped.map((row) => 11 + 12 * Math.max(...row.map((c) => c.lines.length)));
  const studentH = 2 * PAD + rowH[0]! + 6 + rowH[1]!;
  rect(y, studentH, colors.subtle, colors.border);
  let rowTop = y + PAD;
  wrapped.forEach((row, i) => {
    row.forEach((c, j) => {
      const x = M + PAD + j * (colW + 8);
      text(page, [c.label], x, rowTop, 11, labelStyle);
      text(page, c.lines, x, rowTop + 11, 12, c.s);
    });
    rowTop += rowH[i]! + 6;
  });
  y += studentH + 14;

  // Payment box: what, how, the note and the amount; under it Total fee, Paid to date and Balance.
  const amountStyle: Style = {
    font: bold,
    size: 13,
    color: cancelled ? colors.textMuted : colors.text,
  };
  const amount = refund ? `-${rupees(payment.amount_paise)}` : rupees(payment.amount_paise);
  const amountW = width(amount, amountStyle);
  const leftW = CW - 2 * PAD - amountW - 10;
  const methodStyle: Style = { font: regular, size: 8.5, color: colors.textSecondary };
  const noteStyle: Style = { font: regular, size: 8.5, color: colors.textMuted };
  const methodLine = `${METHOD_LABELS[payment.method] ?? payment.method}${payment.reference ? ` · ${payment.reference}` : ''}`;
  const method = wrap(methodLine, methodStyle, leftW);
  const note = payment.note
    ? clamp(wrap(payment.note, noteStyle, leftW), MAX_NOTE_LINES, noteStyle, leftW)
    : [];
  const leftH = 14 + 11 * method.length + (note.length > 0 ? 3 + 11 * note.length : 0);
  const topH = 2 * PAD + Math.max(leftH, 18);
  const statsH = 2 * PAD + 22;
  rect(y, topH + statsH, null, colors.border);
  page.drawRectangle({
    x: M + 0.4,
    y: H - y - topH - statsH + 0.4,
    width: CW - 0.8,
    height: statsH - 0.4,
    color: hex(colors.subtle),
  });
  page.drawLine({
    start: { x: M, y: H - y - topH },
    end: { x: W - M, y: H - y - topH },
    thickness: 0.75,
    color: hex(colors.border),
  });
  let left = text(page, [refund ? 'Refund' : 'Fee payment'], M + PAD, y + PAD, 14, {
    font: bold,
    size: 10,
    color: colors.text,
  });
  left = text(page, method, M + PAD, left, 11, methodStyle);
  if (note.length > 0) text(page, note, M + PAD, left + 3, 11, noteStyle);
  text(page, [amount], W - M - PAD, y + PAD, 16, amountStyle, 'right');
  if (cancelled) {
    const strikeY = H - y - PAD - amountStyle.size * 0.67; // through the middle of the digits
    page.drawLine({
      start: { x: W - M - PAD - amountW, y: strikeY },
      end: { x: W - M - PAD, y: strikeY },
      thickness: 1,
      color: hex(colors.textMuted),
    });
  }
  const statW = (CW - 2 * PAD) / 3;
  const stats: [string, number, string][] = [
    ['Total fee', money.total_fee_paise, colors.text],
    ['Paid to date', money.paid_paise, colors.successText],
    ['Balance', money.balance_paise, colors.dangerText],
  ];
  stats.forEach(([label, paise, color], i) => {
    const cx = M + PAD + i * statW + statW / 2;
    text(
      page,
      [label],
      cx,
      y + topH + PAD,
      11,
      { font: bold, size: 7.5, color: colors.textMuted },
      'center',
    );
    text(
      page,
      [rupees(paise)],
      cx,
      y + topH + PAD + 11,
      11,
      { font: bold, size: 9, color },
      'center',
    );
  });
  y += topH + statsH + 14;

  // A cancelled entry: who cancelled it, when (the IST date) and why.
  if (cancelled) {
    const s: Style = { font: regular, size: 9, color: colors.dangerText };
    const message = `Cancelled on ${formatDate(payment.voided_at)} by ${payment.voided_by_name ?? 'Staff'}: ${payment.void_reason ?? ''}`;
    const lines = clamp(wrap(message, s, CW - 20), MAX_REASON_LINES, s, CW - 20);
    const h = 14 + 12 * lines.length;
    rect(y, h, colors.redSoft, colors.redBorder);
    text(page, lines, M + 10, y + 7, 12, s);
    y += h + 14;
  }

  // Footer: who received the money, and that the receipt is computer-made.
  page.drawLine({
    start: { x: M, y: H - y },
    end: { x: W - M, y: H - y },
    thickness: 0.75,
    color: hex(colors.border),
  });
  const footStyle: Style = { font: regular, size: 8.5, color: colors.textSecondary };
  const receivedBy = latin(`Received by ${payment.created_by_name}`);
  const generated = 'This is a computer-generated receipt.';
  let end: number;
  if (width(receivedBy, footStyle) + width(generated, footStyle) + 8 <= CW) {
    end = text(page, [receivedBy], M, y + 8, 11, footStyle);
    text(page, [generated], W - M, y + 8, 11, footStyle, 'right');
  } else {
    const next = text(page, wrap(receivedBy, footStyle, CW), M, y + 8, 11, footStyle);
    end = text(page, [generated], M, next, 11, footStyle);
  }

  // The red CANCELLED word across the sheet, 20% opacity, so a cancelled receipt is unmistakable.
  if (cancelled) {
    const s: Style = { font: bold, size: 54, color: colors.red };
    const w = width('CANCELLED', s);
    const angle = (25 * Math.PI) / 180;
    const cx = W / 2;
    const cy = H - (M + end) / 2; // the middle of what is printed, as on the screen
    page.drawText('CANCELLED', {
      x: cx - (w / 2) * Math.cos(angle) + (s.size / 3) * Math.sin(angle),
      y: cy - (w / 2) * Math.sin(angle) - (s.size / 3) * Math.cos(angle),
      size: s.size,
      font: s.font,
      color: hex(s.color),
      opacity: 0.2,
      rotate: degrees(25),
    });
  }

  return doc.save();
}

const METHOD_LABELS: Record<string, string> = {
  cash: 'Cash',
  upi: 'UPI',
  bank: 'Bank',
  other: 'Other',
};
