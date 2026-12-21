// JSON 列を object として読むヘルパー。

export type JsonObject = Record<string, unknown>;

/** Parses a stored JSON column into an object. NULL や壊れた JSON は空オブジェクト扱い。 */
export function parseJsonObject(raw: string | null | undefined): JsonObject {
  if (!raw) return {};
  try {
    const parsed = JSON.parse(raw) as unknown;
    return isPlainObject(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/** Same as parseJsonObject but keeps "未設定" (NULL) distinct from "空オブジェクト". */
export function parseJsonObjectOrNull(raw: string | null | undefined): JsonObject | null {
  if (raw === null || raw === undefined) return null;
  return parseJsonObject(raw);
}

function isPlainObject(value: unknown): value is JsonObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
