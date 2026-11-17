/** Shrinks a photo or screenshot in the browser (longest side max, JPEG) so the upload stays small. Rejects with a short message. */
export async function compressImage(file: File, maxSide = 1400, quality = 0.8): Promise<string> {
  if (!file.type.startsWith('image/')) throw new Error('Choose an image file (a screenshot).');
  if (file.size > 15 * 1024 * 1024) throw new Error('This image is too large. Choose one under 15 MB.');
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('This image could not be read. Try another screenshot.'));
      el.src = url;
    });
    const k = Math.min(1, maxSide / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * k));
    canvas.height = Math.max(1, Math.round(img.height * k));
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('This browser cannot prepare the image.');
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', quality);
  } finally {
    URL.revokeObjectURL(url);
  }
}
