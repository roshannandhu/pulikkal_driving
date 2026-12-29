/**
 * Native file share and print bridge for the Android WebView shell (D-127).
 * Writes sanitized base64 payloads from `apps/web` into an isolated cache directory (`pulikkal-share`)
 * via `expo-file-system`, opens the native Share sheet (`expo-sharing`) or Print dialog (`expo-print`),
 * and purges cached financial/student documents on boot and sign-out.
 */
import { Directory, File, Paths } from 'expo-file-system';
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { sanitizeFileName } from './bridge-protocol';

export interface ShareBase64FileInput {
  fileName: string;
  mimeType: string;
  base64: string;
  title?: string;
}

function getShareDir(): Directory {
  const dir = new Directory(Paths.cache, 'pulikkal-share');
  if (!dir.exists) {
    dir.create({ idempotent: true, intermediates: true });
  }
  return dir;
}

/** Removes any previously exported PDFs, spreadsheets, contacts, or bill files from app cache. */
export async function purgeShareCache(): Promise<void> {
  try {
    const dir = new Directory(Paths.cache, 'pulikkal-share');
    if (dir.exists) {
      dir.delete();
    }
  } catch {
    // Best-effort cleanup; never blocks startup or sign-out.
  }
}

async function writeCacheFile(fileName: string, base64: string): Promise<File> {
  const safeName = sanitizeFileName(fileName);
  const dir = getShareDir();
  const target = new File(dir, safeName);
  target.create({ overwrite: true });
  await target.write(base64, { encoding: 'base64' });
  return target;
}

export async function shareBase64File(input: ShareBase64FileInput): Promise<void> {
  const target = await writeCacheFile(input.fileName, input.base64);
  const canShare = await Sharing.isAvailableAsync();
  if (!canShare) {
    throw new Error('Sharing is not available on this device.');
  }
  await Sharing.shareAsync(target.uri, {
    mimeType: input.mimeType,
    dialogTitle: input.title || sanitizeFileName(input.fileName),
  });
}

export async function printBase64Pdf(input: { fileName: string; base64: string }): Promise<void> {
  const target = await writeCacheFile(input.fileName, input.base64);
  // The file is NOT deleted here: printAsync resolves before Android's print adapter has read it, and deleting it
  // crashed the app (FileNotFoundException, W1 of the 0.2.0 walk). purgeShareCache removes it at the next start
  // and at sign-out.
  await Print.printAsync({ uri: target.uri });
}

export async function printHtmlDocument(html: string): Promise<void> {
  await Print.printAsync({ html });
}
