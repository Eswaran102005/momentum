import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  MAX_CAPTURE_UPLOAD_BYTES,
  type AllowedUploadMimeType,
  type PresignUploadRequest,
  type PresignUploadResponse,
} from '@momentum/shared';
import type { AppEnv } from '../config/env.js';
import { badRequest, notFound, serviceUnavailable, unauthorized } from '../errors/AppError.js';

export interface PresignUrlContext {
  apiBaseUrl?: string;
}

export interface IStorageService {
  isConfigured(): boolean;
  createPresignedUpload(
    ownerId: string,
    input: PresignUploadRequest,
    context?: PresignUrlContext
  ): Promise<PresignUploadResponse>;
  createPresignedDownload(
    objectKey: string,
    expiresInSeconds?: number,
    context?: PresignUrlContext
  ): Promise<string>;
  getObjectBytes(objectKey: string): Promise<Buffer>;
}

const PRESIGN_EXPIRY_SECONDS = 300;
const SAFE_KEY_RE = /^captures\/[a-zA-Z0-9_-]+\/[a-zA-Z0-9._-]+$/;

function sanitizeFileName(name: string): string {
  const base = name.replace(/[^a-zA-Z0-9._-]/g, '_');
  return base.slice(0, 80) || 'capture';
}

export function validateUploadedFileContent(
  bytes: Buffer,
  mimeType: AllowedUploadMimeType
): void {
  if (bytes.length === 0 || bytes.length > MAX_CAPTURE_UPLOAD_BYTES) {
    throw badRequest('Uploaded file is empty or exceeds 15 MB limit');
  }

  let valid = true;
  switch (mimeType) {
    case 'image/jpeg':
      valid = bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff;
      break;
    case 'image/png':
      valid =
        bytes.length >= 8 &&
        bytes[0] === 0x89 &&
        bytes[1] === 0x50 &&
        bytes[2] === 0x4e &&
        bytes[3] === 0x47 &&
        bytes[4] === 0x0d &&
        bytes[5] === 0x0a &&
        bytes[6] === 0x1a &&
        bytes[7] === 0x0a;
      break;
    case 'image/webp':
      valid =
        bytes.length >= 12 &&
        bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
        bytes.subarray(8, 12).toString('ascii') === 'WEBP';
      break;
    case 'application/pdf':
      valid = bytes.subarray(0, Math.min(bytes.length, 1024)).includes('%PDF-');
      break;
    case 'audio/wav':
      valid =
        bytes.length >= 16 &&
        bytes.subarray(0, 4).toString('ascii') === 'RIFF' &&
        bytes.subarray(8, 12).toString('ascii') === 'WAVE';
      break;
    case 'audio/webm':
      valid =
        bytes.length >= 16 &&
        bytes[0] === 0x1a &&
        bytes[1] === 0x45 &&
        bytes[2] === 0xdf &&
        bytes[3] === 0xa3;
      break;
    case 'audio/m4a':
    case 'audio/x-m4a':
    case 'audio/mp4':
      valid = bytes.length >= 16 && bytes.subarray(4, 8).toString('ascii') === 'ftyp';
      break;
    case 'audio/mpeg':
      valid =
        bytes.length >= 16 &&
        (bytes.subarray(0, 3).toString('ascii') === 'ID3' ||
          (bytes[0] === 0xff && bytes[1] !== undefined && (bytes[1] & 0xe0) === 0xe0));
      break;
  }

  if (!valid) {
    throw badRequest(
      `Uploaded file content is invalid or corrupted for ${mimeType}. Please re-select the file and try again.`
    );
  }
}

export class S3StorageService implements IStorageService {
  private readonly client: S3Client | null = null;
  private readonly bucket: string;

  constructor(
    env: Pick<AppEnv, 's3Bucket' | 's3Region' | 's3Endpoint' | 's3AccessKeyId' | 's3SecretAccessKey'>
  ) {
    this.bucket = env.s3Bucket;
    if (env.s3Bucket && env.s3AccessKeyId && env.s3SecretAccessKey) {
      this.client = new S3Client({
        region: env.s3Region,
        ...(env.s3Endpoint ? { endpoint: env.s3Endpoint, forcePathStyle: true } : {}),
        credentials: {
          accessKeyId: env.s3AccessKeyId,
          secretAccessKey: env.s3SecretAccessKey,
        },
      });
    }
  }

  isConfigured(): boolean {
    return this.client !== null && Boolean(this.bucket);
  }

