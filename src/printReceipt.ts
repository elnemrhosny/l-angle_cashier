function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!);
}

export function printReceipt(text: string, title: string) {
  const printWindow = window.open('', '_blank', 'width=420,height=720');
  if (!printWindow) throw new Error('Autorisez les fenêtres contextuelles pour imprimer le ticket.');
  printWindow.opener = null;

  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
    <html lang="fr">
      <head>
        <meta charset="utf-8" />
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; object-src 'none'; base-uri 'none'" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <title>${escapeHtml(title)}</title>
        <style>
          @page { size: 80mm auto; margin: 2mm; }
          * { box-sizing: border-box; }
          body { margin: 0; color: #000; font-family: "Courier New", monospace; }
          pre { margin: 0; white-space: pre-wrap; overflow-wrap: anywhere; font: 10pt/1.35 "Courier New", monospace; }
          @media screen { body { max-width: 80mm; margin: 16px auto; padding: 12px; background: #fff; } }
        </style>
      </head>
      <body><pre>${escapeHtml(text)}</pre></body>
    </html>`);
  printWindow.document.close();
  printWindow.addEventListener('afterprint', () => printWindow.close(), { once: true });
  window.setTimeout(() => {
    if (!printWindow.closed) {
      printWindow.focus();
      printWindow.print();
    }
  }, 250);
}
