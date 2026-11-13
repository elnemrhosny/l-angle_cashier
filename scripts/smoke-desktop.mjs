import { _electron as electron } from '@playwright/test';
import { mkdtempSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
const data = mkdtempSync(join(tmpdir(), 'langle49-desktop-'));
const env = { ...process.env, CAISSE_USER_DATA: data };
delete env.ELECTRON_RUN_AS_NODE;
delete env.VITE_DEV_SERVER_URL;
let app;
try {
  app = await electron.launch({ args: ['.', '--no-sandbox'], env, timeout: 30000 });
  app.process().stderr.on('data', (chunk) => {
    const str = chunk.toString();
    if (/Error|error|crash/i.test(str)) process.stderr.write(str);
  });
  const page = await app.firstWindow();
  await page.getByRole('heading', { name: 'À vous de composer.' }).waitFor({ timeout: 20000 });
  const result = await page.evaluate(async () => {
    const api = window.caisse;
    const b = await api.call('bootstrap', {});
    await api.call('drawer.open', {});
    return { products: b.products.length, hardware: b.hardware, adminReady: b.adminReady };
  });
  await page.screenshot({ path: 'test-results/desktop-home.png' });
  console.log(JSON.stringify({ desktop: 'passed', ...result }));
} catch (e) {
  console.error(e);
  process.exitCode = 1;
} finally {
  if (app) await app.close();
  rmSync(data, { recursive: true, force: true });
}
