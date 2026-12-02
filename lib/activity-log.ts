import { apiRequest } from "./api";

export type ActivityStatus = "Success" | "Gagal" | "Update";

export type ActivityLogRecord = {
  id: number;
  userId: number | null;
  userName: string;
  userRole: string;
  action: string;
  status: string;
  details: string | null;
  ipAddress: string | null;
  createdAt: string;
};

export type LogActivityInput = {
  userId?: number | null;
  userName: string;
  userRole: string;
  action: string;
  status: ActivityStatus | string;
  details?: string | null;
  ipAddress?: string | null;
};

export async function getActivityLogs(limit = 50): Promise<ActivityLogRecord[]> {
  return apiRequest<ActivityLogRecord[]>(`/api/activities?limit=${limit}`);
}

export async function logActivity(input: LogActivityInput): Promise<void> {
  await apiRequest("/api/activities", {
    method: "POST",
    body: input,
  });
}

export function normalizeActivityStatus(status: string): ActivityStatus {
  if (status === "Gagal") return "Gagal";
  if (status === "Update") return "Update";
  return "Success";
}

export function formatRelativeTimeId(
  isoTimestamp: string,
  nowMs: number = Date.now(),
): string {
  const dateMs = Date.parse(isoTimestamp);
  if (!Number.isFinite(dateMs)) return "-";

  const diffSeconds = Math.max(0, Math.floor((nowMs - dateMs) / 1000));
  if (diffSeconds < 60) return "Baru saja";

  const diffMinutes = Math.floor(diffSeconds / 60);
  if (diffMinutes < 60) return `${diffMinutes} menit lalu`;

  const diffHours = Math.floor(diffMinutes / 60);
  if (diffHours < 24) return `${diffHours} jam lalu`;

  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays} hari lalu`;

  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(dateMs));
}
