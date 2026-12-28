import type { PromptAttachment } from '../types';
import { ALLOWED_IMAGE_TYPES } from './heroPrompts';

export function readFileAsAttachment(file: File): Promise<PromptAttachment> {
  return new Promise((resolve, reject) => {
    const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
    const isImage =
      ALLOWED_IMAGE_TYPES.has(file.type) || ['png', 'jpg', 'jpeg', 'webp', 'gif'].includes(ext);
    const isPdf = file.type === 'application/pdf' || ext === 'pdf';
    const reader = new FileReader();

    reader.onerror = () => reject(new Error(`Could not read "${file.name}".`));

    if (isImage || isPdf) {
      reader.onload = () => {
        const result = String(reader.result || '');
        const commaIdx = result.indexOf(',');
        const base64 = commaIdx >= 0 ? result.slice(commaIdx + 1) : result;
        resolve({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || (isPdf ? 'application/pdf' : `image/${ext === 'jpg' ? 'jpeg' : ext}`),
          size: file.size,
          kind: isImage ? 'image' : 'document',
          data: base64,
          previewUrl: isImage ? result : undefined,
        });
      };
      reader.readAsDataURL(file);
    } else {
      reader.onload = () => {
        resolve({
          id: `att_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
          name: file.name,
          mimeType: file.type || 'text/plain',
          size: file.size,
          kind: 'document',
          data: String(reader.result || '').slice(0, 60000),
        });
      };
      reader.readAsText(file);
    }
  });
}
