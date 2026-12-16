/** The parts of a fetch or Hono RPC response needed to describe a failure. */
export interface FailedResponse {
  status: number;
  statusText: string;
  text(): Promise<string>;
}

/**
 * Readable reason for a non-2xx API response: the route's `error` string, the
 * first Zod validation issue from zValidator, or the response text / status.
 */
export async function responseErrorMessage(res: FailedResponse): Promise<string> {
  const fallback = `HTTP ${res.status}${res.statusText ? ` ${res.statusText}` : ""}`;
  let text: string;
  try {
    text = await res.text();
  } catch {
    return fallback;
  }
  try {
    const fromJson = messageFromBody(JSON.parse(text));
    if (fromJson) return fromJson;
  } catch {
    // not JSON
  }
  const plain = text.trim();
  return plain && plain.length <= 200 && !plain.startsWith("<") ? plain : fallback;
}

function messageFromBody(body: unknown): string {
  if (!body || typeof body !== "object") return "";
  const error = (body as { error?: unknown }).error;
  if (typeof error === "string") return error;
  if (!error || typeof error !== "object") return "";
  const message = (error as { message?: unknown }).message;
  if (typeof message !== "string") return "";
  // Zod 4 puts the issue list, as JSON, in ZodError.message.
  try {
    const issues = JSON.parse(message) as Array<{ path?: unknown[]; message?: string }>;
    const first = Array.isArray(issues) ? issues[0] : undefined;
    if (first?.message) {
      const path = Array.isArray(first.path) && first.path.length > 0 ? `${first.path.join(".")}: ` : "";
      const more = issues.length > 1 ? ` (+${issues.length - 1} more)` : "";
      return `${path}${first.message}${more}`;
    }
  } catch {
    // plain message
  }
  return message;
}
