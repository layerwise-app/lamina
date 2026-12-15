#!/usr/bin/env node
/**
 * Downloads the openly licensed anatomy sources into pipeline/.sources/
 * (git-ignored). Safe to rerun: finished files are skipped.
 *
 *   node pipeline/download.mjs
 *
 * Sources (both CC BY 4.0, credited on /credits and in the README):
 *   - BodyParts3D, © The Database Center for Life Science
 *   - HuBMAP Human Reference Atlas 3D reference organs (Allen brain)
 *
 * The BodyParts3D server sends its certificate without the intermediate.
 * When that happens this script fetches the intermediate from the URL in the
 * certificate's Authority Information Access field and reruns itself with
 * NODE_EXTRA_CA_CERTS, so TLS verification stays on.
 */
import { createWriteStream, existsSync, mkdirSync, statSync, writeFileSync } from 'node:fs';
import { rename } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const here = dirname(fileURLToPath(import.meta.url));
export const SOURCES_DIR = join(here, '.sources');

const BP3D = 'https://dbarchive.biosciencedbc.jp/data/bodyparts3d/LATEST';
const HRA = 'https://cdn.humanatlas.io/digital-objects/ref-organ';

/** Every file the pipeline reads. `unzip` marks archives to extract. */
export const sources = [
  { url: `${BP3D}/partof_BP3D_4.0_obj_99.zip`, file: 'bp3d/partof_BP3D_4.0_obj_99.zip', unzip: 'bp3d/partof' },
  { url: `${BP3D}/partof_element_parts.txt`, file: 'bp3d/partof_element_parts.txt' },
  { url: `${BP3D}/partof_parts_list_e.txt`, file: 'bp3d/partof_parts_list_e.txt' },
  { url: `${BP3D}/isa_BP3D_4.0_obj_99.zip`, file: 'bp3d/isa_BP3D_4.0_obj_99.zip', unzip: 'bp3d/isa' },
  { url: `${BP3D}/isa_element_parts.txt`, file: 'bp3d/isa_element_parts.txt' },
  { url: `${BP3D}/isa_parts_list_e.txt`, file: 'bp3d/isa_parts_list_e.txt' },
  { url: `${HRA}/brain-female/v1.4/assets/3d-allen-f-brain.glb`, file: 'hra/3d-allen-f-brain.glb' },
];

// Intermediate for dbarchive.biosciencedbc.jp (from its AIA "CA Issuers" URL).
const MISSING_INTERMEDIATE = 'http://secure.globalsign.com/cacert/gsgccr46dvtlsca2025.crt';

async function fetchTo(url, dest) {
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`${url}: HTTP ${res.status}`);
  const total = Number(res.headers.get('content-length') || 0);
  mkdirSync(dirname(dest), { recursive: true });
  const tmp = `${dest}.part`;
  let done = 0;
  let lastPct = -1;
  const body = Readable.fromWeb(res.body);
  body.on('data', (chunk) => {
    done += chunk.length;
    if (total) {
      const pct = Math.floor((done / total) * 100);
      if (pct % 10 === 0 && pct !== lastPct) {
        lastPct = pct;
        process.stdout.write(`  ${pct}%`);
      }
    }
  });
  await pipeline(body, createWriteStream(tmp));
  process.stdout.write('\n');
  if (total && statSync(tmp).size !== total) throw new Error(`${url}: truncated download`);
  await rename(tmp, dest);
}

function isIssuerError(err) {
  const code = err?.cause?.code || err?.code || '';
  return code === 'UNABLE_TO_GET_ISSUER_CERT_LOCALLY' || code === 'UNABLE_TO_VERIFY_LEAF_SIGNATURE';
}

async function ensureIntermediateAndRerun() {
  if (process.env.LAMINA_EXTRA_CA_DONE) {
    throw new Error('Certificate still not trusted after adding the intermediate.');
  }
  const pemPath = join(SOURCES_DIR, 'globalsign-intermediate.pem');
  const res = await fetch(MISSING_INTERMEDIATE);
  if (!res.ok) throw new Error(`Could not fetch intermediate certificate: HTTP ${res.status}`);
  const der = Buffer.from(await res.arrayBuffer());
  const b64 = der.toString('base64').replace(/.{64}/g, '$&\n');
  writeFileSync(pemPath, `-----BEGIN CERTIFICATE-----\n${b64}\n-----END CERTIFICATE-----\n`);
  console.log('Server omitted its intermediate certificate; retrying with it added.');
  const r = spawnSync(process.execPath, process.argv.slice(1), {
    stdio: 'inherit',
    env: { ...process.env, NODE_EXTRA_CA_CERTS: pemPath, LAMINA_EXTRA_CA_DONE: '1' }
  });
  process.exit(r.status ?? 1);
}

function unzip(zipPath, outDir) {
  mkdirSync(outDir, { recursive: true });
  // `tar` reads zip archives on macOS, Windows 10+, and most Linux distros;
  // fall back to `unzip` when it can't.
  try {
    execFileSync('tar', ['-xf', zipPath, '-C', outDir], { stdio: 'inherit' });
  } catch {
    execFileSync('unzip', ['-q', '-o', zipPath, '-d', outDir], { stdio: 'inherit' });
  }
}

async function main() {
  mkdirSync(SOURCES_DIR, { recursive: true });
  for (const s of sources) {
    const dest = join(SOURCES_DIR, s.file);
    if (!existsSync(dest)) {
      console.log(`Downloading ${s.url}`);
      try {
        await fetchTo(s.url, dest);
      } catch (err) {
        if (isIssuerError(err)) return ensureIntermediateAndRerun();
        throw err;
      }
    } else {
      console.log(`Have ${s.file}`);
    }
    if (s.unzip) {
      const out = join(SOURCES_DIR, s.unzip);
      const marker = join(out, '.extracted');
      if (!existsSync(marker)) {
        console.log(`Extracting ${s.file}`);
        unzip(dest, out);
        writeFileSync(marker, new Date().toISOString());
      }
    }
  }
  console.log(`Sources ready in ${SOURCES_DIR}`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
