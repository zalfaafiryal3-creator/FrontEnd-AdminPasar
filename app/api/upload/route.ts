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

function sanitizeFolder(raw: FormDataEntryValue | null): string {
  if (typeof raw !== "string") return "stores";
  const cleaned = raw.trim().replace(/[^a-zA-Z0-9_-]/g, "");
  return cleaned || "stores";
}

function extensionForMime(mime: string): string {
  if (mime === "image/png") return "png";
  if (mime === "image/webp") return "webp";
  return "jpg";
}

async function uploadToCloudinary(
  file: File,
  folder: string,
  cloudName: string,
  apiKey: string,
  apiSecret: string,
) {
  const timestamp = Math.floor(Date.now() / 1000).toString();
  const cloudinaryFolder = `pasar-oro-oro-dowo/${folder}`;
  const signaturePayload = `folder=${cloudinaryFolder}&timestamp=${timestamp}${apiSecret}`;
  const signature = crypto.createHash("sha1").update(signaturePayload).digest("hex");

  const payload = new FormData();
  payload.append("file", file);
  payload.append("api_key", apiKey);
  payload.append("timestamp", timestamp);
  payload.append("folder", cloudinaryFolder);
  payload.append("signature", signature);

  const response = await fetch(
    `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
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

    if (!ALLOWED_TYPES.has(fileEntry.type)) {
      return jsonError(
        "Format file tidak didukung. Harap unggah file JPG, PNG, atau WebP.",
        400,
      );
    }

    if (fileEntry.size > MAX_SIZE_BYTES) {
      return jsonError("Ukuran file terlalu besar. Maksimal 5MB.", 400);
    }

    const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim();
    const apiKey = process.env.CLOUDINARY_API_KEY?.trim();
    const apiSecret = process.env.CLOUDINARY_API_SECRET?.trim();

    if (cloudName && apiKey && apiSecret) {
      const uploaded = await uploadToCloudinary(
        fileEntry,
        folder,
        cloudName,
        apiKey,
        apiSecret,
      );
      return NextResponse.json(uploaded, { status: 200 });
    }

    const supabase = getSupabaseServerClient();
    const bucket = (
      process.env.NEXT_PUBLIC_SUPABASE_STORAGE_BUCKET || "images"
    ).trim();
    const filePath = `${folder}/${crypto.randomUUID()}.${extensionForMime(fileEntry.type)}`;
    const buffer = Buffer.from(await fileEntry.arrayBuffer());

    let { error: uploadError } = await supabase.storage
      .from(bucket)
      .upload(filePath, buffer, {
        contentType: fileEntry.type,
        upsert: false,
      });

    if (uploadError && /not found/i.test(uploadError.message)) {
      await supabase.storage.createBucket(bucket, { public: true });
      const retry = await supabase.storage
        .from(bucket)
        .upload(filePath, buffer, {
          contentType: fileEntry.type,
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
      message: "Foto berhasil diunggah ke Supabase Storage.",
    });
  } catch (error) {
    return jsonError(
      error instanceof Error ? error.message : "Gagal mengunggah foto.",
      500,
    );
  }
}
