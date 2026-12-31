import { ref } from 'vue';
import { compressImage } from '../../image-compression';
import { ApiError } from '../api';
import { studioApi, type ImgbbUploadInput } from '../studio-api';
import type { ImgbbUploadResult } from '../types';

function dataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') resolve(reader.result);
      else reject(new Error('The compressed image could not be read.'));
    };
    reader.onerror = () => reject(new Error('The compressed image could not be read.'));
    reader.readAsDataURL(file);
  });
}

function messageOf(cause: unknown): string {
  if (cause instanceof ApiError) return cause.message;
  if (cause instanceof Error) return cause.message;
  return 'The image could not be uploaded. Please try again.';
}

/**
 * Shared browser uploader for thumbnails and editor images. Compression happens
 * locally; the session token goes only to our protected same-origin proxy.
 */
type UploadImage = (input: ImgbbUploadInput) => Promise<ImgbbUploadResult>;

export function useImgbbUploader(uploadImage: UploadImage = studioApi.uploadImage) {
  const uploading = ref(false);
  const progress = ref(0);
  const error = ref('');

  async function upload(file: File): Promise<ImgbbUploadResult> {
    if (uploading.value) throw new Error('Wait for the current image upload to finish.');
    uploading.value = true;
    progress.value = 0;
    error.value = '';
    try {
      if (!file) throw new Error('Choose an image first.');
      progress.value = 10;
      const compressed = await compressImage(file);
      progress.value = 35;
      const input: ImgbbUploadInput = {
        image: await dataUrl(compressed),
        name: compressed.name,
        filename: file.name,
        originalName: file.name,
        mime: compressed.type,
      };
      progress.value = 60;
      const result = await uploadImage(input);
      progress.value = 100;
      return result;
    } catch (cause) {
      error.value = messageOf(cause);
      throw cause;
    } finally {
      uploading.value = false;
    }
  }

  function clearError(): void {
    error.value = '';
  }

  return { uploading, progress, error, upload, clearError };
}
