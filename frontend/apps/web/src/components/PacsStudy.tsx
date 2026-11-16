import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';
import { useAuthedImage } from '../hooks/useAuthedImage';
import { ImageViewer } from './ImageViewer';

const API_BASE = import.meta.env.VITE_API_URL ?? '/api/v1';

type Series = { seriesInstanceUid: string; modality: string | null; description: string | null; number: number | null; instances: Array<{ sopInstanceUid: string; number: number | null }> };

function Thumb({ url, onView, label }: { url: string; onView: () => void; label: string }) {
  const src = useAuthedImage(url);
  return (
    <button type="button" onClick={onView} style={{ border: 0, padding: 0, background: 'none', cursor: 'zoom-in' }} title={label}>
      {src ? (
        <img src={src} alt={label} style={{ width: 96, height: 96, objectFit: 'cover', borderRadius: 8, border: '1px solid var(--color-border)', background: '#000' }} />
      ) : (
        <span className="muted" style={{ display: 'inline-block', width: 96, height: 96, lineHeight: '96px', textAlign: 'center', border: '1px dashed var(--color-border)', borderRadius: 8 }}>…</span>
      )}
    </button>
  );
}

/**
 * The study as it is on the clinic's PACS, fetched through the API (which holds
 * the PACS credentials) only when asked for: a study can be hundreds of images.
 */
export function PacsStudy({ orderId }: { orderId: string }) {
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState<{ series: number; index: number } | null>(null);
  const q = useQuery({
    queryKey: ['imaging', orderId, 'pacs'],
    queryFn: () => apiFetch<{ series: Series[] }>(`/imaging/orders/${orderId}/dicom/series`),
    enabled: open,
    staleTime: 5 * 60_000,
  });
  const url = (s: string, i: string) => `${API_BASE}/imaging/orders/${orderId}/dicom/rendered/${s}/${i}`;

  if (!open) {
    return (
      <button type="button" className="btn btn-soft btn-sm" style={{ width: 'fit-content' }} onClick={() => setOpen(true)}>
        Show images from PACS
      </button>
    );
  }
  if (q.isLoading) return <p className="muted">Asking the PACS…</p>;
  if (q.error) return <p className="muted">{q.error instanceof Error ? q.error.message : 'The PACS could not be reached'}</p>;
  const series = q.data?.series ?? [];
  if (series.length === 0) return <p className="muted">The PACS has no images for this study.</p>;
  return (
    <div style={{ display: 'grid', gap: 8 }}>
      {series.map((s, si) => (
        <div key={s.seriesInstanceUid}>
          <div className="muted" style={{ marginBottom: 4 }}>
            Series {s.number ?? si + 1}
            {s.modality ? ` · ${s.modality}` : ''}
            {s.description ? ` · ${s.description}` : ''} · {s.instances.length} image{s.instances.length === 1 ? '' : 's'}
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            {/* The first dozen as thumbnails; the viewer steps through the rest. */}
            {s.instances.slice(0, 12).map((inst, ii) => (
              <Thumb key={inst.sopInstanceUid} url={url(s.seriesInstanceUid, inst.sopInstanceUid)} label={`Image ${inst.number ?? ii + 1}`} onView={() => setViewing({ series: si, index: ii })} />
            ))}
          </div>
        </div>
      ))}
      {viewing ? (
        <ImageViewer
          images={series[viewing.series].instances.map((inst, i) => ({ url: url(series[viewing.series].seriesInstanceUid, inst.sopInstanceUid), filename: `Image ${inst.number ?? i + 1}` }))}
          start={viewing.index}
          onClose={() => setViewing(null)}
        />
      ) : null}
    </div>
  );
}
