import { ESLint } from 'eslint';
import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const eslint = new ESLint();
const dangerousProp = 'dangerously' + 'SetInnerHTML';

describe('T-ISO-06 and S5 custom lint rules', () => {
  it('T-ISO-06 fails on DB_BRANCH_ binding inside apps/api/src module code', async () => {
    const [result] = await eslint.lintText('export const x = env.DB_BRANCH_PULIKKAL;\n', {
      filePath: 'apps/api/src/modules/students/routes.ts',
    });
    expect(result.errorCount).toBeGreaterThan(0);
    expect(result.messages.some((m) => m.ruleId === 'pulikkal/no-direct-branch-binding')).toBe(
      true,
    );
  });

  it('T-ISO-06 fails on FILES_ binding string literal inside apps/api/src module code', async () => {
    const [result] = await eslint.lintText("export const bucket = 'FILES_PULIKKAL';\n", {
      filePath: 'apps/api/src/modules/files/routes.ts',
    });
    expect(result.errorCount).toBeGreaterThan(0);
    expect(result.messages.some((m) => m.ruleId === 'pulikkal/no-direct-branch-binding')).toBe(
      true,
    );
  });

  it('T-ISO-06 allows DB_BRANCH_ and FILES_ in middleware/branch.ts and env.ts', async () => {
    const [branchResult] = await eslint.lintText(
      'export const db = (env: Record<string, unknown>) => env.DB_BRANCH_PULIKKAL ?? env.FILES_PULIKKAL;\n',
      { filePath: 'apps/api/src/middleware/branch.ts' },
    );
    const [envResult] = await eslint.lintText(
      'export type Env = { DB_BRANCH_PULIKKAL: unknown; FILES_PULIKKAL: unknown };\n',
      { filePath: 'apps/api/src/env.ts' },
    );
    expect(branchResult.errorCount).toBe(0);
    expect(envResult.errorCount).toBe(0);
  });

  it('S5 fails on dangerouslySetInnerHTML usage in TSX and string literals', async () => {
    const code = `export function Bad() { return <div ${dangerousProp}={{ __html: 'x' }} />; }\n`;
    const [result] = await eslint.lintText(code, {
      filePath: 'apps/web/src/bad.tsx',
    });
    expect(result.errorCount).toBeGreaterThan(0);
    expect(
      result.messages.some((m) => m.ruleId === 'pulikkal/no-dangerously-set-inner-html'),
    ).toBe(true);

    const computedCode = `export const key = '${dangerousProp}';\n`;
    const [computedResult] = await eslint.lintText(computedCode, {
      filePath: 'apps/web/src/bad-computed.ts',
    });
    expect(computedResult.errorCount).toBeGreaterThan(0);
    expect(
      computedResult.messages.some((m) => m.ruleId === 'pulikkal/no-dangerously-set-inner-html'),
    ).toBe(true);
  });

  it('T-SEC-04 fails on SQL concatenation or template interpolation in API source', async () => {
    const [prepResult] = await eslint.lintText(
      'export const q = (db: D1Database, id: string) => db.prepare(`SELECT * FROM students WHERE id = ${id}`);\n',
      { filePath: 'apps/api/src/modules/students/queries.ts' },
    );
    expect(prepResult.errorCount).toBeGreaterThan(0);
    expect(prepResult.messages.some((m) => m.ruleId === 'pulikkal/no-unsafe-sql-concat')).toBe(true);

    const [concatResult] = await eslint.lintText(
      'export const sqlStr = (name: string) => "SELECT * FROM students WHERE name = " + name;\n',
      { filePath: 'apps/api/src/modules/students/queries.ts' },
    );
    expect(concatResult.errorCount).toBeGreaterThan(0);
    expect(concatResult.messages.some((m) => m.ruleId === 'pulikkal/no-unsafe-sql-concat')).toBe(true);

    const [multilineResult] = await eslint.lintText(
      'export const query = (id: string) => `SELECT *\nFROM students WHERE id = ${id}`;\n',
      { filePath: 'apps/api/src/modules/students/queries.ts' },
    );
    expect(multilineResult.errorCount).toBeGreaterThan(0);
    expect(multilineResult.messages.some((m) => m.ruleId === 'pulikkal/no-unsafe-sql-concat')).toBe(
      true,
    );

    const [safeResult] = await eslint.lintText(
      'export const q = (db: D1Database, id: string) => db.prepare("SELECT * FROM students WHERE id = ?").bind(id);\n',
      { filePath: 'apps/api/src/modules/students/queries.ts' },
    );
    expect(safeResult.errorCount).toBe(0);
  });

  it('fails on GATEWAY_SECRET-format literal in source', async () => {
    const fakeSecret = ['K7gNU3sdo+OL0wNhqoVWhr', '3g6s1xYv72ol/pe/Unols='].join('');
    const [result] = await eslint.lintText(`export const s = '${fakeSecret}';\n`, {
      filePath: 'apps/api/src/index.ts',
    });
    expect(result.errorCount).toBeGreaterThan(0);
    expect(result.messages.some((m) => m.ruleId === 'pulikkal/no-secret-literals')).toBe(true);
  });

  it('guards deleting column (D-120) and student cache columns (paid_paise, completed_classes, ground_completed) in apps/api/src', () => {
    const apiSrcRoot = path.resolve(process.cwd(), 'apps/api/src');
    const sourceFiles: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (entry.isFile() && entry.name.endsWith('.ts') && !entry.name.endsWith('.test.ts')) {
          sourceFiles.push(full);
        }
      }
    };
    walk(apiSrcRoot);

    const deletingFiles: string[] = [];
    const illegalCacheWrites: string[] = [];

    for (const file of sourceFiles) {
      const rel = path.relative(process.cwd(), file).replaceAll('\\', '/');
      const content = fs.readFileSync(file, 'utf8');
      if (/\bdeleting\b/.test(content)) {
        deletingFiles.push(rel);
      }
      if (
        /\bUPDATE\s+students\s+SET\b[^;]*\b(?:paid_paise|completed_classes|ground_completed)\s*=|\.update\s*\(\s*students\s*\)\s*\.set\s*\(\s*\{[^}]*\b(?:paid_paise|completed_classes|ground_completed)\s*:/i.test(
          content,
        )
      ) {
        illegalCacheWrites.push(rel);
      }
    }

    expect(deletingFiles.sort()).toEqual([
      'apps/api/src/db/branch.schema.ts',
      'apps/api/src/modules/students/delete.service.ts',
    ]);
    expect(illegalCacheWrites).toEqual([]);
  });
});
