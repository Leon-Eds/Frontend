import { DownloadError } from "@/lib/api";
import { saveBlob } from "@/components/staff-attendance/status";

/**
 * Download a card PDF. Cards are locked (403) until they're paid for this session; that case
 * comes back as "locked" so the page can explain it instead of showing a raw error.
 */
export async function downloadIdCard(fetcher: () => Promise<Blob>, fileName: string): Promise<"ok" | "locked"> {
  try {
    saveBlob(await fetcher(), fileName);
    return "ok";
  } catch (err) {
    if (err instanceof DownloadError && err.status === 403) return "locked";
    throw err;
  }
}
