import React, { useEffect, useRef, useState } from 'react';
import { Check, Crop, Minus, Plus, RotateCcw, ZoomIn, X } from 'lucide-react';
import { BLUEPRINT_LIMITS } from '../types';

interface ImageCropperModalProps {
  imageSrc: string;
  onConfirm: (croppedDataUrl: string) => void;
  onCancel: () => void;
}

const CROP_ASPECT = 3 / 2;
const OUTPUT_WIDTH = 600;
const OUTPUT_HEIGHT = 400;

export const ImageCropperModal: React.FC<ImageCropperModalProps> = ({
  imageSrc,
  onConfirm,
  onCancel,
}) => {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const imgRef = useRef<HTMLImageElement | null>(null);
  const dragRef = useRef<{ active: boolean; lastX: number; lastY: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
  });

  const [natSize, setNatSize] = useState<{ w: number; h: number } | null>(null);
  const [boxSize, setBoxSize] = useState<{ w: number; h: number }>({ w: 360, h: 240 });
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [error, setError] = useState<string | null>(null);
  const [processing, setProcessing] = useState(false);

  // Keep container dimensions synced on resize
  useEffect(() => {
    const updateSize = () => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setBoxSize({ w: rect.width, h: rect.height });
      }
    };
    updateSize();
    window.addEventListener('resize', updateSize);
    return () => window.removeEventListener('resize', updateSize);
  }, []);

  const baseScale = natSize
    ? Math.max(boxSize.w / natSize.w, boxSize.h / natSize.h)
    : 1;
  const totalScale = baseScale * zoom;
  const dispW = natSize ? natSize.w * totalScale : boxSize.w;
  const dispH = natSize ? natSize.h * totalScale : boxSize.h;

  const clampOffset = (x: number, y: number, z: number) => {
    if (!natSize) return { x: 0, y: 0 };
    const s = Math.max(boxSize.w / natSize.w, boxSize.h / natSize.h) * z;
    const w = natSize.w * s;
    const h = natSize.h * s;
    const maxX = Math.max(0, (w - boxSize.w) / 2);
    const maxY = Math.max(0, (h - boxSize.h) / 2);
    return {
      x: Math.max(-maxX, Math.min(maxX, x)),
      y: Math.max(-maxY, Math.min(maxY, y)),
    };
  };

  const handleZoomChange = (nextZoom: number) => {
    const clampedZoom = Math.max(1, Math.min(4, Number(nextZoom.toFixed(2))));
    setZoom(clampedZoom);
    setOffset((prev) => clampOffset(prev.x, prev.y, clampedZoom));
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!natSize) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const dx = e.clientX - dragRef.current.lastX;
    const dy = e.clientY - dragRef.current.lastY;
    dragRef.current.lastX = e.clientX;
    dragRef.current.lastY = e.clientY;
    setOffset((prev) => clampOffset(prev.x + dx, prev.y + dy, zoom));
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    dragRef.current.active = false;
    try {
      e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      // Ignore if pointer already released
    }
  };

  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.12 : -0.12;
    handleZoomChange(zoom + delta);
  };

  const handleConfirm = () => {
    const img = imgRef.current;
    if (!img || !natSize) return;
    setProcessing(true);
    setError(null);

    try {
      const imgLeft = boxSize.w / 2 + offset.x - dispW / 2;
      const imgTop = boxSize.h / 2 + offset.y - dispH / 2;

      const srcX = Math.max(0, (0 - imgLeft) / totalScale);
      const srcY = Math.max(0, (0 - imgTop) / totalScale);
      const srcW = Math.min(natSize.w - srcX, boxSize.w / totalScale);
      const srcH = Math.min(natSize.h - srcY, boxSize.h / totalScale);

      const renderToDataUrl = (w: number, h: number, quality: number) => {
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Canvas context unavailable');
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, w, h);
        return canvas.toDataURL('image/jpeg', quality);
      };

      const attempts: Array<[number, number, number]> = [
        [OUTPUT_WIDTH, OUTPUT_HEIGHT, 0.85],
        [OUTPUT_WIDTH, OUTPUT_HEIGHT, 0.72],
        [OUTPUT_WIDTH, OUTPUT_HEIGHT, 0.58],
        [480, 320, 0.65],
        [420, 280, 0.55],
      ];

      let result = '';
      for (const [w, h, q] of attempts) {
        const candidate = renderToDataUrl(w, h, q);
        result = candidate;
        if (candidate.length <= BLUEPRINT_LIMITS.photoUrlMax) {
          break;
        }
      }

      if (!result || result.length > BLUEPRINT_LIMITS.photoUrlMax) {
        setError('התמונה עדיין כבדה מדי לשמירה. נסה תמונה אחרת.');
        return;
      }

      onConfirm(result);
    } catch {
      setError('לא ניתן לחתוך תמונה חיצונית זו ישירות. העלה תמונה מהמכשיר.');
    } finally {
      setProcessing(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="image-cropper-title"
      className="fixed inset-0 z-[80] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
    >
      <div className="w-full max-w-md rounded-3xl bg-white border border-[#E7E5E0] shadow-2xl overflow-hidden my-auto">
        {/* Header */}
        <div className="px-5 py-4 border-b border-[#E7E5E0] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-[#1E3A8A]/10 text-[#1E3A8A] flex items-center justify-center shrink-0">
              <Crop className="w-4 h-4" />
            </div>
            <div>
              <h3 id="image-cropper-title" className="font-display text-xl font-bold text-[#1C1917]">
                חיתוך והתאמת התמונה לכרטיסייה
              </h3>
              <p className="text-xs text-[#78716C]">
                גרור וזום כך שהפנים יופיעו במרכז המסגרת בלי עודף רקע מלמעלה
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            aria-label="סגור חותך תמונה"
            className="w-9 h-9 rounded-full flex items-center justify-center text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Crop Viewport */}
        <div className="p-5 space-y-4 bg-[#F8F7F4]">
          <div
            ref={containerRef}
            dir="ltr"
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={handlePointerUp}
            onPointerCancel={handlePointerUp}
            onWheel={handleWheel}
            style={{ aspectRatio: String(CROP_ASPECT) }}
            className="relative w-full rounded-2xl overflow-hidden bg-[#1C1917] border-2 border-[#1E3A8A] shadow-inner cursor-grab active:cursor-grabbing touch-none select-none"
          >
            <img
              ref={imgRef}
              src={imageSrc}
              alt="תצוגה לחיתוך"
              draggable={false}
              onLoad={(e) => {
                const target = e.currentTarget;
                if (target.naturalWidth && target.naturalHeight) {
                  setNatSize({ w: target.naturalWidth, h: target.naturalHeight });
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }
              }}
              onError={() =>
                setError('לא הצלחנו לטעון את התמונה לחיתוך. נסה קובץ JPG או PNG.')
              }
              style={{
                width: `${dispW}px`,
                height: `${dispH}px`,
                left: `${boxSize.w / 2 + offset.x}px`,
                top: `${boxSize.h / 2 + offset.y}px`,
                transform: 'translate(-50%, -50%)',
                maxWidth: 'none',
                maxHeight: 'none',
              }}
              className="absolute pointer-events-none select-none"
            />

            {/* Subtle Card Framing Guides (face sweet-spot + bottom name scrim preview) */}
            <div className="absolute inset-0 pointer-events-none">
              <div className="absolute inset-0 grid grid-cols-3 grid-rows-3 opacity-25">
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-r border-b border-white/60" />
                <div className="border-b border-white/60" />
                <div className="border-r border-white/60" />
                <div className="border-r border-white/60" />
                <div />
              </div>
              <div className="absolute top-[10%] left-1/2 -translate-x-1/2 w-[36%] aspect-square rounded-full border border-dashed border-amber-300/75" />
              <div
                dir="rtl"
                className="absolute bottom-0 inset-x-0 h-[28%] bg-gradient-to-t from-black/75 via-black/30 to-transparent flex items-end px-4 pb-2"
              >
                <span className="text-[11px] font-medium text-white/85">
                  כאן יופיע השם על הכרטיסייה — מקם את הפנים מעל הקו
                </span>
              </div>
            </div>
          </div>

          {/* Zoom Controls */}
          <div className="rounded-2xl bg-white border border-[#E7E5E0] p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-semibold text-[#1C1917]">
              <span className="flex items-center gap-1.5">
                <ZoomIn className="w-4 h-4 text-[#1E3A8A]" />
                <span>זום ({Math.round(zoom * 100)}%)</span>
              </span>
              <button
                type="button"
                onClick={() => {
                  setZoom(1);
                  setOffset({ x: 0, y: 0 });
                }}
                className="inline-flex items-center gap-1 text-[#57534E] hover:text-[#1E3A8A] cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>אפס מיקום</span>
              </button>
            </div>

            <div className="flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleZoomChange(zoom - 0.2)}
                aria-label="הקטן"
                className="w-8 h-8 rounded-lg border border-[#E7E5E0] flex items-center justify-center text-[#1C1917] hover:bg-[#F1EFEA] cursor-pointer shrink-0"
              >
                <Minus className="w-3.5 h-3.5" />
              </button>
              <input
                type="range"
                min={1}
                max={4}
                step={0.05}
                value={zoom}
                onChange={(e) => handleZoomChange(Number(e.target.value))}
                aria-label="זום תמונה"
                className="w-full accent-[#1E3A8A] cursor-pointer"
              />
              <button
                type="button"
                onClick={() => handleZoomChange(zoom + 0.2)}
                aria-label="הגדל"
                className="w-8 h-8 rounded-lg border border-[#E7E5E0] flex items-center justify-center text-[#1C1917] hover:bg-[#F1EFEA] cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>

          {error && (
            <p className="text-xs font-medium text-[#BE123C] text-center" role="alert">
              {error}
            </p>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-4 border-t border-[#E7E5E0] bg-white flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[42px] px-4 rounded-xl border border-[#D6D3CD] bg-white text-xs sm:text-sm font-medium text-[#57534E] hover:bg-[#F1EFEA] cursor-pointer"
          >
            ביטול
          </button>
          <button
            type="button"
            disabled={!natSize || processing}
            onClick={handleConfirm}
            className="inline-flex items-center gap-1.5 min-h-[42px] px-5 rounded-xl bg-[#15803D] text-white text-xs sm:text-sm font-semibold hover:bg-[#166534] disabled:opacity-50 cursor-pointer"
          >
            <Check className="w-4 h-4" />
            <span>{processing ? 'מעבד...' : 'אשר חיתוך'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
