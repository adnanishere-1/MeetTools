
export async function downloadFileToBuffer(
  url: string
): Promise<Buffer> {
  if (!url || typeof url !== "string") {
    throw new Error("Invalid file URL.");
  }

  const response = await fetch(url);

  if (!response.ok) {
    throw new Error(
      `Failed to download input file. Server returned HTTP ${response.status}.`
    );
  }

  return Buffer.from(await response.arrayBuffer());
}
