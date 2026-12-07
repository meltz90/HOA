import { API_BASE, getToken } from '../api/client';

export interface DownloadableForm {
  id: string;
  formName: string;
  description: string | null;
  category: string;
  originalFilename: string;
  fileType: string;
  fileSize: number;
  visibility: string;
  status: string;
  uploadedBy: { id: string; name: string } | null;
  publishedAt: string | null;
  createdAt: string;
  updatedAt: string;
  downloadUrl: string;
  previewUrl: string | null;
}

export interface FormAuditEntry {
  id: string;
  formId: string | null;
  formName: string;
  action: string;
  details: string | null;
  createdAt: string;
  actor: { id: string; firstName: string; lastName: string } | null;
}

export const FORM_CATEGORIES = [
  'Homeowner Registration',
  'Property Management',
  'Construction and Renovation',
  'Requests and Applications',
  'Clearance and Certifications',
  'Payments and Billing',
  'General Forms',
  'Others',
];

export function formatFileSize(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function fileIcon(fileType: string): string {
  switch (fileType.toUpperCase()) {
    case 'PDF':
      return '📕';
    case 'DOC':
    case 'DOCX':
      return '📘';
    case 'XLS':
    case 'XLSX':
      return '📗';
    case 'JPG':
    case 'JPEG':
    case 'PNG':
      return '🖼️';
    default:
      return '📄';
  }
}

export function isPreviewableForm(form: DownloadableForm): boolean {
  return Boolean(form.previewUrl);
}

async function fetchFormBlob(path: string): Promise<Blob> {
  const token = getToken();
  const response = await fetch(`${API_BASE}${path}`, {
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const data = await response.json();
      if (data?.message) message = data.message;
    } catch {
      // non-JSON error body
    }
    throw new Error(message);
  }
  return response.blob();
}

/** Downloads the file through the authenticated endpoint, keeping its name. */
export async function downloadFormFile(form: DownloadableForm): Promise<void> {
  const blob = await fetchFormBlob(form.downloadUrl);
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = form.originalFilename;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  URL.revokeObjectURL(objectUrl);
}

/** Fetches the inline preview and returns a blob URL (caller revokes it). */
export async function fetchFormPreview(form: DownloadableForm): Promise<string> {
  if (!form.previewUrl) throw new Error('This file type cannot be previewed');
  const blob = await fetchFormBlob(form.previewUrl);
  return URL.createObjectURL(blob);
}
