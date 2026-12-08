/**
 * Client-side OCR helper for extracting CricHeroes scorecard text from uploaded screenshots/photos.
 * Lazy-loads tesseract.js so normal app boot has zero overhead.
 */

function loadImageElement(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error(`Could not read image "${file.name}".`));
    };
    img.src = url;
  });
}

async function preprocessImageToCanvas(file) {
  const img = await loadImageElement(file);
  // Upscale small mobile screenshots so table numbers (4s, 6s, overs) OCR crisply
  const targetWidth = Math.min(2200, Math.max(1400, img.naturalWidth || 1400));
  const scale = img.naturalWidth > 0 ? targetWidth / img.naturalWidth : 1;
  const width = Math.round((img.naturalWidth || 1000) * scale);
  const height = Math.round((img.naturalHeight || 1000) * scale);

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.filter = 'grayscale(100%) contrast(135%)';
  ctx.drawImage(img, 0, 0, width, height);
  return canvas;
}

export async function extractTextFromScorecardPhotos(files, onProgress) {
  const fileList = Array.from(files || []).filter(Boolean);
  if (fileList.length === 0) return '';

  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (m) => {
      if (m.status === 'recognizing text' && typeof m.progress === 'number' && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });

  try {
    const chunks = [];
    for (let i = 0; i < fileList.length; i += 1) {
      if (onProgress) onProgress(5);
      const canvas = await preprocessImageToCanvas(fileList[i]);
      const { data } = await worker.recognize(canvas);
      if (data?.text?.trim()) {
        chunks.push(data.text.trim());
      }
    }
    return chunks.join('\n\n');
  } finally {
    await worker.terminate();
  }
}
