import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { env } from "../config/env";

export const MAX_RECEIPT_SIZE_BYTES = 5 * 1024 * 1024;

export const ALLOWED_RECEIPT_MIME_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/pdf": "pdf",
} as const;

export type AllowedReceiptMimeType = keyof typeof ALLOWED_RECEIPT_MIME_TYPES;

const UPLOAD_URL_EXPIRES_IN_SECONDS = 120;
const DOWNLOAD_URL_EXPIRES_IN_SECONDS = 300;

let cachedClient: S3Client | null = null;
let cachedRegion: string | null = null;

function getBucketName(): string {
  if (!env.AWS_S3_BUCKET) {
    throw new Error("S3 receipt storage is not configured");
  }
  return env.AWS_S3_BUCKET;
}

function getS3Client(): S3Client {
  const region = env.AWS_S3_REGION ?? process.env.AWS_REGION ?? "us-east-1";
  if (!cachedClient || cachedRegion !== region) {
    cachedClient = new S3Client({ region });
    cachedRegion = region;
  }
  return cachedClient;
}

function sanitizeReceiptName(fileName: string): string {
  const baseName = path.basename(fileName).trim();
  const cleaned = baseName
    .replace(/[\r\n\t<>:"/\\|?*\u0000-\u001F]/g, "_")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) {
    return "comprovante";
  }

  return cleaned.slice(0, 180);
}

export function isReceiptStorageConfigured(): boolean {
  return Boolean(env.AWS_S3_BUCKET);
}

interface CreateReceiptUploadUrlInput {
  userId: string;
  transactionId: string;
  fileName: string;
  contentType: AllowedReceiptMimeType;
  fileSize: number;
}

export async function createReceiptUploadUrl(
  input: CreateReceiptUploadUrlInput,
): Promise<{
  uploadUrl: string;
  receiptKey: string;
  receiptName: string;
  expiresIn: number;
}> {
  const bucket = getBucketName();
  const ext = ALLOWED_RECEIPT_MIME_TYPES[input.contentType];
  const receiptName = sanitizeReceiptName(input.fileName);
  const receiptKey = `receipts/${input.userId}/${input.transactionId}/${randomUUID()}.${ext}`;

  const command = new PutObjectCommand({
    Bucket: bucket,
    Key: receiptKey,
    ContentType: input.contentType,
    ContentLength: input.fileSize,
  });

  const uploadUrl = await getSignedUrl(getS3Client(), command, {
    expiresIn: UPLOAD_URL_EXPIRES_IN_SECONDS,
  });

  return {
    uploadUrl,
    receiptKey,
    receiptName,
    expiresIn: UPLOAD_URL_EXPIRES_IN_SECONDS,
  };
}

export async function createReceiptDownloadUrl(receiptKey: string): Promise<{
  url: string;
  expiresIn: number;
}> {
  const bucket = getBucketName();
  const command = new GetObjectCommand({
    Bucket: bucket,
    Key: receiptKey,
  });

  const url = await getSignedUrl(getS3Client(), command, {
    expiresIn: DOWNLOAD_URL_EXPIRES_IN_SECONDS,
  });

  return {
    url,
    expiresIn: DOWNLOAD_URL_EXPIRES_IN_SECONDS,
  };
}

export async function deleteReceiptObject(receiptKey: string): Promise<void> {
  if (!isReceiptStorageConfigured() || !receiptKey) {
    return;
  }

  try {
    const command = new DeleteObjectCommand({
      Bucket: getBucketName(),
      Key: receiptKey,
    });
    await getS3Client().send(command);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown S3 error";
    console.warn(
      JSON.stringify({
        event: "s3_delete_receipt_failed",
        receiptKey,
        message,
      }),
    );
  }
}