  async createPresignedUpload(
    ownerId: string,
    input: PresignUploadRequest
  ): Promise<PresignUploadResponse> {
    if (!this.client || !this.bucket) {
      throw serviceUnavailable(
        'Private S3 file storage is not configured on this server. Set S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY.'
      );
    }

    const safeName = sanitizeFileName(input.fileName);
    const objectKey = `captures/${ownerId}/${crypto.randomUUID()}-${safeName}`;

    const command = new PutObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
      ContentType: input.mimeType,
      ContentLength: input.sizeBytes,
    });

    const uploadUrl = await getSignedUrl(this.client, command, {
      expiresIn: PRESIGN_EXPIRY_SECONDS,
    });

    return {
      uploadUrl,
      objectKey,
      expiresInSeconds: PRESIGN_EXPIRY_SECONDS,
      requiredHeaders: {
        'Content-Type': input.mimeType,
      },
    };
  }

  async createPresignedDownload(
    objectKey: string,
    expiresInSeconds = PRESIGN_EXPIRY_SECONDS
  ): Promise<string> {
    if (!this.client || !this.bucket) {
      throw serviceUnavailable('Private S3 file storage is not configured on this server.');
    }

    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: objectKey,
    });

    return getSignedUrl(this.client, command, { expiresIn: expiresInSeconds });
  }

  async getObjectBytes(objectKey: string): Promise<Buffer> {
    if (!this.client || !this.bucket) {
      throw serviceUnavailable('Private S3 file storage is not configured on this server.');
    }

    const response = await this.client.send(
      new GetObjectCommand({
        Bucket: this.bucket,
        Key: objectKey,
      })
    );

    if (!response.Body) {
      throw serviceUnavailable('Uploaded file body could not be read from storage.');
    }

    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }
}

export class LocalDiskStorageService implements IStorageService {
  private readonly rootDir: string;

  constructor(
    rootDir: string,
    private readonly signingSecret: string
  ) {
    this.rootDir = path.resolve(rootDir);
  }

  isConfigured(): boolean {
    return true;
  }

  private resolveSafePath(objectKey: string): string {
    if (!SAFE_KEY_RE.test(objectKey)) {
      throw badRequest('Invalid storage object key');
    }
    const target = path.resolve(this.rootDir, objectKey);
    if (!target.startsWith(`${this.rootDir}${path.sep}`)) {
      throw badRequest('Invalid storage path');
    }
    return target;
  }

  private signParams(method: 'PUT' | 'GET', objectKey: string, expires: number, mimeType: string): string {
    return crypto
      .createHmac('sha256', this.signingSecret)
      .update(`${method}:${objectKey}:${expires}:${mimeType}`)
      .digest('hex');
  }

  verifySignedRequest(params: {
    method: 'PUT' | 'GET';
    objectKey: string;
    expires: number;
    mimeType: string;
    signature: string;
  }): void {
    const nowSec = Math.floor(Date.now() / 1000);
    if (!Number.isFinite(params.expires) || params.expires < nowSec) {
      throw unauthorized('Upload URL has expired');
    }
    this.resolveSafePath(params.objectKey);
    const expected = this.signParams(
      params.method,
      params.objectKey,
      params.expires,
      params.mimeType
    );
    const expectedBuf = Buffer.from(expected);
    const sigBuf = Buffer.from(params.signature);
    if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
      throw unauthorized('Invalid upload URL signature');
    }
  }

  async saveUploadedBytes(
    objectKey: string,
    bytes: Buffer,
    expectedMimeType?: AllowedUploadMimeType
  ): Promise<void> {
    if (expectedMimeType) {
      validateUploadedFileContent(bytes, expectedMimeType);
    } else if (bytes.length === 0 || bytes.length > MAX_CAPTURE_UPLOAD_BYTES) {
      throw badRequest('Uploaded file is empty or exceeds 15 MB limit');
    }
    const target = this.resolveSafePath(objectKey);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, bytes);
  }

  async createPresignedUpload(
    ownerId: string,
    input: PresignUploadRequest,
    context?: PresignUrlContext
  ): Promise<PresignUploadResponse> {
    const safeName = sanitizeFileName(input.fileName);
    const objectKey = `captures/${ownerId}/${crypto.randomUUID()}-${safeName}`;
    const expires = Math.floor(Date.now() / 1000) + PRESIGN_EXPIRY_SECONDS;
    const sig = this.signParams('PUT', objectKey, expires, input.mimeType);

    const base = (context?.apiBaseUrl ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
    const qs = new URLSearchParams({
      key: objectKey,
      expires: String(expires),
      mime: input.mimeType,
      sig,
    });

    return {
      uploadUrl: `${base}/uploads/direct?${qs.toString()}`,
      objectKey,
      expiresInSeconds: PRESIGN_EXPIRY_SECONDS,
      requiredHeaders: {
        'Content-Type': input.mimeType,
      },
    };
  }

  async createPresignedDownload(
    objectKey: string,
    expiresInSeconds = PRESIGN_EXPIRY_SECONDS,
    context?: PresignUrlContext
  ): Promise<string> {
    this.resolveSafePath(objectKey);
    const expires = Math.floor(Date.now() / 1000) + expiresInSeconds;
    const sig = this.signParams('GET', objectKey, expires, '');
    const base = (context?.apiBaseUrl ?? 'http://localhost:4000/api/v1').replace(/\/$/, '');
    const qs = new URLSearchParams({
      key: objectKey,
      expires: String(expires),
      sig,
    });
    return `${base}/uploads/direct?${qs.toString()}`;
  }

  async getObjectBytes(objectKey: string): Promise<Buffer> {
    const target = this.resolveSafePath(objectKey);
    try {
      return await fs.readFile(target);
    } catch {
      throw notFound('Uploaded file was not found in local storage');
    }
  }
}
