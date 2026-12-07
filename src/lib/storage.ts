import "server-only";

import { createHash, randomBytes } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const MIME_EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

function validateImage(mimeType: string, size: number) {
  const extension = MIME_EXTENSIONS[mimeType];
  if (!extension) throw new Error("仅支持 JPG、PNG 或 WebP 图片");
  if (size <= 0 || size > 10 * 1024 * 1024) throw new Error("图片大小必须在 10MB 以内");
  return extension;
}

async function saveLocal(buffer: Buffer, extension: string, prefix: string) {
  const hash = createHash("sha256").update(buffer).digest("hex").slice(0, 16);
  const name = `${prefix}-${hash}-${randomBytes(3).toString("hex")}.${extension}`;
  const directory = path.join(process.cwd(), "public", "uploads", "categories");
  await mkdir(directory, { recursive: true });
  await writeFile(path.join(directory, name), buffer);
  return { url: `/uploads/categories/${name}`, storageKey: `uploads/categories/${name}` };
}

async function saveCos(buffer: Buffer, extension: string, prefix: string, mimeType: string) {
  const { default: COS } = await import("cos-nodejs-sdk-v5");
  const bucket = process.env.TENCENT_COS_BUCKET;
  const region = process.env.TENCENT_COS_REGION;
  const secretId = process.env.TENCENT_SECRET_ID;
  const secretKey = process.env.TENCENT_SECRET_KEY;
  if (!bucket || !region || !secretId || !secretKey) throw new Error("COS 配置不完整");
  const key = `categories/${prefix}-${Date.now()}-${randomBytes(5).toString("hex")}.${extension}`;
  const cos = new COS({ SecretId: secretId, SecretKey: secretKey });
  await new Promise<void>((resolve, reject) => {
    cos.putObject(
      { Bucket: bucket, Region: region, Key: key, Body: buffer, ContentType: mimeType },
      (error) => (error ? reject(error) : resolve()),
    );
  });
  const baseUrl = process.env.TENCENT_COS_PUBLIC_URL?.replace(/\/$/, "");
  const url = baseUrl || `https://${bucket}.cos.${region}.myqcloud.com`;
  return { url: `${url}/${key}`, storageKey: key };
}

export async function saveImageBuffer(
  buffer: Buffer,
  mimeType: string,
  prefix = "category",
) {
  const extension = validateImage(mimeType, buffer.length);
  if (process.env.STORAGE_DRIVER === "cos") return saveCos(buffer, extension, prefix, mimeType);
  return saveLocal(buffer, extension, prefix);
}

export async function saveUploadedImage(file: File, prefix = "category") {
  const buffer = Buffer.from(await file.arrayBuffer());
  return saveImageBuffer(buffer, file.type, prefix);
}

export async function imageBufferFromUrl(url: string) {
  if (url.startsWith("/")) return readFile(path.join(process.cwd(), "public", url));
  const response = await fetch(url);
  if (!response.ok) throw new Error(`无法读取大类图片：${url}`);
  return Buffer.from(await response.arrayBuffer());
}
