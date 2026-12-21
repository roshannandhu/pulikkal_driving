// docs/10 section 7: a picture is at most 1600 px on its longer side and is saved as JPEG at quality 80.
// A file over 5 MB after that compression is refused before upload (docs/10 section 7, step 3).
// The native modules are imported inside the device functions, so the Vitest test loads only the pure rules.

import type { ImagePickerResult } from 'expo-image-picker';

export const MAX_LONG_SIDE = 1600;
export const JPEG_QUALITY = 80;
// The docs say "5 MB" without a unit. Read here as 5 x 1024 x 1024 bytes (see the step report).
export const MAX_UPLOAD_BYTES = 5 * 1024 * 1024;

export interface PixelSize {
  width: number;
  height: number;
}

/** The size a picture is resized to: longer side at most MAX_LONG_SIDE, the other side in proportion. Never enlarged. */
export function fitWithin(size: PixelSize): PixelSize {
  const longSide = Math.max(size.width, size.height);
  if (longSide <= MAX_LONG_SIDE) return { ...size };
  const scale = MAX_LONG_SIDE / longSide;
  return {
    width: Math.max(1, Math.round(size.width * scale)),
    height: Math.max(1, Math.round(size.height * scale)),
  };
}

/** True when a compressed picture is too big to upload. */
export function isTooLarge(bytes: number): boolean {
  return bytes > MAX_UPLOAD_BYTES;
}

export type PickResult =
  | { kind: 'picked'; uri: string; width: number; height: number }
  | { kind: 'cancelled' }
  | { kind: 'denied' };

function fromPick(result: ImagePickerResult): PickResult {
  const asset = result.canceled ? undefined : result.assets[0];
  if (!asset) return { kind: 'cancelled' };
  return { kind: 'picked', uri: asset.uri, width: asset.width, height: asset.height };
}

/** Asks for the camera permission, then opens the camera. Denied when the user refuses. */
export async function takePhoto(): Promise<PickResult> {
  const picker = await import('expo-image-picker');
  const permission = await picker.requestCameraPermissionsAsync();
  if (!permission.granted) return { kind: 'denied' };
  return fromPick(await picker.launchCameraAsync({ mediaTypes: 'images', quality: 1 }));
}

/** Opens the system gallery picker. It needs no permission. */
export async function choosePhoto(): Promise<PickResult> {
  const picker = await import('expo-image-picker');
  return fromPick(await picker.launchImageLibraryAsync({ mediaTypes: 'images', quality: 1 }));
}

/** Resizes and compresses a picked photo to the rule above and returns it as a JPEG Blob. */
export async function toUploadBlob(picked: { uri: string; width: number; height: number }): Promise<Blob> {
  const { ImageManipulator, SaveFormat } = await import('expo-image-manipulator');
  const context = ImageManipulator.manipulate(picked.uri);
  // A size of 0 means the system did not report one, so the photo is only re-encoded.
  if (picked.width > 0 && picked.height > 0) {
    // Resize by the longer side only, so the library keeps the ratio.
    const fitted = fitWithin(picked);
    context.resize(fitted.width >= fitted.height ? { width: fitted.width } : { height: fitted.height });
  }
  const rendered = await context.renderAsync();
  const saved = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: JPEG_QUALITY / 100 });
  const photo = await (await fetch(saved.uri)).blob();
  // The type is set here: the upload accepts a file only as JPEG, PNG or WebP (docs/05, EP-FILE-01).
  return new Blob([photo], { type: 'image/jpeg' });
}
