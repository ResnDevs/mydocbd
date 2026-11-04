import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react';
import { useAuthedImage } from '../hooks/useAuthedImage';

export type ViewerImage = { url: string; filename: string };

/**
 * A study's images, one at a time, full screen: zoom and pan, rotate, invert,
 * brightness and contrast (the nearest a browser comes to window and level),
 * and the other images of the study. It shows the exported image as it was
 * uploaded; it is not a DICOM workstation and is not for primary diagnosis.
 *
 * Keys: ← → other images, + − zoom, 0 reset, R rotate, I invert, Esc close.
 */
export function ImageViewer({ images, start, onClose }: { images: ViewerImage[]; start: number; onClose: () => void }) {
  const [index, setIndex] = useState(start);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [rotation, setRotation] = useState(0);
  const [invert, setInvert] = useState(false);
  const [brightness, setBrightness] = useState(100);
  const [contrast, setContrast] = useState(100);
  const drag = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const current = images[index]!;
  const src = useAuthedImage(current.url);

  const reset = () => {
    setZoom(1);
    setOffset({ x: 0, y: 0 });
    setRotation(0);
    setInvert(false);
    setBrightness(100);
    setContrast(100);
  };
  const go = (step: number) => {
    setIndex((i) => (i + step + images.length) % images.length);
    setOffset({ x: 0, y: 0 });
    setZoom(1);
  };
  const zoomBy = (factor: number) => setZoom((z) => Math.min(8, Math.max(0.25, z * factor)));

  useEffect(() => {
    dialog.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === 'Escape') onClose();
      else if (e.key === 'ArrowRight') go(1);
      else if (e.key === 'ArrowLeft') go(-1);
      else if (e.key === '+' || e.key === '=') zoomBy(1.25);
      else if (e.key === '-') zoomBy(0.8);
      else if (e.key === '0') reset();
      else if (e.key.toLowerCase() === 'r') setRotation((r) => (r + 90) % 360);
      else if (e.key.toLowerCase() === 'i') setInvert((v) => !v);
      else return;
      e.preventDefault();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [images.length]);

  const onPointerDown = (e: ReactPointerEvent) => {
    (e.target as Element).setPointerCapture?.(e.pointerId);
    drag.current = { x: e.clientX, y: e.clientY, ox: offset.x, oy: offset.y };
  };
  const onPointerMove = (e: ReactPointerEvent) => {
    if (!drag.current) return;
    setOffset({ x: drag.current.ox + e.clientX - drag.current.x, y: drag.current.oy + e.clientY - drag.current.y });
  };
  const bar: React.CSSProperties = { display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', padding: '8px 12px', color: '#f2f4f7', fontSize: 13 };
  const tool = 'btn btn-sm';
  const toolStyle: React.CSSProperties = { background: 'rgba(255,255,255,0.12)', color: '#f2f4f7', border: '1px solid rgba(255,255,255,0.2)' };

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`Image viewer: ${current.filename}`}
      tabIndex={-1}
      style={{ position: 'fixed', inset: 0, zIndex: 1000, background: '#0b0d10', display: 'flex', flexDirection: 'column', outline: 'none' }}
    >
      <div style={{ ...bar, justifyContent: 'space-between', borderBottom: '1px solid rgba(255,255,255,0.12)' }}>
        <span>
          {current.filename} · {index + 1} of {images.length} · {Math.round(zoom * 100)}%
        </span>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {images.length > 1 ? (
            <>
              <button type="button" className={tool} style={toolStyle} onClick={() => go(-1)} aria-label="Previous image">
                ‹ Prev
              </button>
              <button type="button" className={tool} style={toolStyle} onClick={() => go(1)} aria-label="Next image">
                Next ›
              </button>
            </>
          ) : null}
          <button type="button" className={tool} style={toolStyle} onClick={() => zoomBy(0.8)} aria-label="Zoom out">
            −
          </button>
          <button type="button" className={tool} style={toolStyle} onClick={() => zoomBy(1.25)} aria-label="Zoom in">
            +
          </button>
          <button type="button" className={tool} style={toolStyle} onClick={() => setRotation((r) => (r + 90) % 360)}>
            Rotate
          </button>
          <button type="button" className={tool} style={{ ...toolStyle, ...(invert ? { background: '#f2f4f7', color: '#0b0d10' } : {}) }} onClick={() => setInvert((v) => !v)} aria-pressed={invert}>
            Invert
          </button>
          <button type="button" className={tool} style={toolStyle} onClick={reset}>
            Reset
          </button>
          <button type="button" className={tool} style={toolStyle} onClick={onClose} aria-label="Close viewer">
            Close
          </button>
        </span>
      </div>
      <div
        style={{ flex: 1, overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: drag.current ? 'grabbing' : 'grab', touchAction: 'none' }}
        onWheel={(e) => zoomBy(e.deltaY < 0 ? 1.1 : 0.9)}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onDoubleClick={() => (zoom === 1 ? setZoom(2) : reset())}
      >
        {src ? (
          <img
            src={src}
            alt={current.filename}
            draggable={false}
            style={{
              maxWidth: '100%',
              maxHeight: '100%',
              userSelect: 'none',
              transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom}) rotate(${rotation}deg)`,
              filter: `brightness(${brightness}%) contrast(${contrast}%)${invert ? ' invert(1)' : ''}`,
              transition: drag.current ? 'none' : 'transform 80ms ease-out',
            }}
          />
        ) : (
          <span style={{ color: '#98a2b3' }}>Loading…</span>
        )}
      </div>
      <div style={{ ...bar, borderTop: '1px solid rgba(255,255,255,0.12)' }}>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          Brightness
          <input type="range" min={20} max={300} value={brightness} onChange={(e) => setBrightness(Number(e.target.value))} />
          <span style={{ width: 40 }}>{brightness}%</span>
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          Contrast
          <input type="range" min={20} max={400} value={contrast} onChange={(e) => setContrast(Number(e.target.value))} />
          <span style={{ width: 40 }}>{contrast}%</span>
        </label>
        <span style={{ color: '#98a2b3' }}>Drag to pan · wheel or double-click to zoom · exported image, not for primary diagnosis</span>
      </div>
    </div>
  );
}
