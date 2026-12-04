import { mkdir, readFile, unlink, writeFile } from "node:fs/promises";
import { dirname, isAbsolute, relative, resolve } from "node:path";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";

export interface AssetStore {
  put(key: string, body: Uint8Array, contentType: string): Promise<string>;
  get(key: string): Promise<Uint8Array>;
  delete(key: string): Promise<void>;
}

export class MemoryAssetStore implements AssetStore {
  private readonly objects = new Map<string, { body: Uint8Array; contentType: string }>();

  async put(key: string, body: Uint8Array, contentType: string): Promise<string> {
    this.objects.set(key, { body, contentType });
    return key;
  }

  async get(key: string): Promise<Uint8Array> {
    const object = this.objects.get(key);
    if (!object) throw new Error(`Asset not found: ${key}`);
    return object.body;
  }

  async delete(key: string): Promise<void> {
    this.objects.delete(key);
  }
}

export class DiskAssetStore implements AssetStore {
  private readonly root: string;

  constructor(root = process.env.ASSET_DIR ?? ".data/assets") {
    this.root = resolve(root);
  }

  private pathForKey(key: string): string {
    if (!key || key.includes("\0") || isAbsolute(key)) throw new Error("Invalid asset key");
    const target = resolve(this.root, key);
    const rel = relative(this.root, target);
    if (rel.startsWith("..") || isAbsolute(rel)) throw new Error("Invalid asset key");
    return target;
  }

  async put(key: string, body: Uint8Array, _contentType: string): Promise<string> {
    const target = this.pathForKey(key);
    await mkdir(dirname(target), { recursive: true });
    await writeFile(target, body);
    return key;
  }

  async get(key: string): Promise<Uint8Array> {
    return new Uint8Array(await readFile(this.pathForKey(key)));
  }

  async delete(key: string): Promise<void> {
    try {
      await unlink(this.pathForKey(key));
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== "ENOENT") throw error;
    }
  }
}

export class S3AssetStore implements AssetStore {
  private readonly client: S3Client;
  private readonly bucket: string;

  constructor() {
    this.bucket = process.env.S3_BUCKET ?? "";
    this.client = new S3Client({
      endpoint: process.env.S3_ENDPOINT || undefined,
      region: process.env.S3_REGION ?? "auto",
      credentials:
        process.env.S3_ACCESS_KEY_ID && process.env.S3_SECRET_ACCESS_KEY
          ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY }
          : undefined,
    });
  }

  async put(key: string, body: Uint8Array, contentType: string): Promise<string> {
    await this.client.send(new PutObjectCommand({ Bucket: this.bucket, Key: key, Body: body, ContentType: contentType }));
    return key;
  }

  async get(key: string): Promise<Uint8Array> {
    const result = await this.client.send(new GetObjectCommand({ Bucket: this.bucket, Key: key }));
    if (!result.Body) throw new Error(`Asset not found: ${key}`);
    return result.Body.transformToByteArray();
  }

  async delete(key: string): Promise<void> {
    await this.client.send(new DeleteObjectCommand({ Bucket: this.bucket, Key: key }));
  }
}

const globalForAssets = globalThis as unknown as { travelMemoryAssetStore?: MemoryAssetStore };

export function createAssetStore(): AssetStore {
  if (process.env.S3_BUCKET) return new S3AssetStore();
  if (process.env.ASSET_STORE === "local") return new DiskAssetStore();
  if (process.env.ASSET_STORE === "memory") {
    globalForAssets.travelMemoryAssetStore ??= new MemoryAssetStore();
    return globalForAssets.travelMemoryAssetStore;
  }
  if (process.env.NODE_ENV === "production" && process.env.NEXT_PHASE !== "phase-production-build") {
    throw new Error("S3_BUCKET is required unless ASSET_STORE=memory or local is explicitly set");
  }
  globalForAssets.travelMemoryAssetStore ??= new MemoryAssetStore();
  return globalForAssets.travelMemoryAssetStore;
}
