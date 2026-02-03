"use client";

import { useState, useRef, useEffect, useCallback, MouseEvent, TouchEvent } from 'react';
import { Size, Photo } from '../types';
import { getPrintDimensions } from '../../lib/print-constants';
import { renderCalendarToCanvas } from './calendar/CalendarRender'; // We will reuse or extend this
import { getChileanHolidays } from '@/app/actions/calendar';
import { CALENDAR_STYLES, CalendarStyle } from './calendar/CalendarStyles';

interface AnnualCalendarEditorModalProps {
    photos: Photo[];
    selectedSize: Size;
    onSave: (file: File) => void;
    onClose: () => void;
}

type SlotState = {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
};

export default function AnnualCalendarEditorModal({ photos, selectedSize, onSave, onClose }: AnnualCalendarEditorModalProps) {
    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());

    // Layout State
    // 'photos-top': Photos on top half, Calendar on bottom
    // 'photos-bottom': Photos on bottom half, Calendar on top
    // Layout State
    const [photoLayout, setPhotoLayout] = useState<'1' | '2' | '4' | '6' | '8' | '12'>('1');
    const [showPhotoLayoutSelector, setShowPhotoLayoutSelector] = useState(false);

    const [slots, setSlots] = useState<Record<string, SlotState>>({});
    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

    // Dragging
    const [dragging, setDragging] = useState<{ startX: number; startY: number; initialPan: { x: number; y: number } } | null>(null);
    const [photoDims, setPhotoDims] = useState<Record<string, { w: number, h: number }>>({});
    const [isGenerating, setIsGenerating] = useState(false);
    const [holidays, setHolidays] = useState<Record<string, string>>({});
    const [currentStyle, setCurrentStyle] = useState<CalendarStyle>(CALENDAR_STYLES[0]);
    const [showStyleSelector, setShowStyleSelector] = useState(false);

    const canvasRef = useRef<HTMLCanvasElement>(null);

    // --- Helpers ---
    const getPrintDims = () => getPrintDimensions(selectedSize.id, selectedSize.width, selectedSize.height);
    const { width: printW, height: printH } = getPrintDims();

    // --- Initialization ---
    useEffect(() => {
        // Init slots for default layout (1 photo)
        setSlots({
            'slot-0': { photoId: photos[0]?.id.toString() || null, zoom: 1, pan: { x: 0, y: 0 }, rotation: 0 }
        });
    }, []); // Run once

    useEffect(() => {
        // Re-init slots if photo layout changes, keeping existing assignments if possible
        const count = parseInt(photoLayout);
        setSlots(prev => {
            const newSlots: Record<string, SlotState> = {};
            for (let i = 0; i < count; i++) {
                const id = `slot-${i}`;
                newSlots[id] = prev[id] || {
                    photoId: photos[i % photos.length]?.id.toString() || null,
                    zoom: 1,
                    pan: { x: 0, y: 0 },
                    rotation: 0
                };
            }
            return newSlots;
        });
    }, [photoLayout, photos]);


    // --- Image Loading ---
    useEffect(() => {
        photos.forEach(p => {
            const img = new Image();
            img.src = p.preview;
            img.onload = () => {
                setPhotoDims(prev => ({ ...prev, [p.id.toString()]: { w: img.naturalWidth, h: img.naturalHeight } }));
            };
        });
    }, [photos]);

    // --- Holidays ---
    useEffect(() => {
        getChileanHolidays(currentYear).then(data => {
            setHolidays(data);
        });
    }, [currentYear]);


    // --- Drawing Logic ---
    const draw = useCallback((ctx: CanvasRenderingContext2D, width: number, height: number, isPreview: boolean = false, holidayMap: Record<string, string> = {}, targetStyle: CalendarStyle) => {
        // 1. Background
        ctx.fillStyle = targetStyle.background;
        ctx.fillRect(0, 0, width, height);

        const halfH = height / 2;

        let photosRect = { x: 0, y: 0, w: width, h: halfH };
        let calendarRect = { x: 0, y: halfH, w: width, h: halfH };

        // 2. Draw Photos
        const slotCount = parseInt(photoLayout);

        // Smart Grid Logic for Photo Area
        let pCols = 1;
        let pRows = 1;

        if (slotCount === 1) { pCols = 1; pRows = 1; }
        else if (slotCount === 2) { pCols = 2; pRows = 1; }
        else if (slotCount === 4) { pCols = 2; pRows = 2; }
        else if (slotCount === 6) { pCols = 3; pRows = 2; }
        else if (slotCount === 8) { pCols = 4; pRows = 2; }
        else if (slotCount === 12) { pCols = 4; pRows = 3; }

        const slotW = photosRect.w / pCols;
        const slotH = photosRect.h / pRows;

        Object.keys(slots).forEach((key, index) => {
            const state = slots[key];

            const col = index % pCols;
            const row = Math.floor(index / pCols);

            const sx = photosRect.x + (col * slotW);
            const sy = photosRect.y + (row * slotH);

            // Placeholder
            if (!state.photoId) {
                ctx.fillStyle = '#F3F4F6';
                ctx.fillRect(sx, sy, slotW, slotH);
                return;
            }

            const photo = photos.find(p => p.id.toString() === state.photoId);
            if (photo) {
                const img = new Image();
                img.src = photo.preview;
                if (img.complete) {
                    const pDim = photoDims[state.photoId] || { w: img.naturalWidth, h: img.naturalHeight };

                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(sx, sy, slotW, slotH);
                    ctx.clip();

                    const centerX = sx + slotW / 2;
                    const centerY = sy + slotH / 2;
                    const offsetX = state.pan.x * slotW;
                    const offsetY = state.pan.y * slotH;

                    ctx.translate(centerX + offsetX, centerY + offsetY);
                    ctx.scale(state.zoom, state.zoom);

                    // Cover
                    const scale = Math.max(slotW / pDim.w, slotH / pDim.h);
                    const drawW = pDim.w * scale;
                    const drawH = pDim.h * scale;

                    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
                    ctx.restore();

                    if (isPreview && key === selectedSlotId) {
                        ctx.lineWidth = width * 0.005;
                        ctx.strokeStyle = targetStyle.accent;
                        ctx.strokeRect(sx, sy, slotW, slotH);
                    }
                }
            }
        });

        // 3. Draw Annual Grid
        // 3x4 Grid (3 cols, 4 rows) or 4x3 (4 cols, 3 rows)?
        // For 15x20 (Portrait), Canvas is Vert. Half is roughly Square/Landscape. 
        // 3 Cols x 4 Rows is typical for Portrait paper, but here the area is half.
        // Let's do 4 Cols x 3 Rows if width > height of area?
        // Actually standard vertical calendar usually has 3 cols x 4 rows.

        const cols = 4; // 4 months per row
        const rows = 3; // 3 rows

        const monthW = calendarRect.w / cols;
        const monthH = calendarRect.h / rows;

        for (let m = 0; m < 12; m++) {
            const mCol = m % cols;
            const mRow = Math.floor(m / cols);

            const mx = calendarRect.x + (mCol * monthW);
            const my = calendarRect.y + (mRow * monthH);

            // Draw Mini Month
            // Padding
            const pad = width * 0.01;
            const innerX = mx + pad;
            const innerY = my + pad;
            const innerW = monthW - (pad * 2);
            const innerH = monthH - (pad * 2);

            // Using renderCalendarToCanvas reused? 
            // adapting it slightly or calling it with isMini=true param if needed
            // Or just standard call with scaled fonts.
            renderCalendarToCanvas({
                ctx,
                year: currentYear,
                monthIndex: m,
                x: innerX, y: innerY, width: innerW, height: innerH,
                primaryColor: targetStyle.text,
                secondaryColor: targetStyle.accent,
                isMini: true, // Need to ensure helper supports this or handles small sizes gracefully
                holidays: holidayMap
            });
        }

        // Divider
        ctx.beginPath();
        ctx.moveTo(0, halfH);
        ctx.lineTo(width, halfH);
        ctx.strokeStyle = '#E5E7EB';
        ctx.lineWidth = width * 0.002;
        ctx.stroke();

    }, [photos, photoLayout, slots, currentYear, photoDims, selectedSlotId]);


    // Loop
    const drawMain = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        if (!selectedSize || !selectedSize.id) {
            return;
        }

        try {
            const dims = getPrintDims();
            const { width, height } = dims;

            if (!width || !height) {
                return;
            }

            // For Preview, we might scale down? 
            // Keep internal resolution high for sharp text, use CSS to fit
            if (canvas.width !== width || canvas.height !== height) {
                canvas.width = width;
                canvas.height = height;
            }

            draw(ctx, width, height, true, holidays, currentStyle);
        } catch (err) {
            console.error("Drawing Error:", err);
            // Optionally clear canvas or show error on canvas
        }
    }, [draw, getPrintDims, selectedSize, holidays, currentStyle]);

    useEffect(() => {
        const id = requestAnimationFrame(drawMain);
        return () => cancelAnimationFrame(id);
    }, [drawMain]);


    // --- Interactions (Similar to CalendarEditor) ---
    const getSlotAt = (cx: number, cy: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;
        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;
        const scaleY = canvas.height / rect.height;

        const x = (cx - rect.left) * scaleX;
        const y = (cy - rect.top) * scaleY; // Fix Y scale

        const h = canvas.height;
        const halfH = h / 2;
        const photosRect = { x: 0, y: 0, w: canvas.width, h: halfH };

        if (y < photosRect.y || y > photosRect.y + photosRect.h) return null;

        // Slot Dimensions visually
        const slotCount = parseInt(photoLayout);
        let pCols = 1; let pRows = 1;
        if (slotCount === 1) { pCols = 1; pRows = 1; }
        else if (slotCount === 2) { pCols = 2; pRows = 1; }
        else if (slotCount === 4) { pCols = 2; pRows = 2; }
        else if (slotCount === 6) { pCols = 3; pRows = 2; }
        else if (slotCount === 8) { pCols = 4; pRows = 2; }
        else if (slotCount === 12) { pCols = 4; pRows = 3; }

        const slotW = photosRect.w / pCols;
        const slotH = photosRect.h / pRows;

        const relX = x - photosRect.x;
        const relY = y - photosRect.y;

        const col = Math.floor(relX / slotW);
        const row = Math.floor(relY / slotH);

        // Careful index mapping
        let index = (row * pCols) + col;

        // Safety clamp
        if (index < 0) index = 0;
        if (index >= slotCount) index = slotCount - 1;

        return `slot-${index}`;
    };

    const startDrag = (cx: number, cy: number) => {
        const id = getSlotAt(cx, cy);
        if (id) {
            setSelectedSlotId(id);
            const s = slots[id];
            if (s?.photoId) {
                setDragging({ startX: cx, startY: cy, initialPan: { ...s.pan } });
            }
        } else {
            setSelectedSlotId(null);
        }
    };

    const moveDrag = (cx: number, cy: number) => {
        if (!dragging || !selectedSlotId) return;

        // Calculate Delta in logical pixels
        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();

        // Slot Dimensions visually
        const slotCount = parseInt(photoLayout);
        const photoAreaH = rect.height / 2;
        const photoAreaW = rect.width;

        let pCols = 1; let pRows = 1;
        if (slotCount === 1) { pCols = 1; pRows = 1; }
        else if (slotCount === 2) { pCols = 2; pRows = 1; }
        else if (slotCount === 4) { pCols = 2; pRows = 2; }
        else if (slotCount === 6) { pCols = 3; pRows = 2; }
        else if (slotCount === 8) { pCols = 4; pRows = 2; }
        else if (slotCount === 12) { pCols = 4; pRows = 3; }

        const slotVisW = photoAreaW / pCols;
        const slotVisH = photoAreaH / pRows;

        const dx = (cx - dragging.startX) / slotVisW;
        const dy = (cy - dragging.startY) / slotVisH;

        let newPanX = dragging.initialPan.x + dx;
        let newPanY = dragging.initialPan.y + dy;

        // Clamping logic
        const state = slots[selectedSlotId];
        if (state.photoId && photoDims[state.photoId]) {
            const pDim = photoDims[state.photoId];
            const imageRatio = pDim.w / pDim.h;
            const slotRatio = slotVisW / slotVisH;

            let limitX = 0;
            let limitY = 0;

            if (imageRatio > slotRatio) {
                // Image is wider than slot (constrained by height initially)
                // baseScale makes height fit. width overflows.
                // maxPanY depends only on zoom (since height matches at zoom 1)
                limitY = (state.zoom - 1) / 2;
                // maxPanX depends on the extra width ratio + zoom
                limitX = ((imageRatio / slotRatio) * state.zoom - 1) / 2;
            } else {
                // Image is taller than slot (constrained by width initially)
                // baseScale makes width fit. height overflows.
                limitX = (state.zoom - 1) / 2;
                limitY = ((slotRatio / imageRatio) * state.zoom - 1) / 2;
            }

            // Apply clamping
            newPanX = Math.max(-limitX, Math.min(limitX, newPanX));
            newPanY = Math.max(-limitY, Math.min(limitY, newPanY));
        }

        setSlots(prev => ({ ...prev, [selectedSlotId]: { ...prev[selectedSlotId!], pan: { x: newPanX, y: newPanY } } }));
    };

    const stopDrag = () => setDragging(null);


    const handleZoom = (v: number) => {
        if (selectedSlotId) setSlots(prev => ({ ...prev, [selectedSlotId]: { ...prev[selectedSlotId], zoom: v } }));
    };

    const handleSave = async () => {
        setIsGenerating(true);
        const { width, height } = getPrintDims();

        // Create offscreen canvas at full res
        const offCanvas = document.createElement('canvas');
        offCanvas.width = width;
        offCanvas.height = height;
        const ctx = offCanvas.getContext('2d');
        if (ctx) {
            draw(ctx, width, height, false, holidays, currentStyle);
            offCanvas.toBlob(blob => {
                if (blob) {
                    const f = new File([blob], `AnnualCalendar_${currentYear}.jpg`, { type: 'image/jpeg' });
                    onSave(f);
                }
                setIsGenerating(false);
            }, 'image/jpeg', 0.95);
        }
    };

    return (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col h-screen overflow-hidden select-none touch-none">
            {/* Top Bar */}
            <div className="h-16 flex items-center justify-between px-2 sm:px-6 bg-[#1A1A1A] border-b border-white/10 shrink-0 gap-2">
                <button onClick={onClose} className="p-2 shrink-0"><i className="ri-close-line text-2xl text-white"></i></button>

                <div className="flex items-center gap-2 sm:gap-4 text-white justify-center flex-1 min-w-0">
                    <button onClick={() => setCurrentYear(y => y - 1)} className="p-2 hover:bg-white/10 rounded-full"><i className="ri-arrow-left-s-line text-xl"></i></button>
                    <span className="text-lg sm:text-xl font-bold">{currentYear}</span>
                    <button onClick={() => setCurrentYear(y => y + 1)} className="p-2 hover:bg-white/10 rounded-full"><i className="ri-arrow-right-s-line text-xl"></i></button>
                </div>

                <button
                    onClick={handleSave}
                    disabled={isGenerating}
                    className="bg-[#D75F1E] text-white px-4 sm:px-6 py-2 rounded-full font-bold text-sm sm:text-base shrink-0"
                >
                    {isGenerating ? 'Guardando...' : 'Aplicar'}
                </button>
            </div>

            {/* Main */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                {/* Left: Photos (Reuse) */}
                <div className="w-full h-24 sm:h-28 md:w-64 md:h-full bg-[#222] p-2 sm:p-4 flex flex-row md:flex-col gap-2 sm:gap-4 overflow-x-auto md:overflow-y-auto shrink-0 border-b md:border-b-0 md:border-r border-white/10">
                    <h3 className="text-white font-bold text-xs sm:text-sm hidden md:block">Tus Fotos</h3>
                    <div className="flex flex-row md:grid md:grid-cols-2 gap-2 h-full md:h-auto">
                        {photos.map(p => (
                            <button key={p.id} onClick={() => selectedSlotId ? setSlots(prev => ({ ...prev, [selectedSlotId]: { ...prev[selectedSlotId!], photoId: p.id.toString(), pan: { x: 0, y: 0 }, rotation: 0 } })) : null} className={`aspect-square h-full md:h-auto md:w-full rounded-lg overflow-hidden border-2 transition-all shrink-0 ${selectedSlotId ? 'border-white/50 hover:border-[#D75F1E]' : 'border-transparent opacity-50'}`}>
                                <img src={p.preview} className="w-full h-full object-cover" />
                            </button>
                        ))}
                    </div>
                </div>

                {/* Canvas */}
                <div className="flex-1 bg-[#121212] p-4 flex items-center justify-center relative overflow-hidden">
                    <div
                        style={{
                            aspectRatio: `${printW}/${printH}`,
                        }}
                        className="relative bg-white shadow-lg max-w-full h-auto w-auto max-h-[55vh] md:max-h-[85vh]"
                    >
                        <canvas
                            ref={canvasRef}
                            className="w-full h-full object-contain"
                            onMouseDown={e => startDrag(e.clientX, e.clientY)}
                            onMouseMove={e => moveDrag(e.clientX, e.clientY)}
                            onMouseUp={stopDrag}
                            onMouseLeave={stopDrag}
                            onTouchStart={e => startDrag(e.touches[0].clientX, e.touches[0].clientY)}
                            onTouchMove={e => moveDrag(e.touches[0].clientX, e.touches[0].clientY)}
                            onTouchEnd={stopDrag}
                        />
                    </div>

                    {selectedSlotId && (
                        <div className="absolute bottom-8 left-1/2 -translate-x-1/2 bg-black/80 rounded-full px-4 py-2 flex items-center gap-2 border border-white/10 backdrop-blur">
                            <i className="ri-subtract-line text-white"></i>
                            <input type="range" min="1" max="5" step="0.1" value={slots[selectedSlotId]?.zoom || 1} onChange={e => handleZoom(parseFloat(e.target.value))} className="accent-[#D75F1E]" />
                            <i className="ri-add-line text-white"></i>
                        </div>
                    )}
                </div>
            </div>

            {/* Bottom Controls */}
            <div className="h-auto md:h-20 bg-[#1A1A1A] border-t border-white/10 flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8 py-4 md:py-0 shrink-0 z-40">
                {/* Style Selector */}
                <div className="relative w-full md:w-auto flex justify-center">
                    <button
                        onClick={() => setShowStyleSelector(!showStyleSelector)}
                        className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded flex items-center gap-2 w-full md:w-auto justify-center"
                    >
                        <span>{currentStyle.name}</span>
                        <i className="ri-palette-line"></i>
                    </button>

                    {showStyleSelector && (
                        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-[#1A1A1A] border border-white/10 rounded-lg p-2 w-64 shadow-xl grid grid-cols-1 gap-1 max-h-60 overflow-y-auto z-50">
                            {CALENDAR_STYLES.map(style => (
                                <button
                                    key={style.id}
                                    onClick={() => { setCurrentStyle(style); setShowStyleSelector(false); }}
                                    className={`text-left px-3 py-2 rounded flex items-center gap-2 hover:bg-white/5 ${currentStyle.id === style.id ? 'bg-white/10' : ''}`}
                                >
                                    <div className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: style.background }}></div>
                                    <div className="w-4 h-4 rounded-full border border-white/20" style={{ backgroundColor: style.accent }}></div>
                                    <span className="text-white text-sm truncate">{style.name}</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>

                <div className="w-px h-8 bg-white/10 hidden md:block"></div>

                <div className="relative w-full md:w-auto flex justify-center">
                    <button
                        onClick={() => setShowPhotoLayoutSelector(!showPhotoLayoutSelector)}
                        className="bg-white/10 hover:bg-white/20 text-white px-4 py-2 rounded flex items-center gap-2 w-full md:w-auto justify-center"
                    >
                        <span>{photoLayout} Fotos</span>
                        <i className="ri-layout-grid-fill"></i>
                    </button>

                    {showPhotoLayoutSelector && (
                        <div className="absolute bottom-full mb-2 left-1/2 -translate-x-1/2 bg-[#1A1A1A] border border-white/10 rounded-lg p-2 w-32 shadow-xl grid grid-cols-1 gap-1 z-50">
                            {['1', '2', '4', '6', '8', '12'].map(n => (
                                <button
                                    key={n}
                                    onClick={() => { setPhotoLayout(n as any); setShowPhotoLayoutSelector(false); }}
                                    className={`text-left px-3 py-2 rounded flex items-center gap-2 hover:bg-white/5 ${photoLayout === n ? 'bg-white/10' : ''}`}
                                >
                                    <span className="text-white text-sm">{n} Fotos</span>
                                </button>
                            ))}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
