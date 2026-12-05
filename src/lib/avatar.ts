const SAFE_AVATAR_DATA_URL_RE = /^data:image\/(png|jpeg|jpg|webp|gif);base64,[a-zA-Z0-9+/=]+$/i;
export const MAX_AVATAR_DATA_URL_LENGTH = 320_000;
export const MAX_AVATAR_FILE_BYTES = 12 * 1024 * 1024;

export function isSafeAvatarDataUrl(val: unknown): val is string {
  return (
    typeof val === 'string' &&
    val.length <= MAX_AVATAR_DATA_URL_LENGTH &&
    SAFE_AVATAR_DATA_URL_RE.test(val.trim())
  );
}

export async function processAvatarImageFile(file: File): Promise<string> {
  if (!file.type || !file.type.startsWith('image/')) {
    throw new Error('Please choose a PNG, JPG, WebP, or GIF image.');
  }
  if (file.size > MAX_AVATAR_FILE_BYTES) {
    throw new Error('Profile photo file must be 12 MB or smaller.');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode selected image.'));
      el.src = objectUrl;
    });

    const targetSize = 160;
    const canvas = document.createElement('canvas');
    canvas.width = targetSize;
    canvas.height = targetSize;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Canvas 2D context is unavailable.');
    }

    const srcW = Math.max(1, img.naturalWidth || img.width);
    const srcH = Math.max(1, img.naturalHeight || img.height);
    const side = Math.min(srcW, srcH);
    const sx = Math.floor((srcW - side) / 2);
    const sy = Math.floor((srcH - side) / 2);

    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(img, sx, sy, side, side, 0, 0, targetSize, targetSize);

    let dataUrl = canvas.toDataURL('image/webp', 0.86);
    if (!dataUrl.startsWith('data:image/webp') || dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.85);
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      dataUrl = canvas.toDataURL('image/jpeg', 0.7);
    }
    if (dataUrl.length > MAX_AVATAR_DATA_URL_LENGTH) {
      const compactSize = 112;
      const compactCanvas = document.createElement('canvas');
      compactCanvas.width = compactSize;
      compactCanvas.height = compactSize;
      const compactCtx = compactCanvas.getContext('2d');
      if (compactCtx) {
        compactCtx.imageSmoothingEnabled = true;
        compactCtx.imageSmoothingQuality = 'high';
        compactCtx.drawImage(canvas, 0, 0, targetSize, targetSize, 0, 0, compactSize, compactSize);
        dataUrl = compactCanvas.toDataURL('image/jpeg', 0.65);
      }
    }
    if (!isSafeAvatarDataUrl(dataUrl)) {
      throw new Error('Processed profile photo is too large; please pick a simpler image.');
    }
    return dataUrl;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
