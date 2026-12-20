/**
 * Minimal typed bridge for the Windows .exe Tauri shell (docs/11 §§5–6).
 * Only the three documented commands exist: start_handoff, cancel_handoff, open_external.
 */

interface TauriCore {
  invoke<T>(command: string, args?: Record<string, unknown>): Promise<T>;
}

interface TauriGlobal {
  core: TauriCore;
}

interface WindowWithTauri extends Window {
  __TAURI__?: TauriGlobal;
}

function getTauri(): TauriGlobal | null {
  if (typeof window === 'undefined') return null;
  const candidate = (window as WindowWithTauri).__TAURI__;
  return candidate?.core?.invoke ? candidate : null;
}

export function isDesktopApp(): boolean {
  return getTauri() !== null;
}

export async function invokeStartHandoff(slug: string): Promise<string> {
  const tauri = getTauri();
  if (!tauri) throw new Error('Desktop shell is not available.');
  return tauri.core.invoke<string>('start_handoff', { slug });
}

export async function invokeCancelHandoff(): Promise<void> {
  const tauri = getTauri();
  if (!tauri) return;
  await tauri.core.invoke<void>('cancel_handoff');
}

export async function invokeOpenExternal(url: string): Promise<void> {
  const tauri = getTauri();
  if (!tauri) {
    window.open(url, '_blank', 'noopener,noreferrer');
    return;
  }
  await tauri.core.invoke<void>('open_external', { url });
}
