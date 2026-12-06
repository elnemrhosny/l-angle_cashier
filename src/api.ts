import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { authConfigured, getValidSession, signIn, signOut } from './auth';
import { loadSharedMenu, saveSharedMenuItem } from './cloudMenu';
import { initialSettings } from './shared/catalog';
import { money, parisDay, shiftDay, type Bootstrap, type Report } from './shared/model';
import { staffSessionConfigured } from './storeData';

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

async function cashierRequest<T>(method: string, payload: unknown = {}): Promise<T> {
  if (!authConfigured || !supabaseUrl || !publishableKey) {
    throw new Error('Configurez les variables Supabase dans .env.local.');
  }
  const session = await getValidSession();
  if (!session?.access_token) throw new Error('Connectez-vous au compte de la caisse.');
  const response = await fetch(`${supabaseUrl}/functions/v1/cashier-api`, {
    method: 'POST',
    headers: {
      apikey: publishableKey,
      Authorization: `Bearer ${session.access_token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ method, payload }),
  });
  const text = await response.text();
  let result: { data?: T; message?: string } = {};
  try { result = text ? JSON.parse(text) as { data?: T; message?: string } : {}; }
  catch { result = { message: text }; }
  if (!response.ok) throw new Error(result.message || 'La requête Supabase a échoué.');
  return result.data as T;
}

export async function rpc<T = unknown>(method: string, payload: unknown = {}): Promise<T> {
  if (method === 'admin.login') {
    const credentials = payload as { email?: string; password?: string };
    if (!credentials.email || !credentials.password) throw new Error('Saisissez l’adresse e-mail et le mot de passe du compte caisse.');
    await signIn(credentials.email, credentials.password);
    return cashierRequest<T>('admin.login', {});
  }
  if (method === 'admin.setup') throw new Error('Créez le compte de caisse dans Supabase Auth et attribuez-lui le rôle staff.');
  if (method === 'admin.logout') { signOut(); return { ok: true } as T; }
  if (method === 'catalog.save') {
    await saveSharedMenuItem(payload as import('./shared/model').Product);
    return { ok: true } as T;
  }
  if (method === 'reports.pdf') {
    const report = await cashierRequest<Report>('reports.get', payload);
    return { base64: await makeReportPdf(report) } as T;
  }
  return cashierRequest<T>(method, payload);
}

export async function load(): Promise<Bootstrap> {
  if (!staffSessionConfigured()) {
    const today = parisDay();
    return {
      products: await loadSharedMenu(),
      settings: initialSettings,
      adminReady: true,
      isAdmin: false,
      today,
      cutoff: shiftDay(today, -6),
      hardware: 'simulation',
      staffAuthorized: false,
    };
  }
  return cashierRequest<Bootstrap>('bootstrap');
}

async function makeReportPdf(report: Report) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]);
  let y = 790;
  const text = (value: string, size = 11, strong = false) => {
    if (y < 55) { page = doc.addPage([595, 842]); y = 790; }
    page.drawText(value.replace(/[\u202f\u00a0]/g, ' '), {
      x: 45, y, size, font: strong ? bold : font, color: rgb(0.13, 0.17, 0.15),
    });
    y -= size + 12;
  };
  text('L’ANGLE 49', 24, true);
  text('Rapport des ventes — Supabase', 14);
  text(`Du ${report.filters.from} au ${report.filters.to} — Europe/Paris`);
  text(`Paiement : ${report.filters.method} / Canal : ${report.filters.channel}`);
  y -= 12;
  for (const [label, value] of [
    ['Ventes', report.sales], ['Encaissements', report.collected], ['Remboursements', report.refunds],
    ['Net encaissé', report.collected - report.refunds], ['À encaisser', report.unpaid],
  ] as const) text(`${label} : ${money(value)}`, 13, true);
  text(`Commandes : ${report.count} / Panier moyen : ${money(report.average)}`);
  y -= 15;
  text('Jour                  Ventes                 Encaissé               Remboursé', 11, true);
  for (const day of report.days) text(`${day.day}          ${money(day.sales)}             ${money(day.collected)}             ${money(day.refunds)}`);
  y -= 15;
  text('Données de préparation. Document non fiscal.', 10);
  const bytes = await doc.save();
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

export function savePdf(base64: string, filename: string) {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const url = URL.createObjectURL(new Blob([bytes], { type: 'application/pdf' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
