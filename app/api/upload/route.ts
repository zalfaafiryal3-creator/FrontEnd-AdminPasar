import crypto from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getSupabaseServerClient } from "../../../lib/supabase-server";
import { jsonError, requireStaff } from "../../../lib/server-auth";

export const runtime = "nodejs";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/jpg",
]);
const MAX_SIZE_BYTES = 5 * 1024 * 1024;

type CloudinaryConfig = {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
};

function cleanEnv(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "").trim();
}

function sanitizeFolder(raw: FormDataEntryValue | null): string {
  if (typeof raw !== "string") return "stores";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "stores";
}

function resolveImageMime(file: File): string | null {
  const rawType = file.type.trim().toLowerCase();
  if (rawType === "image/pjpeg" || rawType === "image/jpg") return "image/jpeg";
  if (ALLOWED_TYPES.has(rawType)) return rawType;

  const ext = file.name.split(".").pop()?.trim().toLowerCase();
  if (ext === "jpg" || ext === "jpeg") return "image/jpeg";
  if (ext === "png") return "image/png";
  if (ext === "webp") return "image/webp";
  return null;
}

function extensionForMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

function resolveCloudinaryConfig(): CloudinaryConfig | null {
  const cloudName = cleanEnv(
    process.env.CLOUDINARY_CLOUD_NAME ?? process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
  );
  const apiKey = cleanEnv(
    process.env.CLOUDINARY_API_KEY ?? process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
  );
  const apiSecret = cleanEnv(process.env.CLOUDINARY_API_SECRET);

  if (cloudName && apiKey && apiSecret) {
    return { cloudName, apiKey, apiSecret };
  }

  const cloudinaryUrl = cleanEnv(process.env.CLOUDINARY_URL);
  if (!cloudinaryUrl) return null;

  try {
    const parsed = new URL(cloudinaryUrl);
    if (
      parsed.protocol === "cloudinary:" &&
      parsed.hostname &&
      parsed.username &&
      parsed.password
    ) {
      return {
        cloudName: decodeURIComponent(parsed.hostname),
        apiKey: decodeURIComponent(parsed.username),
        apiSecret: decodeURIComponent(parsed.password),
      };
    }
  } catch {
    // Ignore malformed CLOUDINARY_URL; handled as unconfigured below.
  }

  return null;
}

function getMissingCloudinaryKeys(): string[] {
  if (resolveCloudinaryConfig()) return [];
  const missing: string[] = [];
  if (
    !cleanEnv(
      process.env.CLOUDINARY_CLOUD_NAME ?? process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME,
    )
  ) {
    missing.push("CLOUDINARY_CLOUD_NAME");
  }
  if (
    !cleanEnv(
      process.env.CLOUDINARY_API_KEY ?? process.env.NEXT_PUBLIC_CLOUDINARY_API_KEY,
    )
  ) {
    missing.push("CLOUDINARY_API_KEY");
  }
  if (!cleanEnv(process.env.CLOUDINARY_API_SECRET)) {
    missing.push("CLOUDINARY_API_SECRET");
  }
  return missing;
}

export async function GET() {
  const configured = Boolean(resolveCloudinaryConfig());
  return NextResponse.json({
    activeProvider: configured ? "cloudinary" : "supabase",
    cloudinaryConfigured: configured,
    missingKeys: getMissingCloudinaryKeys(),
  });
}

async function uploadToCloudinary(
  buffer: Buffer,
  mimeType: string,
  folder: string,
  config: CloudinaryConfig,
) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const cloudinaryFolder = `pasar-oro-oro-dowo/${folder}`;
  const signaturePayload = `folder=${cloudinaryFolder}&timestamp=${timestamp}${config.apiSecret}`;
  const signature = crypto
    .createHash("sha1")
    .update(signaturePayload)
    .digest("hex");

  const dataUri = `data:${mimeType};base64,${buffer.toString("base64")}`;
  const payload = new FormData();
  payload.append("file", dataUri);
  payload.append("api_key", config.apiKey);
  payload.append("timestamp", timestamp);
  payload.append("folder", cloudinaryFolder);
  payload.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${encodeURIComponent(config.cloudName)}/image/upload`,
    { method: "POST", body: payload },
  );

  const result = (await response.json()) as {
    secure_url?: string;
    public_id?: string;
    error?: { message?: string };
  };

  if (!response.ok || !result.secure_url) {
    throw new Error(
      result.error?.message || "Gagal mengunggah berkas ke Cloudinary.",
    );
  }

  return {
    url: result.secure_url,
    publicId: result.public_id ?? "",
    provider: "cloudinary" as const,
    message: "Foto berhasil diunggah ke Cloudinary.",
  };
}

export async function POST(request: NextRequest) {
  try {
    const formData = await request.formData();
    const folder = sanitizeFolder(formData.get("folder"));
    const isPublicReviewUpload = folder === "market-reviews";

    if (!isPublicReviewUpload) {
      const auth = await requireStaff(request);
      if ("response" in auth) return auth.response;
    }

    const fileEntry = formData.get("file");

    if (!(fileEntry instanceof File)) {
      return jsonError("Tidak ada file gambar yang dipilih.", 400);
    }

    const mimeType = resolveImageMime(fileEntry);
    if (!mimeType) {
      return jsonError(
        "Format file tidak didukung. Harap unggah file JPG, PNG, atau WebP.",
        400,
      );
    }

    if (fileEntry.size > MAX_SIZE_BYTES) {
      return jsonError("Ukuran file terlalu besar. Maksimal 5MB.", 400);
    }

    const buffer = Buffer.from(await fileEntry.arrayBuffer());
    const cloudinaryConfig = resolveCloudinaryConfig();

    if (cloudinaryConfig) {
      const uploaded = await uploadToCloudinary(
        buffer,
        mimeType,
        folder,
        cloudinaryConfig,
      );
      return NextResponse.json(uploaded, { status: 200 });
    }

    console.warn(
      "[/api/upload] Kredensial Cloudinary belum diset di environment server; fallback ke Supabase Storage.",
    );

    const supabase = getSupabaseServerClient();
    const bucket = (
      process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "images"
    ).trim();
    const filePath = `${folder}/${crypto.randomUUID()}.${extensionForMime(mimeType)}`;

    let { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, buffer, {
        contentType: mimeType,
        upsert: false,
      });

    if (uploadError && /not found/i.test(uploadError.message)) {
      await supabase.storage.createBucket(bucket, { public: true });
      const retry = await supabase.storage
        .from(bucket)
        .upload(filePath, buffer, {
          contentType: mimeType,
          upsert: false,
        });
      uploadError = retry.error;
    }

    if (uploadError) {
      return jsonError(uploadError.message, 500);
    }

    const { data: publicUrlData } = supabase.storage
      .from(bucket)
      .getPublicUrl(filePath);

    return NextResponse.json({
      url: publicUrlData.publicUrl,
      publicId: filePath,
      provider: "supabase" as const,
      message: "Foto berhasil diunggah ke Supabase Storage.",
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Gagal mengunggah foto.",
      500,
    );
  }
}
