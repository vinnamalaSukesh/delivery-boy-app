import { File as ExpoFile } from 'expo-file-system';
import { apiRequest, BASE_URL } from '@/lib/api';

interface UploadResponse {
  upload_url: string;
  timestamp?: number;
  signature?: string;
  api_key?: string; // Cloudinary only - returned by the server, so the app holds no storage keys
}

// Same presigned-URL flow as admin_web/lib/uploadFile.ts: ask the server where to
// upload, send the file straight to storage, then store the resulting URL on the partner.
export async function uploadImage(uri: string, mimeType = 'image/jpeg'): Promise<string> {
  const ext = mimeType.split('/')[1] ?? 'jpg';
  const filename = `${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;

  const { upload_url, timestamp, signature, api_key } = await apiRequest<UploadResponse>('/files/upload', {
    method: 'POST',
    body: { filename, content_type: mimeType },
  });

  if (upload_url.includes('cloudinary.com')) {
    const form = new FormData();
    form.append('file', new ExpoFile(uri));
    form.append('api_key', String(api_key));
    form.append('timestamp', String(timestamp));
    form.append('signature', String(signature));
    const res = await fetch(upload_url, { method: 'POST', body: form });
    const data = await res.json();
    if (!res.ok) throw new Error(data?.error?.message ?? 'Upload failed');
    return data.secure_url as string;
  }

  if (upload_url.includes('/files/local-upload/')) {
    const form = new FormData();
    form.append('file', new ExpoFile(uri));
    const res = await fetch(upload_url, { method: 'PUT', body: form });
    if (!res.ok) throw new Error('Upload failed');
  } else {
    const bytes = await new ExpoFile(uri).bytes();
    const res = await fetch(upload_url, { method: 'PUT', body: bytes, headers: { 'Content-Type': mimeType } });
    if (!res.ok) throw new Error('Upload failed');
  }

  const { url } = await apiRequest<{ url: string }>(`/files/url/${encodeURIComponent(filename)}`);
  return url.startsWith('/') ? `${BASE_URL}${url}` : url;
}
