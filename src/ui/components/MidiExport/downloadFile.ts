/** Saving bytes as a file from the page (MIDI export; backups in M4). */

/** Save bytes as a file through a temporary link (the standard way to download from a page). */
export function downloadFile(
  bytes: Uint8Array,
  name: string,
  type: string,
  doc: Document = document,
): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type }));
  const a = doc.createElement('a');
  a.href = url;
  a.download = name;
  doc.body.append(a);
  a.click();
  a.remove();
  // Revoke later: some browsers start the download asynchronously.
  globalThis.setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 10_000);
}
