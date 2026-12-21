import { createServer } from 'node:http';
import { spawn } from 'node:child_process';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';

export async function startGoogleRoutesMock() {
  const server = createServer(async (req, res) => {
    for await (const _chunk of req) { /* consume request */ }
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ routes: [{ distanceMeters: 100000, duration: '7200s' }] }));
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return { url: `http://127.0.0.1:${server.address().port}/routes`, close: () => new Promise((resolve) => server.close(resolve)) };
}

export async function startIsolatedApi(port) {
  const google = await startGoogleRoutesMock();
  const temp = await mkdtemp(path.join(tmpdir(), 'maarigadi-api-test-'));
  const base = `http://127.0.0.1:${port}/api`;
  const child = spawn(process.execPath, ['--import', 'tsx', 'server.ts'], {
    cwd: process.cwd(),
    env: { ...process.env, NODE_ENV: 'test', PORT: String(port), MAARIGADI_DB_PATH: path.join(temp, 'test.db'), GOOGLE_MAPS_API_KEY: 'test-key', GOOGLE_ROUTES_TEST_URL: google.url, WHATSAPP_OTP_ENABLED: '0' },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (chunk) => { output += chunk.toString(); });
  child.stderr.on('data', (chunk) => { output += chunk.toString(); });
  let ready = false;
  for (let attempt = 0; attempt < 150; attempt++) {
    try { if ((await fetch(`${base}/health`)).ok) { ready = true; break; } } catch { /* wait */ }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  if (!ready) {
    child.kill();
    await google.close();
    await rm(temp, { recursive: true, force: true });
    throw new Error(`API did not start: ${output}`);
  }
  return {
    base,
    stop: async () => {
      if (child.exitCode === null) {
        const exited = new Promise((resolve) => child.once('exit', resolve));
        child.kill();
        await exited;
      }
      await google.close();
      await rm(temp, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
    },
  };
}

export async function withGoogleQuote(call, body) {
  const quote = await call('/distance', 'POST', body);
  return { ...body, distanceQuoteToken: quote.quoteToken };
}
