import { spawn } from 'node:child_process';
import electron from 'electron';
await import('./build-electron.mjs');
const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm';
const vite = spawn(npm, ['run', 'dev'], { stdio: 'inherit', shell: process.platform === 'win32' });
let child;
const shutdown = () => {
  child?.kill();
  vite.kill();
};
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
let ready = false;
for (let i = 0; i < 60; i++) {
  try {
    const r = await fetch('http://127.0.0.1:5173');
    if (r.ok) {
      ready = true;
      break;
    }
  } catch {}
  await new Promise((r) => setTimeout(r, 500));
}
if (!ready) {
  shutdown();
  throw new Error('Vite ne démarre pas.');
}
const env = { ...process.env, VITE_DEV_SERVER_URL: 'http://127.0.0.1:5173/' };
delete env.ELECTRON_RUN_AS_NODE;
child = spawn(electron, ['.'], { stdio: 'inherit', env });
child.on('exit', () => {
  vite.kill();
});
