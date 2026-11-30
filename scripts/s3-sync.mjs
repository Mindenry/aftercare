// Object-level S3 backup and restore for AFTERCARE.
//
// Why this exists: the local S3 endpoint is SeaweedFS, and pulling a cloud AWS
// CLI image just to copy a dev bucket is slow and fragile. The workspace already
// ships @aws-sdk/client-s3, so this script talks to any S3-compatible endpoint
// (SeaweedFS, MinIO, AWS) with the same code.
//
// Usage:
//   node scripts/s3-sync.mjs backup  --dir backups/20260101-120000/s3
//   node scripts/s3-sync.mjs restore --dir backups/20260101-120000/s3
//
// Configuration comes from the environment, then the repository .env:
//   S3_ENDPOINT S3_REGION S3_BUCKET S3_ACCESS_KEY S3_SECRET_KEY S3_FORCE_PATH_STYLE
import { createReadStream, existsSync, readFileSync } from 'node:fs';
import { mkdir, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  GetObjectCommand,
  ListObjectsV2Command,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = resolve(here, '..');

function readDotEnv() {
  const values = {};
  for (const name of ['.env', '.env.example']) {
    const path = join(repoRoot, name);
    if (!existsSync(path)) continue;
    for (const raw of readFileSync(path, 'utf8').split(/\r?\n/)) {
      const line = raw.trim();
      if (!line || line.startsWith('#') || !line.includes('=')) continue;
      const index = line.indexOf('=');
      const key = line.slice(0, index).trim();
      let value = line.slice(index + 1).trim();
      if (
        value.length >= 2 &&
        ((value.startsWith('"') && value.endsWith('"')) ||
          (value.startsWith("'") && value.endsWith("'")))
      ) {
        value = value.slice(1, -1);
      }
      values[key] = value;
    }
  }
  return values;
}

const dotenv = readDotEnv();
const setting = (name, fallback = '') => process.env[name] || dotenv[name] || fallback;

function parseArgs(argv) {
  const options = { mode: argv[0], dir: '', concurrency: 8 };
  for (let i = 1; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--dir' || arg === '--bucket' || arg === '--endpoint' || arg === '--concurrency') {
      options[arg.slice(2)] = argv[i + 1];
      i += 1;
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }
  if (!['backup', 'restore'].includes(options.mode)) {
    throw new Error('First argument must be "backup" or "restore".');
  }
  if (!options.dir) throw new Error('--dir is required.');
  options.concurrency = Number(options.concurrency) || 8;
  return options;
}

const options = parseArgs(process.argv.slice(2));

const bucket = options.bucket || setting('S3_BUCKET', 'aftercare');
const endpoint = options.endpoint || setting('S3_ENDPOINT', 'http://127.0.0.1:8333');

const client = new S3Client({
  endpoint,
  region: setting('S3_REGION', 'ap-southeast-1'),
  forcePathStyle: setting('S3_FORCE_PATH_STYLE', 'true') === 'true',
  credentials: {
    accessKeyId: setting('S3_ACCESS_KEY', 'aftercare_dev'),
    secretAccessKey: setting('S3_SECRET_KEY', 'aftercare_dev_secret'),
  },
  requestChecksumCalculation: 'WHEN_REQUIRED',
  responseChecksumValidation: 'WHEN_REQUIRED',
});

function safeLocalPath(root, key) {
  const target = resolve(root, key.split('/').join(sep));
  const base = resolve(root);
  if (target !== base && !target.startsWith(base + sep)) {
    throw new Error(`Refusing object key outside the backup directory: ${key}`);
  }
  return target;
}

async function listObjects() {
  const keys = [];
  let token;
  do {
    const page = await client.send(
      new ListObjectsV2Command({ Bucket: bucket, ContinuationToken: token }),
    );
    for (const item of page.Contents ?? []) {
      if (item.Key && !item.Key.endsWith('/')) {
        keys.push({ key: item.Key, size: item.Size ?? 0, etag: item.ETag ?? '' });
      }
    }
    token = page.IsTruncated ? page.NextContinuationToken : undefined;
  } while (token);
  return keys;
}

async function mapWithLimit(items, limit, worker) {
  let cursor = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (cursor < items.length) {
      const index = cursor;
      cursor += 1;
      await worker(items[index], index);
    }
  });
  await Promise.all(runners);
}

async function backup() {
  const root = resolve(options.dir);
  await mkdir(root, { recursive: true });

  const objects = await listObjects();
  const manifest = [];
  let bytes = 0;

  await mapWithLimit(objects, options.concurrency, async (item) => {
    const response = await client.send(new GetObjectCommand({ Bucket: bucket, Key: item.key }));
    const body = await response.Body.transformToByteArray();
    const target = safeLocalPath(root, item.key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
    bytes += body.length;
    manifest.push({
      key: item.key,
      size: body.length,
      etag: item.etag,
      contentType: response.ContentType ?? 'application/octet-stream',
      lastModified: response.LastModified ? response.LastModified.toISOString() : null,
    });
  });

  await writeFile(
    join(root, 'manifest.json'),
    `${JSON.stringify({ bucket, endpoint, createdAt: new Date().toISOString(), objects: manifest }, null, 2)}\n`,
  );

  console.log(`S3 backup: ${manifest.length} object(s), ${bytes} byte(s) -> ${root}`);
  return { objects: manifest.length, bytes };
}

async function walk(root, current = root) {
  const entries = await readdir(current, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = join(current, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walk(root, full)));
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return files;
}

async function restore() {
  const root = resolve(options.dir);
  if (!existsSync(root)) throw new Error(`Backup directory not found: ${root}`);

  const manifestPath = join(root, 'manifest.json');
  let entries;
  if (existsSync(manifestPath)) {
    const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
    entries = manifest.objects.map((item) => ({
      key: item.key,
      file: safeLocalPath(root, item.key),
      contentType: item.contentType,
    }));
  } else {
    entries = (await walk(root))
      .filter((file) => !file.endsWith('manifest.json'))
      .map((file) => ({
        key: relative(root, file).split(sep).join('/'),
        file,
        contentType: 'application/octet-stream',
      }));
  }

  let bytes = 0;
  await mapWithLimit(entries, options.concurrency, async (entry) => {
    if (!existsSync(entry.file)) throw new Error(`Missing object body: ${entry.file}`);
    const info = await stat(entry.file);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: entry.key,
        Body: createReadStream(entry.file),
        ContentLength: info.size,
        ContentType: entry.contentType || 'application/octet-stream',
      }),
    );
    bytes += info.size;
  });

  console.log(`S3 restore: ${entries.length} object(s), ${bytes} byte(s) -> s3://${bucket}`);
  return { objects: entries.length, bytes };
}

try {
  const result = options.mode === 'backup' ? await backup() : await restore();
  console.log(JSON.stringify({ mode: options.mode, bucket, endpoint, ...result }));
  process.exit(0);
} catch (error) {
  console.error(`S3 ${options.mode} failed: ${error instanceof Error ? error.message : error}`);
  process.exit(1);
}
