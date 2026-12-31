/** Resize and encode an image locally before sending it to ImgBB. */
export const MAX_IMAGE_EDGE = 1920;
export const MAX_COMPRESSED_BYTES = 2 * 1024 * 1024;
const MAX_INPUT_BYTES = 32 * 1024 * 1024;

interface DecodedImage {
  source: CanvasImageSource;
  width: number;
  height: number;
  close: () => void;
}

function extension(type: string): string {
  if (type === 'image/jpeg') return 'jpg';
  if (type === 'image/webp') return 'webp';
  return 'png';
}

async function decodeWithImage(file: File): Promise<DecodedImage> {
  const url = URL.createObjectURL(file);
  try {
    const image = new Image();
    image.src = url;
    await new Promise<void>((resolve, reject) => {
      image.onload = () => resolve();
      image.onerror = () => reject(new Error('This browser could not open the image.'));
    });
    return {
      source: image,
      width: image.naturalWidth,
      height: image.naturalHeight,
      close: () => URL.revokeObjectURL(url),
    };
  } catch (error) {
    URL.revokeObjectURL(url);
    throw error;
  }
}

async function decode(file: File): Promise<DecodedImage> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file);
      return {
        source: bitmap,
        width: bitmap.width,
        height: bitmap.height,
        close: () => bitmap.close(),
      };
    } catch {
      // Some browsers can decode through an HTMLImageElement when
      // createImageBitmap does not support a particular source format.
    }
  }
  return decodeWithImage(file);
}

function encode(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('The image could not be compressed in this browser.'));
    }, type, quality);
  });
}

/**
 * Compress without uploading the original file. The returned File is ready to
 * be converted to a data URL by the ImgBB composable.
 */
export async function compressImage(file: File): Promise<File> {
  if (!file || !file.type.startsWith('image/')) throw new Error('Choose an image file.');
  if (file.type === 'image/gif') {
    throw new Error('Animated GIFs cannot be compressed without losing animation. Choose a JPG, PNG, or WebP image.');
  }
  if (file.size > MAX_INPUT_BYTES) throw new Error('The image is larger than the 32 MB input limit.');

  let decoded: DecodedImage;
  try {
    decoded = await decode(file);
  } catch {
    throw new Error('This browser could not decode the image. Choose a JPG, PNG, or WebP image.');
  }

  try {
    if (!decoded.width || !decoded.height) throw new Error('The image has no readable dimensions.');
    const scale = Math.min(1, MAX_IMAGE_EDGE / Math.max(decoded.width, decoded.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(decoded.width * scale));
    canvas.height = Math.max(1, Math.round(decoded.height * scale));
    const context = canvas.getContext('2d');
    if (!context) throw new Error('Image compression is unavailable in this browser.');
    const type = file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp';
    if (type === 'image/jpeg') {
      context.fillStyle = '#ffffff';
      context.fillRect(0, 0, canvas.width, canvas.height);
    }
    context.drawImage(decoded.source, 0, 0, canvas.width, canvas.height);

    let blob = await encode(canvas, type, 0.82);
    // Keep the JSON proxy request comfortably below hosting body limits. A
    // second/third encoding pass reduces quality only when dimensions alone
    // were not enough for a large photograph.
    for (const quality of [0.7, 0.55]) {
      if (blob.size <= MAX_COMPRESSED_BYTES) break;
      blob = await encode(canvas, type, quality);
    }
    if (blob.size > MAX_COMPRESSED_BYTES) {
      throw new Error('The compressed image is still too large. Choose a smaller image.');
    }
    const outputType = blob.type || type;
    const basename = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${basename}.${extension(outputType)}`, { type: outputType });
  } finally {
    decoded.close();
  }
}
