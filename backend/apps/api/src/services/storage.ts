import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { randomBytes } from 'node:crypto';
import { loadEnv } from '@connected-care/backend-shared';
import { getStorageCredentials } from './integrations.js';

export function uploadDir() {
  const env = loadEnv();
  return env.UPLOAD_DIR ?? path.join(process.cwd(), 'uploads');
}

async function saveToS3(buffer: Buffer, key: string, config: Awaited<ReturnType<typeof getStorageCredentials>>) {
  if (config.provider === 'local' || !config.bucket) return null;
  try {
    const { S3Client, PutObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: config.region || 'auto',
      endpoint: config.endpoint || undefined,
      credentials: config.accessKey && config.secretKey
        ? { accessKeyId: config.accessKey, secretAccessKey: config.secretKey }
        : undefined,
      forcePathStyle: config.provider === 'r2',
    });
    await client.send(
      new PutObjectCommand({
        Bucket: config.bucket,
        Key: key,
        Body: buffer,
      }),
    );
    return key;
  } catch (err) {
    console.warn('[storage] S3 upload failed, falling back to local:', err);
    return null;
  }
}

async function readFromS3(key: string, config: Awaited<ReturnType<typeof getStorageCredentials>>) {
  if (config.provider === 'local' || !config.bucket) return null;
  try {
    const { S3Client, GetObjectCommand } = await import('@aws-sdk/client-s3');
    const client = new S3Client({
      region: config.region || 'auto',
      endpoint: config.endpoint || undefined,
      credentials: config.accessKey && config.secretKey
        ? { accessKeyId: config.accessKey, secretAccessKey: config.secretKey }
        : undefined,
      forcePathStyle: config.provider === 'r2',
    });
    const res = await client.send(new GetObjectCommand({ Bucket: config.bucket, Key: key }));
    const transform = res.Body?.transformToByteArray;
    const bytes = transform ? await transform.call(res.Body) : null;
    return bytes ? Buffer.from(bytes) : null;
  } catch {
    return null;
  }
}

/**
 * Whether an upload would actually succeed in this environment.
 *
 * `getIntegrationSettings` calls storage "configured" when the provider is
 * local, which is true on a laptop and false on Vercel: there the filesystem is
 * read-only outside /tmp and /tmp does not survive between invocations, so
 * saveUpload refuses with 503. /health reported `storage: true` regardless, so
 * an operator reading it would believe uploads worked while every one failed.
 */
export function storageUsableHere(config: { provider?: string; bucket?: string }): boolean {
  const remote = (config.provider ?? 'local') !== 'local' && Boolean(config.bucket);
  if (remote) return true;
  return !process.env.VERCEL;
}

export async function saveUpload(buffer: Buffer, originalName: string): Promise<string> {
  const safe = originalName.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
  const key = `${Date.now()}-${randomBytes(8).toString('hex')}-${safe}`;
  const config = await getStorageCredentials();
  const s3Key = await saveToS3(buffer, key, config);
  if (s3Key) return `s3:${s3Key}`;

  // On Vercel the filesystem is read-only outside /tmp, and /tmp doesn't survive
  // between invocations -- a "successful" local write there would silently lose
  // the file. Fail loudly and specifically instead of an opaque ENOENT/EROFS.
  if (process.env.VERCEL && config.provider === 'local') {
    const err = new Error('File storage is not configured for production. Set up S3/R2 in Backend Console -> Storage.') as Error & { statusCode: number };
    err.statusCode = 503;
    throw err;
  }

  const dir = uploadDir();
  await mkdir(dir, { recursive: true });
  await writeFile(path.join(dir, key), buffer);
  return key;
}

export async function readUpload(key: string): Promise<Buffer> {
  const config = await getStorageCredentials();
  if (key.startsWith('s3:')) {
    const s3Key = key.slice(3);
    const fromS3 = await readFromS3(s3Key, config);
    if (fromS3) return fromS3;
    return readFile(path.join(uploadDir(), s3Key.replace(/[/\\]/g, '')));
  }
  const safe = key.replace(/[/\\]/g, '');
  const fromS3 = await readFromS3(safe, config);
  if (fromS3) return fromS3;
  return readFile(path.join(uploadDir(), safe));
}

export function mimeFromName(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  if (ext === 'pdf') return 'application/pdf';
  if (ext === 'png') return 'image/png';
  if (ext === 'jpg' || ext === 'jpeg') return 'image/jpeg';
  if (ext === 'webp') return 'image/webp';
  return 'application/octet-stream';
}
