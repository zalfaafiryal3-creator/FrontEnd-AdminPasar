// Fungsi untuk mengirim request ke Next.js App Router API routes (/api/...) yang terhubung ke Supabase.
// Login disimpan sebagai cookie httpOnly same-origin, jadi cukup credentials: "include".

export class ApiError extends Error {
  status: number;
  errors: string[];

  constructor(message: string, status: number, errors: string[] = []) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.errors = errors;
  }
}

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
};

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const hasBody = options.body !== undefined;

  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? "GET",
      headers: hasBody ? { "Content-Type": "application/json" } : undefined,
      body: hasBody ? JSON.stringify(options.body) : undefined,
      credentials: "include",
    });
  } catch {
    throw new ApiError("Tidak dapat terhubung ke server. Silakan coba lagi.", 0);
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // balasan bukan JSON
  }

  if (!response.ok) {
    const body = (data ?? {}) as { error?: unknown; errors?: unknown };
    const message =
      typeof body.error === "string" ? body.error : "Terjadi kesalahan. Silakan coba lagi.";
    const errors = Array.isArray(body.errors)
      ? body.errors.filter((item): item is string => typeof item === "string")
      : [];
    throw new ApiError(message, response.status, errors);
  }

  return data as T;
}

export async function uploadImageToCloudinary(
  file: File,
  folder = "stores",
): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  if (folder) {
    formData.append("folder", folder);
  }

  let response: Response;
  try {
    response = await fetch("/api/upload", {
      method: "POST",
      body: formData,
      credentials: "include",
    });
  } catch {
    throw new ApiError(
      "Tidak dapat terhubung ke server saat mengunggah foto.",
      0,
    );
  }

  let data: unknown = null;
  try {
    data = await response.json();
  } catch {
    // balasan bukan JSON
  }

  if (!response.ok) {
    const body = (data ?? {}) as { error?: unknown };
    const message =
      typeof body.error === "string"
        ? body.error
        : "Gagal mengunggah foto.";
    throw new ApiError(message, response.status);
  }

  const result = data as { url?: string };
  if (!result.url) {
    throw new ApiError("URL foto tidak ditemukan dalam respon upload.", 500);
  }
  return result.url;
}
