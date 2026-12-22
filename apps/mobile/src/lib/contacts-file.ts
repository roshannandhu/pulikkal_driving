// Writes the contacts file of a group to the cache folder and offers it to the share sheet (docs/10
// MOB-GROUPS, BR-GRP-11, D-098). The text is built by contacts.ts; this file is the only one that imports
// expo-file-system and expo-sharing for it.
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import type { ContactsFile } from './contacts';

// 'shared': the share sheet opened. 'unavailable': this phone cannot share a file.
export async function shareContactsFile(file: ContactsFile): Promise<'shared' | 'unavailable'> {
  if (!(await Sharing.isAvailableAsync())) return 'unavailable';
  const target = new File(Paths.cache, file.fileName);
  target.create({ overwrite: true });
  target.write(file.text);
  await Sharing.shareAsync(target.uri, {
    mimeType: 'text/vcard',
    UTI: 'public.vcard',
    dialogTitle: file.fileName,
  });
  return 'shared';
}
