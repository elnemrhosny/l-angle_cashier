import type { Bootstrap } from './shared/model';
declare global {
  interface Window {
    caisse?: {
      call: (method: string, payload: unknown) => Promise<unknown>;
      activity: (draft: boolean) => void;
    };
  }
}
export async function rpc<T = unknown>(method: string, payload: unknown = {}): Promise<T> {
  if (window.caisse) return window.caisse.call(method, payload) as Promise<T>;
  const response = await fetch('/api/rpc', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'x-caisse-request': '1' },
    body: JSON.stringify({ method, payload }),
  });
  const result = await response.json();
  if (!response.ok || result.error) throw new Error(result.error || 'Erreur de connexion locale.');
  return result.data as T;
}
export const load = () => rpc<Bootstrap>('bootstrap');
export function savePdf(base64: string, filename: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
