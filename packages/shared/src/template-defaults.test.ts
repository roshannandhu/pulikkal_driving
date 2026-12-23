import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { TEMPLATE_DEFAULTS } from './template-defaults';

function parseTemplatesFromDocs(): Record<string, string> {
  const docPath = resolve(import.meta.dirname, '../../../docs/06-whatsapp-automation.md');
  // A Windows checkout may hold the document with CRLF; a template literal always reads as LF.
  const content = readFileSync(docPath, 'utf8').replace(/\r\n/g, '\n');
  const sectionMatch = content.match(
    /## 6\. Default templates \(Malayalam\)([\s\S]*?)## 7\. Safety limits/,
  );
  if (!sectionMatch) {
    throw new Error('Could not locate section 6 in docs/06-whatsapp-automation.md');
  }

  const found: Record<string, string> = {};
  const blockRe = /`([a-z_]+)`[^\r\n]*\r?\n```\r?\n([\s\S]*?)\r?\n```/g;
  for (const match of sectionMatch[1].matchAll(blockRe)) {
    found[match[1]] = match[2];
  }
  return found;
}

describe('template-defaults.ts byte-for-byte parity with docs/06 §6', () => {
  it('matches all twelve Malayalam template blocks byte for byte', () => {
    const docTemplates = parseTemplatesFromDocs();
    const docKeys = Object.keys(docTemplates);
    const codeKeys = Object.keys(TEMPLATE_DEFAULTS);

    expect(docKeys.length).toBe(12);
    expect(codeKeys.sort()).toEqual([...docKeys].sort());

    for (const [kind, docBody] of Object.entries(docTemplates)) {
      const codeBody = TEMPLATE_DEFAULTS[kind as keyof typeof TEMPLATE_DEFAULTS];
      expect(codeBody, `template ${kind}`).toBe(docBody);
      expect(Buffer.compare(Buffer.from(codeBody, 'utf8'), Buffer.from(docBody, 'utf8'))).toBe(0);
    }
  });
});
