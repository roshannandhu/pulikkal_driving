import { beforeEach, describe, expect, it, vi } from 'vitest';

// An in-memory stand-in for expo-file-system: enough to see whether a file is still there.
const files = new Set<string>();
let existedWhenPrinted: boolean | null = null;

vi.mock('expo-file-system', () => {
  class Directory {
    uri: string;
    exists = true;
    constructor(_base: unknown, name?: string) {
      this.uri = `cache/${name ?? ''}`;
    }
    create() {}
    delete() {}
  }
  class File {
    uri: string;
    constructor(dir: { uri: string }, name: string) {
      this.uri = `${dir.uri}/${name}`;
    }
    get exists() {
      return files.has(this.uri);
    }
    create() {
      files.add(this.uri);
    }
    async write() {}
    delete() {
      files.delete(this.uri);
    }
  }
  return { Directory, File, Paths: { cache: 'cache' } };
});
vi.mock('expo-sharing', () => ({ isAvailableAsync: async () => true, shareAsync: async () => {} }));
vi.mock('expo-print', () => ({
  printAsync: async ({ uri }: { uri: string }) => {
    existedWhenPrinted = files.has(uri);
  },
}));

import { printBase64Pdf } from './file-share-native';

describe('printBase64Pdf (W1 of the 0.2.0 walk)', () => {
  beforeEach(() => {
    files.clear();
    existedWhenPrinted = null;
  });

  it('leaves the file in place after printAsync resolves, so the print adapter can still read it', async () => {
    await printBase64Pdf({ fileName: 'Receipt-1.pdf', base64: 'JVBERi0=' });
    expect(existedWhenPrinted).toBe(true);
    expect([...files]).toEqual(['cache/pulikkal-share/Receipt-1.pdf']);
  });
});
