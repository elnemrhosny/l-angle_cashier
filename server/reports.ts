import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import type { Report } from '../src/shared/model.ts';
import { money } from '../src/shared/model.ts';
export async function reportPdf(report: Report): Promise<string> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  let page = doc.addPage([595, 842]);
  let y = 790;
  const text = (s: string, size = 11, strong = false) => {
    if (y < 55) {
      page = doc.addPage([595, 842]);
      y = 790;
    }
    page.drawText(s.replace(/[\u202f\u00a0]/g, ' '), {
      x: 45,
      y,
      size,
      font: strong ? bold : font,
      color: rgb(0.13, 0.17, 0.15),
    });
    y -= size + 12;
  };
  text('L’ANGLE 49', 24, true);
  text('Rapport des ventes — simulation', 14);
  text(`Du ${report.filters.from} au ${report.filters.to} — Europe/Paris`);
  text(`Paiement : ${report.filters.method} / Canal : ${report.filters.channel}`);
  y -= 12;
  for (const [label, value] of [
    ['Ventes', report.sales],
    ['Encaissements', report.collected],
    ['Remboursements', report.refunds],
    ['Net encaissé', report.collected - report.refunds],
    ['À encaisser', report.unpaid],
  ] as const)
    text(`${label} : ${money(value)}`, 13, true);
  text(`Commandes : ${report.count} / Panier moyen : ${money(report.average)}`);
  y -= 15;
  text('Jour                  Ventes                 Encaissé               Remboursé', 11, true);
  for (const d of report.days)
    text(
      `${d.day}          ${money(d.sales)}             ${money(d.collected)}             ${money(d.refunds)}`,
    );
  y -= 15;
  text('Données de préparation. Document non fiscal.', 10);
  return Buffer.from(await doc.save()).toString('base64');
}
