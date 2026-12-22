export interface CsvCleanupFs {
  readDirectoryAsync: (dir: string) => Promise<string[]>;
  deleteAsync: (uri: string, options?: { idempotent?: boolean }) => Promise<void>;
}

export const CSV_EXPORT_PREFIX = "spendwise-transactions-";

export async function cleanupStaleCsvExports(
  baseDir: string,
  fsApi: CsvCleanupFs
): Promise<number> {
  let deleted = 0;
  try {
    const entries = await fsApi.readDirectoryAsync(baseDir);
    const staleFiles = entries.filter(
      (name) => name.startsWith(CSV_EXPORT_PREFIX) && name.endsWith(".csv")
    );
    await Promise.all(
      staleFiles.map(async (name) => {
        try {
          await fsApi.deleteAsync(`${baseDir}${name}`, { idempotent: true });
          deleted += 1;
        } catch {
          // Best-effort cache cleanup
        }
      })
    );
  } catch {
    // Ignore directory read errors
  }
  return deleted;
}
