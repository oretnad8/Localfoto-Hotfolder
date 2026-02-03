import React, { useState, useRef, useEffect, MouseEvent, TouchEvent } from 'react';
import { Photo, Size } from '../types';
import { PHOTO_STRIP_LAYOUTS } from './collage/photo-strip-layouts';
import { calculateImageGeometry } from './collage/collage-logic';
import { renderPhotoStripToCanvas, StripData, StripSlotState } from './collage/photo-strip-render';

interface PhotoStripEditorModalProps {
    photos: Photo[];
    selectedSize: Size;
    onSave: (finalImage: File) => void;
    onClose: () => void;
}

type GlobalSlotState = StripSlotState & {
    imgDim?: { w: number, h: number };
};

export default function PhotoStripEditorModal({ photos, selectedSize, onSave, onClose }: PhotoStripEditorModalProps) {
    const [strips, setStrips] = useState<StripData[]>([
        { layoutId: PHOTO_STRIP_LAYOUTS[Math.floor(Math.random() * PHOTO_STRIP_LAYOUTS.length)].id, slots: {} },
        { layoutId: PHOTO_STRIP_LAYOUTS[Math.floor(Math.random() * PHOTO_STRIP_LAYOUTS.length)].id, slots: {} },
        { layoutId: PHOTO_STRIP_LAYOUTS[Math.floor(Math.random() * PHOTO_STRIP_LAYOUTS.length)].id, slots: {} },
        { layoutId: PHOTO_STRIP_LAYOUTS[Math.floor(Math.random() * PHOTO_STRIP_LAYOUTS.length)].id, slots: {} },
    ]);

    const [selectedStripIndex, setSelectedStripIndex] = useState<number>(0);
    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
    const [isGenerating, setIsGenerating] = useState(false);
    const [dragging, setDragging] = useState<{ startX: number; startY: number; initialPan: { x: number; y: number } } | null>(null);
    const [photoDims, setPhotoDims] = useState<Record<string, { w: number, h: number }>>({});
    const [containerSize, setContainerSize] = useState<{ w: number, h: number } | null>(null);

    const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});
    const containerRef = useRef<HTMLDivElement>(null);

    // Measure container once and on resize
    useEffect(() => {
        const updateSize = () => {
            if (containerRef.current) {
                const rect = containerRef.current.getBoundingClientRect();
                setContainerSize({ w: rect.width, h: rect.height });
            }
        };
        updateSize();
        window.addEventListener('resize', updateSize);
        return () => window.removeEventListener('resize', updateSize);
    }, []);
    useEffect(() => {
        setStrips(prevStrips => prevStrips.map((strip, sIdx) => {
            const layout = PHOTO_STRIP_LAYOUTS.find(l => l.id === strip.layoutId);
            if (!layout) return strip;

            const newSlots: Record<string, StripSlotState> = { ...strip.slots };
            layout.slots.forEach((slot) => {
                if (!newSlots[slot.id]) {
                    // Pick a truly random photo from the pool
                    const randomPhoto = photos[Math.floor(Math.random() * photos.length)];
                    newSlots[slot.id] = {
                        photoId: randomPhoto ? randomPhoto.id.toString() : null,
                        zoom: 1,
                        pan: { x: 0, y: 0 },
                        rotation: 0
                    };
                }
            });
            return { ...strip, slots: newSlots };
        }));
    }, [photos]); // Added photos to dependency to ensure it runs correctly

    const handleStripClick = (index: number) => {
        setSelectedStripIndex(index);
        setSelectedSlotId(null);
    };

    const handleSlotClick = (stripIndex: number, slotId: string) => {
        setSelectedStripIndex(stripIndex);
        setSelectedSlotId(slotId);
    };

    const handlePhotoSelect = (photoId: string) => {
        if (selectedStripIndex === -1 || !selectedSlotId) return;

        setStrips(prev => prev.map((strip, idx) => {
            if (idx !== selectedStripIndex) return strip;
            return {
                ...strip,
                slots: {
                    ...strip.slots,
                    [selectedSlotId]: {
                        ...strip.slots[selectedSlotId],
                        photoId: photoId,
                        zoom: 1,
                        pan: { x: 0, y: 0 },
                        rotation: 0
                    }
                }
            };
        }));
    };

    const updateActiveSlot = (updates: Partial<StripSlotState>) => {
        if (selectedStripIndex === -1 || !selectedSlotId) return;

        setStrips(prev => prev.map((strip, idx) => {
            if (idx !== selectedStripIndex) return strip;
            return {
                ...strip,
                slots: {
                    ...strip.slots,
                    [selectedSlotId]: { ...strip.slots[selectedSlotId], ...updates }
                }
            };
        }));
    };

    const handleImageLoad = (photoId: string, naturalWidth: number, naturalHeight: number) => {
        if (!photoDims[photoId]) {
            setPhotoDims(prev => ({
                ...prev,
                [photoId]: { w: naturalWidth, h: naturalHeight }
            }));
        }
    };

    const startDrag = (clientX: number, clientY: number, stripIndex: number, slotId: string) => {
        setSelectedStripIndex(stripIndex);
        setSelectedSlotId(slotId);

        const slotState = strips[stripIndex].slots[slotId];
        if (!slotState || !slotState.photoId) return;

        setDragging({
            startX: clientX,
            startY: clientY,
            initialPan: { ...slotState.pan }
        });
    };

    const moveDrag = (clientX: number, clientY: number) => {
        if (!dragging || selectedStripIndex === -1 || !selectedSlotId || !containerSize) return;

        const slotState = strips[selectedStripIndex].slots[selectedSlotId];
        const pDim = slotState.photoId ? photoDims[slotState.photoId] : null;
        const layout = PHOTO_STRIP_LAYOUTS.find(l => l.id === strips[selectedStripIndex].layoutId);
        const slot = layout?.slots.find(s => s.id === selectedSlotId);

        if (slot && pDim) {
            const stripW = containerSize.w / 4;
            const stripH = containerSize.h;
            const slotW = slot.w * stripW;
            const slotH = slot.h * stripH;

            const dxPx = clientX - dragging.startX;
            const dyPx = clientY - dragging.startY;

            const dNormX = dxPx / slotW;
            const dNormY = dyPx / slotH;

            const testX = dragging.initialPan.x + dNormX;
            const testY = dragging.initialPan.y + dNormY;

            const geom = calculateImageGeometry(
                slotW,
                slotH,
                pDim.w,
                pDim.h,
                slotState.zoom,
                slotState.rotation,
                { x: testX, y: testY }
            );

            updateActiveSlot({ pan: { x: Math.max(-geom.limits.x, Math.min(geom.limits.x, testX)), y: Math.max(-geom.limits.y, Math.min(geom.limits.y, testY)) } });
        }
    };

    const generateFinalImage = async () => {
        setIsGenerating(true);
        const canvas = document.createElement('canvas');
        const width = 2400;
        const height = 1800;

        const layoutMap: Record<string, any> = {};
        PHOTO_STRIP_LAYOUTS.forEach(l => layoutMap[l.id] = l.slots);

        const renderStrips = strips.map(s => ({
            ...s,
            slots: Object.fromEntries(
                Object.entries(s.slots).map(([id, state]) => [
                    id,
                    { ...state, previewUrl: photos.find(p => p.id.toString() === state.photoId)?.preview }
                ])
            )
        }));

        await renderPhotoStripToCanvas(canvas, renderStrips, layoutMap, width, height);

        canvas.toBlob((blob) => {
            if (blob) {
                const file = new File([blob], `photostrip_${Date.now()}.jpg`, { type: 'image/jpeg' });
                onSave(file);
            }
            setIsGenerating(false);
        }, 'image/jpeg', 0.95);
    };

    return (
        <div className="fixed inset-0 bg-[#E8EBF2] z-50 flex flex-col select-none touch-none"
            onMouseMove={(e) => dragging && moveDrag(e.clientX, e.clientY)}
            onMouseUp={() => setDragging(null)}
            onTouchMove={(e) => dragging && moveDrag(e.touches[0].clientX, e.touches[0].clientY)}
            onTouchEnd={() => setDragging(null)}>

            {/* TOP: PHOTOS */}
            <div className="h-[18%] bg-white shadow-md z-20 flex flex-col">
                <div className="flex items-center justify-between px-4 py-1.5 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <i className="ri-image-line text-[#D75F1E]"></i>
                        <h3 className="font-bold text-gray-800 text-xs">Mis Fotos</h3>
                    </div>
                    <button onClick={onClose} className="text-red-500 font-bold text-[10px] px-3 py-1 bg-red-50 rounded-full">CANCELAR</button>
                </div>
                <div className="flex-1 overflow-x-auto p-2 flex items-center gap-2 custom-scrollbar">
                    {photos.map((photo) => {
                        const usageCount = strips.reduce((count, s) => count + Object.values(s.slots).filter(sl => sl.photoId === photo.id.toString()).length, 0);
                        return (
                            <button key={photo.id} onClick={() => handlePhotoSelect(photo.id.toString())}
                                className={`h-full aspect-square rounded-lg overflow-hidden relative border-2 transition-all flex-shrink-0 ${usageCount > 0 ? 'border-gray-200 opacity-60' : selectedSlotId ? 'border-[#D75F1E] shadow-sm' : 'border-transparent'}`}>
                                <img src={photo.preview} className="w-full h-full object-cover" />
                                {usageCount > 0 && (
                                    <div className="absolute top-0.5 right-0.5 bg-[#D75F1E] rounded-full w-4 h-4 flex items-center justify-center border border-white">
                                        <span className="text-white text-[9px] font-bold">{usageCount}</span>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* CENTER: 4-STRIP CANVAS */}
            <div className="h-[64%] flex items-center justify-center p-4 bg-[#F3F4F6]">
                <div ref={containerRef}
                    className="bg-white shadow-2xl relative flex portrait:w-full portrait:h-auto landscape:h-full landscape:w-auto max-w-full max-h-full"
                    style={{ aspectRatio: '4 / 3' }}>
                    {strips.map((strip, sIdx) => {
                        const layout = PHOTO_STRIP_LAYOUTS.find(l => l.id === strip.layoutId);
                        const isStripSelected = selectedStripIndex === sIdx;

                        return (
                            <div key={sIdx} onClick={() => handleStripClick(sIdx)}
                                className={`flex-1 h-full relative border-r last:border-r-0 ${isStripSelected ? 'bg-orange-50/10' : ''}`}
                                style={{ borderRightColor: '#eee' }}>

                                {layout?.slots.map(slot => {
                                    const state = strip.slots[slot.id];
                                    const slotUID = `${sIdx}-${slot.id}`;
                                    const isActive = selectedStripIndex === sIdx && selectedSlotId === slot.id;
                                    const photo = state?.photoId ? photos.find(p => p.id.toString() === state.photoId) : null;
                                    const pDim = state?.photoId ? photoDims[state.photoId] : null;

                                    let imgStyle: React.CSSProperties = {
                                        position: 'absolute', left: '50%', top: '50%', transform: 'translate(-50%, -50%)', maxWidth: 'none', maxHeight: 'none'
                                    };

                                    // Math-based sizing for instant fit
                                    if (photo && pDim && containerSize) {
                                        // Calculations based on 4-column layout on 4:3 container
                                        const stripW = containerSize.w / 4;
                                        const stripH = containerSize.h;
                                        const slotW = slot.w * stripW;
                                        const slotH = slot.h * stripH;

                                        const geom = calculateImageGeometry(slotW, slotH, pDim.w, pDim.h, state.zoom, state.rotation, state.pan);
                                        imgStyle.transform = `translate(-50%, -50%) translate(${geom.contentRect.x}px, ${geom.contentRect.y}px) rotate(${state.rotation}deg)`;
                                        const isRotatedCSS = Math.abs(state.rotation) % 180 === 90;

                                        // Use +0.5px buffer to prevent sub-pixel white borders
                                        imgStyle.width = isRotatedCSS ? `${geom.contentRect.h + 0.5}px` : `${geom.contentRect.w + 0.5}px`;
                                        imgStyle.height = isRotatedCSS ? `${geom.contentRect.w + 0.5}px` : `${geom.contentRect.h + 0.5}px`;
                                    } else {
                                        imgStyle.width = '100%'; imgStyle.height = '100%'; imgStyle.objectFit = 'cover';
                                    }

                                    return (
                                        <div key={slot.id} ref={el => { slotRefs.current[slotUID] = el; }}
                                            onMouseDown={(e) => { e.stopPropagation(); startDrag(e.clientX, e.clientY, sIdx, slot.id); }}
                                            onTouchStart={(e) => { e.stopPropagation(); startDrag(e.touches[0].clientX, e.touches[0].clientY, sIdx, slot.id); }}
                                            onClick={(e) => { e.stopPropagation(); handleSlotClick(sIdx, slot.id); }}
                                            className={`absolute overflow-hidden transition-all duration-200 cursor-grab active:cursor-grabbing ${isActive ? 'z-10' : 'z-0'}`}
                                            style={{
                                                left: (slot.x * 100) + '%', top: (slot.y * 100) + '%', width: (slot.w * 100) + '%', height: (slot.h * 100) + '%',
                                                border: isActive ? '3px solid #D75F1E' : '1px solid #f0f0f0',
                                                boxShadow: isActive ? 'inset 0 0 10px rgba(215,95,30,0.2)' : 'none',
                                                backgroundColor: '#fff' // Ensure no transparency gaps
                                            }}>
                                            {photo ? (
                                                <img src={photo.preview} draggable={false} className="absolute max-w-none select-none pointer-events-none"
                                                    onLoad={(e) => handleImageLoad(photo.id.toString(), e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                                                    style={imgStyle} />
                                            ) : (
                                                <div className="w-full h-full flex items-center justify-center bg-gray-50 text-gray-200">
                                                    <i className="ri-add-line text-lg"></i>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}

                                {isStripSelected && !selectedSlotId && (
                                    <div className="absolute inset-0 border-2 border-[#D75F1E]/50 pointer-events-none z-20"></div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* BOTTOM: CONTROLS */}
            <div className="h-[18%] bg-white shadow-[0_-5px_20px_rgba(0,0,0,0.05)] z-30 flex flex-col">
                <div className="h-10 bg-gray-900 flex items-center justify-between px-6 text-white">
                    <div className="flex items-center gap-4 text-xs font-bold">
                        <span className="text-gray-400">TIRA {selectedStripIndex + 1}</span>
                        {selectedSlotId && (
                            <div className="flex items-center gap-4 border-l border-gray-700 pl-4">
                                <i className="ri-zoom-in-line text-gray-500"></i>
                                <input type="range" min="1" max="4" step="0.1"
                                    value={strips[selectedStripIndex].slots[selectedSlotId]?.zoom || 1}
                                    onChange={(e) => updateActiveSlot({ zoom: parseFloat(e.target.value) })}
                                    className="w-24 accent-[#D75F1E] h-1 bg-gray-700 rounded-full appearance-none cursor-pointer" />
                                <button onClick={() => updateActiveSlot({ rotation: ((strips[selectedStripIndex].slots[selectedSlotId]?.rotation || 0) + 90) % 360 })}
                                    className="h-6 w-6 rounded bg-gray-800 flex items-center justify-center hover:bg-gray-700">
                                    <i className="ri-refresh-line"></i>
                                </button>
                            </div>
                        )}
                    </div>
                    <button onClick={generateFinalImage} disabled={isGenerating}
                        className="bg-[#D75F1E] text-white px-5 py-1 rounded-full text-xs font-black shadow-lg hover:scale-105 active:scale-95 transition-all">
                        {isGenerating ? 'PROCESANDO...' : 'GUARDAR DISEÑO'}
                    </button>
                </div>

                <div className="flex-1 flex overflow-x-auto p-2 gap-4 items-center bg-gray-50 custom-scrollbar">
                    {PHOTO_STRIP_LAYOUTS.map(layout => (
                        <button key={layout.id}
                            onClick={() => setStrips(prev => prev.map((s, idx) => {
                                if (idx !== selectedStripIndex) return s;
                                // Create new slots for this layout, auto-filling with random photos
                                const newSlots: Record<string, StripSlotState> = {};
                                layout.slots.forEach(slot => {
                                    const randomPhoto = photos[Math.floor(Math.random() * photos.length)];
                                    newSlots[slot.id] = {
                                        photoId: randomPhoto ? randomPhoto.id.toString() : null,
                                        zoom: 1,
                                        pan: { x: 0, y: 0 },
                                        rotation: 0
                                    };
                                });
                                return { ...s, layoutId: layout.id, slots: newSlots };
                            }))}
                            className={`flex-shrink-0 flex flex-col items-center gap-1 group transition-all ${strips[selectedStripIndex].layoutId === layout.id ? 'scale-105' : 'opacity-60 scale-95'}`}>
                            <div className={`w-8 h-20 bg-white rounded border-2 relative overflow-hidden ${strips[selectedStripIndex].layoutId === layout.id ? 'border-[#D75F1E]' : 'border-gray-200'}`}>
                                {layout.slots.map(s => (
                                    <div key={s.id} className="absolute border-[0.5px] border-gray-100 bg-gray-200" style={{ left: s.x * 100 + '%', top: s.y * 100 + '%', width: s.w * 100 + '%', height: s.h * 100 + '%' }} />
                                ))}
                            </div>
                            <span className="text-[8px] font-black text-gray-500">{layout.name}</span>
                        </button>
                    ))}
                </div>
            </div>
        </div>
    );
}
