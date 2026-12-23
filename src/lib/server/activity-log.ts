const REMOTE_API = (
  process.env.NEXT_PUBLIC_API_BASE ?? "https://stl-api-testing.herokuapp.com"
).replace(/\/$/, "");

export type WebActivityInput = {
  action: string;
  method: string;
  path: string;
  summary: string;
  success?: boolean;
  statusCode?: number;
  details?: Record<string, unknown>;
};

function authToken(req: Request): string {
  return String(
    req.headers.get("auth-token") ||
      req.headers.get("authorization") ||
      req.headers.get("Authorization") ||
      "",
  )
    .replace(/^Bearer\s+/i, "")
    .trim();
}

/** Record a Next.js write that never reached STLAPI. Failures stay off the user path. */
export async function ingestWebActivity(
  req: Request,
  input: WebActivityInput,
): Promise<void> {
  const token = authToken(req);
  if (!token) return;
  try {
    const res = await fetch(`${REMOTE_API}/admin/activity-log/ingest`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: token,
        "auth-token": token,
        "x-stl-client": "web",
      },
      body: JSON.stringify({
        action: input.action,
        method: input.method,
        path: input.path,
        summary: input.summary,
        success: input.success !== false,
        statusCode: input.statusCode ?? 200,
        details: input.details,
      }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error("[activity-log] ingest failed", res.status, text);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    console.error("[activity-log] ingest failed", message);
  }
}
