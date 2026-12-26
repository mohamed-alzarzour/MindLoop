import fs from "fs/promises";
import path from "path";
import { UTApi, UTFile } from "uploadthing/server";
import { config } from "../config.js";

let cachedUtApi: UTApi | null = null;

function getUploadThingApi(): UTApi | null {
  if (!config.uploadthingToken) return null;
  if (!cachedUtApi) {
    cachedUtApi = new UTApi({ token: config.uploadthingToken });
  }
  return cachedUtApi;
}

export interface StoredMediaResult {
  url: string;
  filename: string;
  size: number;
  provider: "uploadthing" | "local";
  fileKey?: string;
}

/**
 * Stores a validated media buffer on UploadThing when UPLOADTHING_TOKEN is configured,
 * with automatic fallback to local disk (`uploads/`) for offline development & tests.
 */
export async function storeUploadedMedia(params: {
  buffer: Buffer;
  filename: string;
  mimetype: string;
  localUrlMode: "relative" | "absolute";
}): Promise<StoredMediaResult> {
  const utapi = getUploadThingApi();

  if (utapi && config.mediaStorage !== "local") {
    const utFile = new UTFile(
      [new Uint8Array(params.buffer)],
      params.filename,
      { type: params.mimetype } as ConstructorParameters<typeof UTFile>[2]
    );
    const result = await utapi.uploadFiles(utFile);

    if (result.error || !result.data) {
      throw new Error(
        result.error?.message || "UploadThing file upload failed"
      );
    }

    const uploadedUrl = result.data.ufsUrl || result.data.url;
    return {
      url: uploadedUrl,
      filename: result.data.name || params.filename,
      size: result.data.size ?? params.buffer.length,
      provider: "uploadthing",
      fileKey: result.data.key,
    };
  }

  // Local disk fallback (dev / tests)
  const uploadsDir = path.resolve(process.cwd(), "uploads");
  await fs.mkdir(uploadsDir, { recursive: true });
  await fs.writeFile(path.join(uploadsDir, params.filename), params.buffer);

  const url =
    params.localUrlMode === "relative"
      ? `/uploads/${params.filename}`
      : `${config.mediaBaseUrl}/${params.filename}`;

  return {
    url,
    filename: params.filename,
    size: params.buffer.length,
    provider: "local",
  };
}
