
import fs from "node:fs/promises";
import path from "node:path";
import { PDFiumLibrary } from "@hyzyla/pdfium";
import sharp from "sharp";

async function main() {
  const inputPath = process.argv[2];

  if (!inputPath) {
    throw new Error("PDF file path provide karein.");
  }

  const pdfBuffer = await fs.readFile(inputPath);
  const outputDir = path.resolve("debug-pdfium");

  await fs.mkdir(outputDir, { recursive: true });

  const library = await PDFiumLibrary.init();
  let document: Awaited<ReturnType<typeof library.loadDocument>> | undefined;

  try {
    document = await library.loadDocument(pdfBuffer);

    let pageCount = 0;

    for (const page of document.pages()) {
      pageCount++;

      try {
        const image = await page.render({
          scale: 2,
          render: async (options) =>
            sharp(options.data, {
              raw: {
                width: options.width,
                height: options.height,
                channels: 4,
              },
            })
              .png()
              .toBuffer(),
        });

        const outputPath = path.join(
          outputDir,
          `page-${page.number}.png`
        );

        await fs.writeFile(outputPath, Buffer.from(image.data));

        console.log("Rendered:", outputPath);
        console.log("Image bytes:", image.data.length);
      } finally {
        page.close();
      }
    }

    console.log(`PDFium rendering completed: ${pageCount} pages`);
  } finally {
    document?.destroy();
    library.destroy();
  }
}

main().catch((error) => {
  console.error("PDFium test failed:", error);
  process.exitCode = 1;
});
