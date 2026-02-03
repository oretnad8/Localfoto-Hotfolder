"use client";

import { useState, useRef, useEffect, useCallback, MouseEvent, TouchEvent } from 'react';
import { Size, Photo } from '../types';
import { renderCalendarToCanvas } from './calendar/CalendarRender';
import { getPrintDimensions } from '@/lib/print-constants';
import { calculateImageGeometry } from './collage/collage-logic';
import { getChileanHolidays } from '@/app/actions/calendar';
import { CALENDAR_STYLES, CalendarStyle } from './calendar/CalendarStyles';

interface CalendarEditorModalProps {
    photos: Photo[];
    selectedSize: Size;
    onSave: (files: File[]) => void; // CHANGED to array
    onClose: () => void;
}

type SlotState = {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
};

type MonthState = {
    slots: Record<string, SlotState>;
    layoutStr: 'cal-left' | 'cal-right';
    photoLayout: '1' | '2' | '4';
};

export default function CalendarEditorModal({ photos, selectedSize, onSave, onClose }: CalendarEditorModalProps) {
    const [currentYear, setCurrentYear] = useState(new Date().getFullYear());
    const [currentMonth, setCurrentMonth] = useState(new Date().getMonth());

    // State per Month (Key: "YYYY-MM")
    const [monthsData, setMonthsData] = useState<Record<string, MonthState>>({});

    // Current Active State
    const [layoutStr, setLayoutStr] = useState<'cal-left' | 'cal-right'>('cal-right');
    const [photoLayout, setPhotoLayout] = useState<'1' | '2' | '4'>('1');
    const [slots, setSlots] = useState<Record<string, SlotState>>({});

    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);

    // Dragging State
    const [dragging, setDragging] = useState<{ startX: number; startY: number; initialPan: { x: number; y: number } } | null>(null);
    const [photoDims, setPhotoDims] = useState<Record<string, { w: number, h: number }>>({});
    const [isGenerating, setIsGenerating] = useState(false);
    const [holidays, setHolidays] = useState<Record<string, string>>({});
    const [currentStyle, setCurrentStyle] = useState<CalendarStyle>(CALENDAR_STYLES[0]);
    const [showStyleSelector, setShowStyleSelector] = useState(false);

    // Limits
    const [startBound] = useState(() => {
        const d = new Date();
        return { y: d.getFullYear(), m: d.getMonth() };
    });

    const canvasRef = useRef<HTMLCanvasElement>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // --- Persistence Logic ---
    const getMonthKey = (y: number, m: number) => `${y}-${m}`;

    // Save current state to monthsData before changing month
    const saveCurrentMonthState = useCallback(() => {
        const key = getMonthKey(currentYear, currentMonth);
        setMonthsData(prev => ({
            ...prev,
            [key]: {
                slots,
                layoutStr,
                photoLayout
            }
        }));
    }, [currentYear, currentMonth, slots, layoutStr, photoLayout]);

    // Load state when month changes
    const loadMonthState = (y: number, m: number) => {
        const key = getMonthKey(y, m);
        const data = monthsData[key];

        if (data) {
            setLayoutStr(data.layoutStr);
            setPhotoLayout(data.photoLayout);
            setSlots(data.slots);
        } else {
            // Default Init for this month
            // Maybe auto-fill with next available photos? 
            // For now, clean slate or simple init.
            // Let's keep previous layout settings but clear slots? 
            // User typically wants consistency. Let's keep layoutStr/photoLayout but empty slots or auto-fill?
            // Requirement: "prepare las 12 hojas".

            // Let's Init slots based on current layout
            initSlotsForLayout(photoLayout, {});
        }

        // Also update Date
        setCurrentYear(y);
        setCurrentMonth(m);
        setSelectedSlotId(null);
    };

    const initSlotsForLayout = (layout: '1' | '2' | '4', existingSlots: Record<string, SlotState>) => {
        const count = parseInt(layout);
        const newSlots: Record<string, SlotState> = {};
        for (let i = 0; i < count; i++) {
            const id = `slot-${i}`;
            newSlots[id] = existingSlots[id] || {
                photoId: null, // photos[i] ? photos[i].id.toString() : null // Don't auto-fill every month to avoid duplicates logic complexity for now
                zoom: 1,
                pan: { x: 0, y: 0 },
                rotation: 0
            };
        }
        setSlots(newSlots);
    };

    // Effect to save on unmount/month change is tricky with state closures.
    // Better to explicit save before switch.

    // Initialize Slots when PHOTO Layout changes (within same month)
    useEffect(() => {
        initSlotsForLayout(photoLayout, slots);
    }, [photoLayout]);

    // --- Image Loading ---
    const handleImageLoad = (photoId: string, w: number, h: number) => {
        if (!photoDims[photoId]) {
            setPhotoDims(prev => ({ ...prev, [photoId]: { w, h } }));
        }
    };

    useEffect(() => {
        photos.forEach(p => {
            const img = new Image();
            img.src = p.preview;
            img.onload = () => handleImageLoad(p.id.toString(), img.naturalWidth, img.naturalHeight);
        });
    }, [photos]);

    // --- Holidays ---
    useEffect(() => {
        getChileanHolidays(currentYear).then(data => {
            setHolidays(data);
        });
    }, [currentYear]);


    // --- Helper: Get Geometry for High Res ---
    const { width: printW, height: printH } = getPrintDimensions(selectedSize.id, selectedSize.width, selectedSize.height);

    // --- Drawing ---
    const draw = useCallback((
        ctx: CanvasRenderingContext2D,
        width: number,
        height: number,
        targetYear: number,
        targetMonth: number,
        targetLayout: 'cal-left' | 'cal-right',
        targetPhotoLayout: '1' | '2' | '4',
        targetSlots: Record<string, SlotState>,
        targetStyle: CalendarStyle,
        highlightSlotId: string | null = null,
        holidaysMap: Record<string, string> = {}
    ) => {
        // Clear
        ctx.fillStyle = targetStyle.background;
        ctx.fillRect(0, 0, width, height);

        const halfW = width / 2;

        // Define Areas
        let calendarRect = { x: 0, y: 0, w: halfW, h: height };
        let photosRect = { x: halfW, y: 0, w: halfW, h: height };

        if (targetLayout === 'cal-right') {
            calendarRect = { x: halfW, y: 0, w: halfW, h: height };
            photosRect = { x: 0, y: 0, w: halfW, h: height };
        }

        // 1. Draw Photos
        const slotCount = parseInt(targetPhotoLayout);
        const slotW = photosRect.w / (slotCount === 4 ? 2 : 1);
        const slotH = photosRect.h / (slotCount === 1 ? 1 : 2);

        Object.keys(targetSlots).forEach((key, index) => {
            const state = targetSlots[key];

            // Calculate Slot Rect
            const col = slotCount === 4 ? index % 2 : 0;
            const row = slotCount === 4 ? Math.floor(index / 2) : (slotCount === 2 ? index : 0);
            const sx = photosRect.x + (col * slotW);
            const sy = photosRect.y + (row * slotH);

            if (!state.photoId) {
                // Placeholder
                ctx.fillStyle = key === highlightSlotId ? '#FEE2E2' : '#F3F4F6';
                ctx.fillRect(sx, sy, slotW, slotH);
                ctx.strokeStyle = '#D1D5DB';
                ctx.lineWidth = 2; // pixel width
                ctx.strokeRect(sx, sy, slotW, slotH);
                return;
            }

            const photo = photos.find(p => p.id.toString() === state.photoId);
            if (photo) {
                const img = new Image();
                img.src = photo.preview;

                if (img.complete) {
                    const pDim = photoDims[state.photoId] || { w: img.naturalWidth, h: img.naturalHeight };

                    // Clipping
                    ctx.save();
                    ctx.beginPath();
                    ctx.rect(sx, sy, slotW, slotH);
                    ctx.clip();

                    // Draw Image
                    const centerX = sx + slotW / 2;
                    const centerY = sy + slotH / 2;
                    const offsetX = state.pan.x * slotW;
                    const offsetY = state.pan.y * slotH;

                    ctx.translate(centerX + offsetX, centerY + offsetY);
                    ctx.scale(state.zoom, state.zoom);
                    ctx.rotate(state.rotation * Math.PI / 180);

                    // Cover Logic
                    const scaleW = slotW / pDim.w;
                    const scaleH = slotH / pDim.h;
                    const scale = Math.max(scaleW, scaleH);

                    const drawW = pDim.w * scale;
                    const drawH = pDim.h * scale;

                    ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
                    ctx.restore();

                    // Highlight Selected Ring
                    if (key === highlightSlotId) {
                        ctx.lineWidth = width * 0.01; // Scale relative to canvas
                        ctx.strokeStyle = targetStyle.accent;
                        ctx.strokeRect(sx, sy, slotW, slotH);
                    }
                }
            }
        });

        // 2. Draw Calendar Grid with adjustments (User request: smaller, centered, lower)
        const contentScale = 0.85; // 85% size
        const innerW = calendarRect.w * contentScale;
        const innerH = calendarRect.h * contentScale;

        const offsetX = (calendarRect.w - innerW) / 2;
        const offsetY = (calendarRect.h - innerH) / 2;
        const shiftY = calendarRect.h * 0.09; // Shift down slightly

        renderCalendarToCanvas({
            ctx,
            year: targetYear,
            monthIndex: targetMonth,
            x: calendarRect.x + offsetX,
            y: calendarRect.y + offsetY + shiftY,
            width: innerW,
            height: innerH,
            primaryColor: targetStyle.text,
            secondaryColor: targetStyle.accent,
            holidays: holidaysMap
        });

        ctx.beginPath();
        ctx.moveTo(halfW, 0);
        ctx.lineTo(halfW, height);
        ctx.strokeStyle = '#E5E7EB';
        ctx.lineWidth = width * 0.002;
        ctx.stroke();

    }, [photos, photoDims]);

    // Main Draw Loop
    const drawMain = useCallback(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        // Ensure High Res for Preview? 
        // Using high res might be slow for realtime drag.
        // Let's use PrintRes but scaled via CSS.
        canvas.width = printW;
        canvas.height = printH;

        draw(ctx, printW, printH, currentYear, currentMonth, layoutStr, photoLayout, slots, currentStyle, selectedSlotId, holidays);
    }, [draw, printW, printH, currentYear, currentMonth, layoutStr, photoLayout, slots, selectedSlotId, holidays, currentStyle]);

    useEffect(() => {
        requestAnimationFrame(drawMain);
    }, [drawMain]);


    // --- Interaction ---
    // ... (Same getSlotAt, startDrag, moveDrag, stopDrag logic as before but updated ref) ...
    // [Re-implementing simplified for brevity in this response, using the previous logic]

    const getSlotAt = (cx: number, cy: number) => {
        const canvas = canvasRef.current;
        if (!canvas) return null;

        const rect = canvas.getBoundingClientRect();
        const scaleX = canvas.width / rect.width;

        const x = (cx - rect.left) * scaleX;
        const y = (cy - rect.top) * (canvas.height / rect.height);

        const halfW = canvas.width / 2;
        const w = canvas.width;
        const h = canvas.height;

        let photosRect = { x: halfW, y: 0, w: halfW, h: h };
        if (layoutStr === 'cal-right') photosRect = { x: 0, y: 0, w: halfW, h: h };

        if (x < photosRect.x || x > photosRect.x + photosRect.w) return null;

        const slotCount = parseInt(photoLayout);
        const slotW = photosRect.w / (slotCount === 4 ? 2 : 1);
        const slotH = photosRect.h / (slotCount === 1 ? 1 : 2);

        const relativeX = x - photosRect.x;
        const relativeY = y - photosRect.y;

        const col = Math.floor(relativeX / slotW);
        const row = Math.floor(relativeY / slotH);

        let index = 0;
        if (slotCount === 1) index = 0;
        else if (slotCount === 2) index = row;
        else index = (row * 2) + col;

        return `slot-${index}`;
    };

    const startDrag = (cx: number, cy: number) => {
        const slotId = getSlotAt(cx, cy);
        if (slotId) {
            setSelectedSlotId(slotId);
            const state = slots[slotId];
            if (state && state.photoId) {
                setDragging({
                    startX: cx,
                    startY: cy,
                    initialPan: { ...state.pan }
                });
            }
        } else {
            setSelectedSlotId(null);
        }
    };

    const moveDrag = (cx: number, cy: number) => {
        if (!dragging || !selectedSlotId) return;

        const dx = cx - dragging.startX;
        const dy = cy - dragging.startY;

        const canvas = canvasRef.current;
        if (!canvas) return;
        const rect = canvas.getBoundingClientRect();
        const photoAreaVisW = rect.width / 2;
        const photoAreaVisH = rect.height;
        const slotCount = parseInt(photoLayout);
        const slotVisW = photoAreaVisW / (slotCount === 4 ? 2 : 1);
        const slotVisH = photoAreaVisH / (slotCount === 1 ? 1 : 2);

        const dPanX = dx / slotVisW;
        const dPanY = dy / slotVisH;

        let newPanX = dragging.initialPan.x + dPanX;
        let newPanY = dragging.initialPan.y + dPanY;

        // Strict Clamping Logic
        const state = slots[selectedSlotId];
        if (state.photoId && photoDims[state.photoId]) {
            const pDim = photoDims[state.photoId];
            const halfW = canvas.width / 2;
            const slotIntW = halfW / (slotCount === 4 ? 2 : 1);
            const slotIntH = canvas.height / (slotCount === 1 ? 1 : 2);

            const scaleW = slotIntW / pDim.w;
            const scaleH = slotIntH / pDim.h;
            const scale = Math.max(scaleW, scaleH);
            const activeScale = scale * state.zoom;

            const imgDrawW = pDim.w * activeScale;
            const imgDrawH = pDim.h * activeScale;

            const maxPX = (imgDrawW - slotIntW) / 2;
            const maxPY = (imgDrawH - slotIntH) / 2;

            const maxNormX = maxPX / slotIntW;
            const maxNormY = maxPY / slotIntH;

            newPanX = Math.max(-maxNormX, Math.min(maxNormX, newPanX));
            newPanY = Math.max(-maxNormY, Math.min(maxNormY, newPanY));
        }

        setSlots(prev => ({
            ...prev,
            [selectedSlotId]: { ...prev[selectedSlotId!], pan: { x: newPanX, y: newPanY } }
        }));
    };

    const stopDrag = () => setDragging(null);

    // --- Zoom Handler ---
    const handleZoom = (val: number) => {
        if (!selectedSlotId) return;
        setSlots(prev => ({
            ...prev,
            [selectedSlotId]: { ...prev[selectedSlotId], zoom: val }
        }));
    };

    const handlePhotoSelect = (photoId: string) => {
        if (!selectedSlotId) return;
        setSlots(prev => ({
            ...prev,
            [selectedSlotId]: { photoId, pan: { x: 0, y: 0 }, zoom: 1, rotation: 0 }
        }));
    };


    // --- Navigation Wrappers ---
    const handleChangeMonth = (delta: number) => {
        const nextDate = new Date(currentYear, currentMonth + delta, 1);

        // Bounds Check
        // Min: StartBound
        // Max: StartBound + 11 months
        const minDate = new Date(startBound.y, startBound.m, 1);
        const maxDate = new Date(startBound.y, startBound.m + 11, 1);

        if (nextDate < minDate || nextDate > maxDate) return;

        saveCurrentMonthState();

        loadMonthState(nextDate.getFullYear(), nextDate.getMonth());
    };

    // --- BATCH SAVE ---
    const handleApply = async () => {
        saveCurrentMonthState(); // Commit current view

        setIsGenerating(true);

        const generatedFiles: File[] = [];

        const hiddenCanvas = document.createElement('canvas');
        hiddenCanvas.width = printW;
        hiddenCanvas.height = printH;
        const ctx = hiddenCanvas.getContext('2d');
        if (!ctx) return;

        // Generate 12 months starting from bounds
        for (let i = 0; i < 12; i++) {
            const d = new Date(startBound.y, startBound.m + i, 1);
            const y = d.getFullYear();
            const m = d.getMonth();

            const key = getMonthKey(y, m);
            const data = monthsData[key];

            // If no data edited for that month, provide default/empty
            const mLayoutStr = data?.layoutStr || 'cal-right';
            const mPhotoLayout = data?.photoLayout || '1';
            const mSlots = data?.slots || { 'slot-0': { photoId: null, zoom: 1, pan: { x: 0, y: 0 }, rotation: 0 } };

            draw(ctx, printW, printH, y, m, mLayoutStr, mPhotoLayout, mSlots, currentStyle, null, holidays);

            // Blob
            await new Promise<void>(resolve => {
                hiddenCanvas.toBlob(blob => {
                    if (blob) {
                        const monthName = new Date(y, m).toLocaleString('es-ES', { month: 'long' });
                        // Pad index for ordering: 01_Enero, 02_Febrero...
                        const idx = (i + 1).toString().padStart(2, '0');
                        const f = new File([blob], `Calendar_${idx}_${monthName}_${y}.jpg`, { type: 'image/jpeg' });
                        generatedFiles.push(f);
                    }
                    resolve();
                }, 'image/jpeg', 0.95);
            });
        }

        setIsGenerating(false);
        onSave(generatedFiles);
    };


    // --- Smart Auto-Fill (Random Distribution) ---
    useEffect(() => {
        if (Object.keys(monthsData).length > 0) return;

        const newMonthsData: Record<string, MonthState> = {};
        const layoutOptions: ('cal-left' | 'cal-right')[] = ['cal-left', 'cal-right'];
        const photoLayoutOptions: ('1' | '2' | '4')[] = ['1', '2', '4'];

        let photoIndex = 0; // Global rotation

        for (let i = 0; i < 12; i++) {
            const d = new Date(startBound.y, startBound.m + i, 1);
            const y = d.getFullYear();
            const m = d.getMonth();

            const key = getMonthKey(y, m);

            // Randomly select layouts
            const rLayout = layoutOptions[Math.floor(Math.random() * layoutOptions.length)];
            const rPhotoLayout = photoLayoutOptions[Math.floor(Math.random() * photoLayoutOptions.length)];

            // Generate Slots
            const count = parseInt(rPhotoLayout);
            const mSlots: Record<string, SlotState> = {};

            for (let j = 0; j < count; j++) {
                // Cycle through photos
                const photo = photos[photoIndex % photos.length];
                photoIndex++;

                mSlots[`slot-${j}`] = {
                    photoId: photo.id.toString(),
                    zoom: 1,
                    pan: { x: 0, y: 0 },
                    rotation: 0
                };
            }

            newMonthsData[key] = {
                layoutStr: rLayout,
                photoLayout: rPhotoLayout,
                slots: mSlots
            };
        }

        setMonthsData(newMonthsData);

        // Load initial month (January/Current)
        const initialData = newMonthsData[getMonthKey(currentYear, currentMonth)];
        if (initialData) {
            setLayoutStr(initialData.layoutStr);
            setPhotoLayout(initialData.photoLayout);
            setSlots(initialData.slots);
        }
    }, [photos]);

    // --- Validation ---
    const isReadyToApply = Object.keys(monthsData).length >= 12 &&
        Object.values(monthsData).every(m => Object.values(m.slots).every(s => s.photoId !== null));


    // --- UI Renders ---

    return (
        <div className="fixed inset-0 z-50 bg-black/95 flex flex-col h-screen overflow-hidden select-none touch-none">
            {/* 1. Top Bar */}
            <div className="h-16 flex items-center justify-between px-2 sm:px-6 bg-[#1A1A1A] border-b border-white/10 shrink-0 gap-2">
                <button onClick={onClose} className="p-2 rounded-full hover:bg-white/10 text-white transition-colors shrink-0">
                    <i className="ri-close-line text-2xl"></i>
                </button>

                <div className="flex items-center gap-2 sm:gap-6 flex-1 justify-center min-w-0">
                    <button
                        onClick={() => handleChangeMonth(-1)}
                        disabled={new Date(currentYear, currentMonth - 1, 1) < new Date(startBound.y, startBound.m, 1)}
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                    >
                        <i className="ri-arrow-left-s-line text-white text-xl"></i>
                    </button>
                    <div className="text-center min-w-[100px] sm:min-w-[150px] overflow-hidden">
                        <h2 className="text-white text-base sm:text-xl font-bold capitalize truncate">
                            {new Date(currentYear, currentMonth).toLocaleString('es-ES', { month: 'long' })}
                        </h2>
                        <p className="text-white/60 text-xs sm:text-sm">{currentYear}</p>
                    </div>
                    <button
                        onClick={() => handleChangeMonth(1)}
                        disabled={new Date(currentYear, currentMonth + 1, 1) > new Date(startBound.y, startBound.m + 11, 1)}
                        className="w-8 h-8 sm:w-10 sm:h-10 rounded-full bg-white/10 flex items-center justify-center hover:bg-white/20 transition-colors disabled:opacity-30 disabled:cursor-not-allowed shrink-0"
                    >
                        <i className="ri-arrow-right-s-line text-white text-xl"></i>
                    </button>
                </div>

                <button
                    onClick={handleApply}
                    disabled={isGenerating || !isReadyToApply}
                    className={`bg-[#D75F1E] hover:bg-[#D75F1E]/90 text-white px-3 sm:px-6 py-2 rounded-full font-bold shadow-lg flex items-center gap-2 shrink-0 ${isGenerating || !isReadyToApply ? 'opacity-50 cursor-not-allowed' : ''}`}
                >
                    <span className="hidden sm:inline">{isGenerating ? 'Generando...' : 'Aplicar'}</span>
                    <span className="sm:hidden">{isGenerating ? '...' : 'Aplicar'}</span>
                    {!isGenerating && <i className="ri-check-line"></i>}
                </button>
            </div>

            {/* 2. Main Area */}
            <div className="flex-1 flex flex-col md:flex-row overflow-hidden">
                {/* Left: Photos */}
                <div className="w-full h-32 md:w-64 md:h-full bg-[#222] p-4 flex flex-row md:flex-col gap-4 overflow-x-auto md:overflow-y-auto shrink-0 order-last md:order-first border-t md:border-t-0 md:border-r border-white/10">
                    <h3 className="text-white font-bold text-sm hidden md:block">Tus Fotos</h3>
                    <div className="flex flex-row md:grid md:grid-cols-2 gap-2 h-full md:h-auto">
                        {photos.map(p => (
                            <button key={p.id} onClick={() => selectedSlotId ? handlePhotoSelect(p.id.toString()) : null} className={`aspect-square h-full md:h-auto md:w-full rounded-lg overflow-hidden border-2 transition-all shrink-0 ${selectedSlotId ? 'border-white/50 hover:border-[#D75F1E]' : 'border-transparent opacity-50'}`}>
                                <img src={p.preview} className="w-full h-full object-cover" />
                            </button>
                        ))}
                    </div>
                </div>

                {/* Center: Canvas & Zoom */}
                <div className="flex-1 bg-[#121212] flex flex-col relative">
                    <div className="flex-1 flex items-center justify-center p-4 touch-none">
                        <div
                            className="relative shadow-2xl bg-transparent transition-all h-[92%] max-h-[50vh] md:max-h-[75vh] max-w-full"
                            style={{
                                aspectRatio: `${selectedSize.width}/${selectedSize.height}`,
                            }}
                        >
                            <canvas
                                ref={canvasRef}
                                className="w-full h-full object-contain cursor-move touch-none"
                                onMouseDown={(e) => startDrag(e.clientX, e.clientY)}
                                onMouseMove={(e) => moveDrag(e.clientX, e.clientY)}
                                onMouseUp={stopDrag}
                                onMouseLeave={stopDrag}
                                onTouchStart={(e) => startDrag(e.touches[0].clientX, e.touches[0].clientY)}
                                onTouchMove={(e) => moveDrag(e.touches[0].clientX, e.touches[0].clientY)}
                                onTouchEnd={stopDrag}
                            />
                        </div>
                    </div>

                    {/* Slider Control Overlay */}
                    {selectedSlotId && slots[selectedSlotId]?.photoId && (
                        <div className="absolute bottom-4 left-1/2 -translate-x-1/2 w-3/4 max-w-sm bg-black/80 rounded-full px-6 py-3 flex items-center gap-4 border border-white/10 backdrop-blur-md z-30">
                            <i className="ri-subtract-line text-white/70"></i>
                            <input
                                type="range"
                                min="1" max="3" step="0.1"
                                value={slots[selectedSlotId].zoom}
                                onChange={(e) => handleZoom(parseFloat(e.target.value))}
                                className="flex-1 accent-[#D75F1E] h-2 bg-white/20 rounded-full appearance-none cursor-pointer"
                            />
                            <i className="ri-add-line text-white/70"></i>
                        </div>
                    )}
                </div>
            </div>

            {/* 3. Bottom: Layouts */}
            <div className="h-auto md:h-24 bg-[#1A1A1A] border-t border-white/10 flex flex-col md:flex-row items-center justify-center gap-4 md:gap-8 shrink-0 relative z-40 py-4 md:py-0">
                <div className="flex items-center gap-4 w-full md:w-auto justify-center">
                    <div className="flex items-center gap-2 border-r border-white/10 pr-4 md:pr-6">
                        <span className="text-white/50 text-xs font-bold uppercase mr-2 hidden sm:inline">Estilo</span>
                        <button onClick={() => setLayoutStr('cal-right')} className={`p-2 rounded ${layoutStr === 'cal-right' ? 'bg-[#D75F1E]' : 'bg-white/10'}`}>
                            <i className="ri-layout-left-2-fill text-white"></i>
                        </button>
                        <button onClick={() => setLayoutStr('cal-left')} className={`p-2 rounded ${layoutStr === 'cal-left' ? 'bg-[#D75F1E]' : 'bg-white/10'}`}>
                            <i className="ri-layout-right-2-fill text-white"></i>
                        </button>
                    </div>

                    <div className="flex items-center gap-2">
                        <span className="text-white/50 text-xs font-bold uppercase mr-2 hidden sm:inline">Fotos</span>
                        <button onClick={() => setPhotoLayout('1')} className={`w-8 h-8 rounded border flex items-center justify-center font-bold ${photoLayout === '1' ? 'border-[#D75F1E] text-[#D75F1E]' : 'border-white/30 text-white/50'}`}>1</button>
                        <button onClick={() => setPhotoLayout('2')} className={`w-8 h-8 rounded border flex items-center justify-center font-bold ${photoLayout === '2' ? 'border-[#D75F1E] text-[#D75F1E]' : 'border-white/30 text-white/50'}`}>2</button>
                        <button onClick={() => setPhotoLayout('4')} className={`w-8 h-8 rounded border flex items-center justify-center font-bold ${photoLayout === '4' ? 'border-[#D75F1E] text-[#D75F1E]' : 'border-white/30 text-white/50'}`}>4</button>
                    </div>
                </div>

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
            </div>

        </div>
    );
}
