import { useState } from 'react';
import { getApiToken } from '../lib/api';
import { useAuthedImage } from '../hooks/useAuthedImage';
import { ImageViewer } from './ImageViewer';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

export type StudyFile = { id: string; filename: string; mime: string };

/** Opens an auth-only file in a new tab: a plain link cannot send the Bearer token. */
async function openAuthed(url: string) {
  const token = getApiToken();
  const res = await fetch(url, { headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) return;
  window.open(URL.createObjectURL(await res.blob()), '_blank', 'noopener');
}

function Thumb({ url, file, onView }: { url: string; file: StudyFile; onView: () => void }) {
  const src = useAuthedImage(file.mime.startsWith('image/') ? url : null);
  return src ? (
    <button type="button" onClick={onView} style={{ border: 0, padding: 0, background: 'none', cursor: 'zoom-in' }} title={`View ${file.filename}`}>
      <img src={src} alt={file.filename} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--color-border)' }} />
    </button>
  ) : (
    <button type="button" className="btn btn-soft btn-sm" onClick={() => void openAuthed(url)}>
      Open {file.filename}
    </button>
  );
}

/** A study's images and files. `path` is the URL of one file without its id, e.g. `/imaging/orders/x/images/`. */
export function StudyFiles({ files, path }: { files: StudyFile[]; path: string }) {
  const [viewing, setViewing] = useState<number | null>(null);
  if (files.length === 0) return null;
  // Images open in the viewer, one after another; a PDF or other file opens in a tab.
  const images = files.filter((f) => f.mime.startsWith('image/')).map((f) => ({ id: f.id, url: `${API_BASE}${path}${f.id}`, filename: f.filename }));
  return (
    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
      {files.map((f) => (
        <Thumb key={f.id} url={`${API_BASE}${path}${f.id}`} file={f} onView={() => setViewing(images.findIndex((i) => i.id === f.id))} />
      ))}
      {viewing !== null && viewing >= 0 ? <ImageViewer images={images} start={viewing} onClose={() => setViewing(null)} /> : null}
    </div>
  );
}

/** Uploads one file as multipart. apiFetch would label the body JSON. */
export async function uploadStudyFile(path: string, file: File) {
  const token = getApiToken();
  const form = new FormData();
  form.append('file', file);
  const res = await fetch(`${API_BASE}${path}`, { method: 'POST', body: form, headers: token ? { Authorization: `Bearer ${token}` } : {} });
  if (!res.ok) {
    const body = (await res.json().catch(() => null)) as { error?: { message?: string } } | null;
    throw new Error(body?.error?.message ?? 'Upload failed');
  }
  return res.json();
}
