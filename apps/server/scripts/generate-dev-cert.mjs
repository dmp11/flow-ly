import { mkdir, writeFile, access } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import selfsigned from 'selfsigned';

const directory = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../certs');
const keyPath = path.join(directory, 'key.pem');
const certPath = path.join(directory, 'cert.pem');

async function exists(file) {
  try {
    await access(file);
    return true;
  } catch {
    return false;
  }
}

await mkdir(directory, { recursive: true });

if ((await exists(keyPath)) && (await exists(certPath))) {
  console.log(`[flowly] dev-сертификат уже есть: ${directory}`);
  process.exit(0);
}

const pems = selfsigned.generate(
  [
    { name: 'commonName', value: 'localhost' },
    { name: 'organizationName', value: 'Flowly Dev' },
  ],
  {
    days: 365,
    keySize: 2048,
    algorithm: 'sha256',
    extensions: [
      {
        name: 'subjectAltName',
        altNames: [
          { type: 2, value: 'localhost' },
          { type: 7, ip: '127.0.0.1' },
        ],
      },
    ],
  },
);

await writeFile(keyPath, pems.private, { mode: 0o600 });
await writeFile(certPath, pems.cert, { mode: 0o644 });
console.log(`[flowly] самоподписанный сертификат создан: ${directory}`);
