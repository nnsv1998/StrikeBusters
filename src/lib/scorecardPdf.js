/**
 * Client-side PDF scorecard extractor for CricHeroes downloaded scorecard PDFs.
 * Reconstructs visual table rows by grouping PDF text items along matching Y coordinates.
 */

export async function extractTextFromScorecardPdf(file, onProgress) {
  if (!file) return '';
  if (onProgress) onProgress(15);

  const [pdfjsLib, workerMod] = await Promise.all([
    import('pdfjs-dist'),
    import('pdfjs-dist/build/pdf.worker.min.mjs?url'),
  ]);
  pdfjsLib.GlobalWorkerOptions.workerSrc = workerMod.default;

  const buffer = await file.arrayBuffer();
  if (onProgress) onProgress(30);

  const doc = await pdfjsLib.getDocument({ data: buffer }).promise;
  const pageTexts = [];

  for (let pageNum = 1; pageNum <= doc.numPages; pageNum += 1) {
    const page = await doc.getPage(pageNum);
    const content = await page.getTextContent();

    // Group items onto rows sharing approximately the same Y baseline
    const rows = [];
    for (const item of content.items) {
      const str = String(item.str || '').trim();
      if (!str) continue;
      const x = item.transform?.[4] ?? 0;
      const y = item.transform?.[5] ?? 0;

      let targetRow = rows.find((r) => Math.abs(r.y - y) <= 4);
      if (!targetRow) {
        targetRow = { y, cells: [] };
        rows.push(targetRow);
      }
      targetRow.cells.push({ x, str });
    }

    // Sort top-to-bottom (higher PDF Y is higher on page) and left-to-right
    rows.sort((a, b) => b.y - a.y);
    const lines = rows
      .map((r) =>
        r.cells
          .sort((a, b) => a.x - b.x)
          .map((c) => c.str)
          .join(' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter(Boolean);

    if (lines.length > 0) {
      pageTexts.push(lines.join('\n'));
    }

    if (onProgress) {
      onProgress(30 + Math.round((pageNum / doc.numPages) * 65));
    }
  }

  return pageTexts.join('\n');
}
