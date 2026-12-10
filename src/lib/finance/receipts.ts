export const MAX_RECEIPT_BYTES = 5 * 1024 * 1024; // 5 MB (matches 0003_storage_receipts.sql)

export const ALLOWED_RECEIPT_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "application/pdf",
] as const;

export function sanitizeReceiptFilename(filename: string): string {
  const cleaned = filename
    .trim()
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .replace(/_+/g, "_");
  return cleaned.slice(0, 80) || "receipt";
}

/**
 * Matches Storage RLS policy: `<workspace_id>/<user_id>/<filename>`.
 */
export function buildReceiptStoragePath(
  workspaceId: string,
  userId: string,
  filename: string
): string {
  const uniquePrefix =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID()
      : `${Date.now()}`;
  return `${workspaceId}/${userId}/${uniquePrefix}-${sanitizeReceiptFilename(filename)}`;
}

export function isReceiptPathValidForWorkspace(
  receiptPath: string,
  workspaceId: string
): boolean {
  const pattern = new RegExp(
    `^${workspaceId}/[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}/[^/]+$`
  );
  return pattern.test(receiptPath);
}
