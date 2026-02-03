import React, { useState, useRef, useEffect, MouseEvent, TouchEvent } from 'react';
import { Photo, Size } from '../types';
import { COLLAGE_LAYOUTS, CollageLayout, LayoutSlot } from './collage/layouts';
import { calculateImageGeometry } from './collage/collage-logic';
import { renderCollageToCanvas } from './collage/collage-render';
import ConfirmModal from './ConfirmModal';

interface CollageEditorModalProps {
    photos: Photo[];
    selectedSize: Size;
    onSave: (finalImages: File | File[]) => void;
    onClose: () => void;
}

type SlotState = {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
    // Cache for image dimensions to support strict limits
    imgDim?: { w: number, h: number };
};

export default function CollageEditorModal({ photos, selectedSize, onSave, onClose }: CollageEditorModalProps) {
    const isPairProduct = selectedSize.id === 'kiosco_collage'; // Or other pair logic
    const [canvasIndex, setCanvasIndex] = useState(0);
    const [showExitConfirm, setShowExitConfirm] = useState(false);
    const [layouts] = useState<CollageLayout[]>(COLLAGE_LAYOUTS);

    // Dual State Management
    // We init 2 states if it's a pair, else 1
    const [canvases, setCanvases] = useState<{
        layout: CollageLayout;
        slots: Record<string, SlotState>;
        selectedSlotId: string | null;
    }[]>([
        { layout: COLLAGE_LAYOUTS[4], slots: {}, selectedSlotId: null }
    ]);

    // Initialize based on product type
    useEffect(() => {
        const initialCanvases = [];
        const count = isPairProduct ? 2 : 1;

        for (let i = 0; i < count; i++) {
            initialCanvases.push({
                layout: COLLAGE_LAYOUTS[4],
                slots: {},
                selectedSlotId: null
            });
        }

        // Pre-fill slots with photos if available
        // Distribute photos: 0,1 -> Canvas 0; 2,3 -> Canvas 1, etc.
        // Simple logic: Fill linearly.
        let photoIdx = 0;
        initialCanvases.forEach(canvas => {
            const initialSlots: Record<string, SlotState> = {};
            canvas.layout.slots.forEach((slot) => {
                initialSlots[slot.id] = {
                    photoId: photos[photoIdx] ? photos[photoIdx].id.toString() : null,
                    zoom: 1,
                    pan: { x: 0, y: 0 },
                    rotation: 0
                };
                if (photos[photoIdx]) photoIdx++;
            });
            canvas.slots = initialSlots;
        });

        setCanvases(initialCanvases);
    }, [isPairProduct]); // Only run on mount/mode determination

    // Current State Helpers
    const currentCanvas = canvases[canvasIndex] || canvases[0];
    const activeLayout = currentCanvas.layout;
    const slots = currentCanvas.slots;
    const selectedSlotId = currentCanvas.selectedSlotId;
    const activeState = selectedSlotId ? slots[selectedSlotId] : null;

    // State updaters need to target specific canvas
    const updateCurrentCanvas = (updates: Partial<typeof currentCanvas>) => {
        setCanvases(prev => {
            const newCanvases = [...prev];
            newCanvases[canvasIndex] = { ...newCanvases[canvasIndex], ...updates };
            return newCanvases;
        });
    };

    const setActiveLayout = (layout: CollageLayout) => {
        // When changing layout, try to map existing photos to new slots?
        // For simplicity, reset slots or keep existing photoIds if IDs match (unlikely)
        // Let's just re-init slots for new layout using current photos in that canvas?
        // Or just clear? Better to try to keep.
        // Simple mapping: Get all used photoIds, re-fill.
        const usedPhotoIds = Object.values(currentCanvas.slots).map(s => s.photoId).filter(Boolean);

        const newSlots: Record<string, SlotState> = {};
        layout.slots.forEach((slot, idx) => {
            newSlots[slot.id] = {
                photoId: usedPhotoIds[idx] || null,
                zoom: 1,
                pan: { x: 0, y: 0 },
                rotation: 0
            };
        });

        updateCurrentCanvas({ layout, slots: newSlots, selectedSlotId: null });
    };

    const setSlots = (newSlots: Record<string, SlotState> | ((prev: Record<string, SlotState>) => Record<string, SlotState>)) => {
        // Handle functional update
        const nextSlots = typeof newSlots === 'function' ? newSlots(currentCanvas.slots) : newSlots;
        updateCurrentCanvas({ slots: nextSlots });
    };

    const setSelectedSlotId = (id: string | null) => {
        updateCurrentCanvas({ selectedSlotId: id });
    };

    const [isGenerating, setIsGenerating] = useState(false);

    // Dragging Logic
    const [dragging, setDragging] = useState<{ startX: number; startY: number; initialPan: { x: number; y: number } } | null>(null);

    // Refs for calculating precise pan limits
    const slotRefs = useRef<Record<string, HTMLDivElement | null>>({});

    // Persistent cache for photo dimensions to survive layout changes
    const [photoDims, setPhotoDims] = useState<Record<string, { w: number, h: number }>>({});
    const [containerSize, setContainerSize] = useState<{ w: number, h: number } | null>(null);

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

    // Initial Assignment
    useEffect(() => {
        const initialSlots: Record<string, SlotState> = {};
        activeLayout.slots.forEach((slot, index) => {
            initialSlots[slot.id] = {
                photoId: photos[index] ? photos[index].id.toString() : null,
                zoom: 1,
                pan: { x: 0, y: 0 },
                rotation: 0
            };
        });
        setSlots(initialSlots);
        setSelectedSlotId(null);
    }, [activeLayout]);

    // --- Actions ---

    const handleSlotClick = (slotId: string) => {
        setSelectedSlotId(slotId);
    };

    const handlePhotoSelect = (photoId: string) => {
        if (!selectedSlotId) return;
        setSlots(prev => ({
            ...prev,
            [selectedSlotId]: {
                ...prev[selectedSlotId],
                photoId: photoId,
                zoom: 1,
                pan: { x: 0, y: 0 },
                rotation: 0
            }
        }));
    };

    const updateSlot = (updates: Partial<SlotState>) => {
        if (!selectedSlotId) return;
        setSlots(prev => ({
            ...prev,
            [selectedSlotId]: { ...prev[selectedSlotId], ...updates }
        }));
    };

    // --- Layout & Image Geometry Helper ---

    const handleImageLoad = (photoId: string, naturalWidth: number, naturalHeight: number) => {
        // Optimize: Only update if missing to avoid re-renders
        if (!photoDims[photoId]) {
            setPhotoDims(prev => ({
                ...prev,
                [photoId]: { w: naturalWidth, h: naturalHeight }
            }));
        }
    };

    // Generate High-Res Previews for Editor View
    const [highResPreviews, setHighResPreviews] = useState<Record<string, string>>({});

    useEffect(() => {
        const urls: Record<string, string> = {};
        photos.forEach(p => {
            if (p.file) {
                urls[p.id] = URL.createObjectURL(p.file);
            }
        });
        setHighResPreviews(urls);

        return () => {
            Object.values(urls).forEach(url => URL.revokeObjectURL(url));
        };
    }, [photos]);

    const getPhotoPreview = (photo: Photo) => {
        return highResPreviews[photo.id] || photo.preview;
    };

    // --- Interaction (Mouse & Touch) ---
    // Panoramic Logic
    const isPanoramic = (selectedSize.width / selectedSize.height) > 1.8;

    const startDrag = (clientX: number, clientY: number, slotId: string) => {
        if (selectedSlotId !== slotId) setSelectedSlotId(slotId);
        const slotState = slots[slotId];
        if (!slotState.photoId) return;

        setDragging({
            startX: clientX,
            startY: clientY,
            initialPan: { ...slotState.pan }
        });
    };

    const handleMouseDown = (e: MouseEvent, slotId: string) => startDrag(e.clientX, e.clientY, slotId);
    const handleTouchStart = (e: TouchEvent, slotId: string) => startDrag(e.touches[0].clientX, e.touches[0].clientY, slotId);

    const moveDrag = (clientX: number, clientY: number) => {
        if (!dragging || !selectedSlotId || !containerSize) return;

        const slotState = slots[selectedSlotId];
        const pDim = slotState.photoId ? photoDims[slotState.photoId] : null;
        const layout = activeLayout;
        const slot = layout.slots.find(s => s.id === selectedSlotId);

        if (slot && pDim) {
            const slotW = slot.w * containerSize.w;
            const slotH = slot.h * containerSize.h;

            const dxPx = clientX - dragging.startX;
            const dyPx = clientY - dragging.startY;

            let dNormX = 0;
            let dNormY = 0;

            if (isPanoramic) {
                // slotRect.width is visual height (container size)
                // Logical SlotW = slot.h * containerSize.h (visual height)
                // Logical SlotH = slot.w * containerSize.w (visual width)
                const logicalSlotW = slot.h * containerSize.h;
                const logicalSlotH = slot.w * containerSize.w;
                dNormX = dyPx / logicalSlotH;
                dNormY = -dxPx / logicalSlotW;
            } else {
                dNormX = dxPx / slotW;
                dNormY = dyPx / slotH;
            }

            const testX = dragging.initialPan.x + dNormX;
            const testY = dragging.initialPan.y + dNormY;

            const logicalSlotW = isPanoramic ? slot.h * containerSize.h : slot.w * containerSize.w;
            const logicalSlotH = isPanoramic ? slot.w * containerSize.w : slot.h * containerSize.h;

            const geom = calculateImageGeometry(
                logicalSlotW,
                logicalSlotH,
                pDim.w,
                pDim.h,
                slotState.zoom,
                slotState.rotation,
                { x: testX, y: testY }
            );

            const limitX = geom.limits.x;
            const limitY = geom.limits.y;

            const finalX = Math.max(-limitX, Math.min(limitX, testX));
            const finalY = Math.max(-limitY, Math.min(limitY, testY));

            updateSlot({ pan: { x: finalX, y: finalY } });
        }
    };

    const handleMouseMove = (e: MouseEvent) => {
        if (dragging) {
            e.preventDefault();
            moveDrag(e.clientX, e.clientY);
        }
    };

    const handleTouchMove = (e: TouchEvent) => {
        if (dragging) {
            // Prevent scrolling/refresh while dragging
            e.preventDefault();
            moveDrag(e.touches[0].clientX, e.touches[0].clientY);
        }
    };

    const stopDrag = () => setDragging(null);


    // --- High Res Export ---
    // --- High Res Export ---
    const generateFinalImage = async () => {
        setIsGenerating(true);
        const DCM_TO_PX = 118; // 300 DPI
        const width = selectedSize.width * DCM_TO_PX;
        const height = selectedSize.height * DCM_TO_PX;

        const generatedFiles: File[] = [];

        try {
            for (let i = 0; i < canvases.length; i++) {
                const canvasState = canvases[i];
                const canvasElement = document.createElement('canvas');

                // Prepare Render State
                const renderSlots: Record<string, any> = {};
                Object.entries(canvasState.slots).forEach(([key, state]) => {
                    if (state.photoId) {
                        const photo = photos.find(p => p.id.toString() === state.photoId);
                        if (photo) {
                            // PRIORITIZE FULL QUALITY FILE
                            // Create a temporary object URL from the file if available
                            const renderUrl = photo.file ? URL.createObjectURL(photo.file) : photo.preview;

                            renderSlots[key] = {
                                ...state,
                                previewUrl: renderUrl
                            };
                        }
                    }
                });

                // Use Mirror Engine
                await renderCollageToCanvas(canvasElement, canvasState.layout, renderSlots, width, height);

                const blob = await new Promise<Blob | null>(resolve => canvasElement.toBlob(resolve, 'image/jpeg', 0.95));
                if (blob) {
                    generatedFiles.push(new File([blob], `collage_${i + 1}_${Date.now()}.jpg`, { type: 'image/jpeg' }));
                }
            }

            // @ts-ignore - Assuming onSave handles File[] now
            onSave(generatedFiles);

        } catch (e) {
            console.error("Error generating collages", e);
            alert("Error generando los archivos.");
        } finally {
            setIsGenerating(false);
        }
    };



    return (
        <div
            className="fixed inset-0 bg-[#E8EBF2] z-50 flex flex-col select-none touch-none"
            onMouseMove={handleMouseMove}
            onMouseUp={stopDrag}
            onTouchMove={handleTouchMove}
            onTouchEnd={stopDrag}
            style={{ touchAction: 'none' }}
        >
            {/* TOP PANEL (20%): PHOTOS */}
            <div className="h-[20%] bg-white shadow-md z-20 flex flex-col">
                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <i className="ri-image-line text-[#D75F1E]"></i>
                        <h3 className="font-bold text-gray-800 text-sm">Tus Fotos</h3>
                    </div>
                    <div className="flex items-center gap-4">
                        {/* Canvas Navigation for Pairs */}
                        {canvases.length > 1 && (
                            <div className="flex items-center bg-gray-100 rounded-full p-1">
                                <button
                                    onClick={() => setCanvasIndex(prev => Math.max(0, prev - 1))}
                                    disabled={canvasIndex === 0}
                                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white disabled:opacity-30 transition-colors"
                                >
                                    <i className="ri-arrow-left-s-line"></i>
                                </button>
                                <span className="text-xs font-bold text-gray-600 px-3">
                                    Lienzo {canvasIndex + 1} / {canvases.length}
                                </span>
                                <button
                                    onClick={() => setCanvasIndex(prev => Math.min(canvases.length - 1, prev + 1))}
                                    disabled={canvasIndex === canvases.length - 1}
                                    className="w-8 h-8 flex items-center justify-center rounded-full hover:bg-white disabled:opacity-30 transition-colors"
                                >
                                    <i className="ri-arrow-right-s-line"></i>
                                </button>
                            </div>
                        )}
                        <button onClick={() => setShowExitConfirm(true)} className="text-red-500 font-bold text-xs px-3 py-1 bg-red-50 rounded-full">SALIR</button>
                    </div>
                </div>
                <div className="flex-1 overflow-x-auto p-3 flex items-center gap-3 custom-scrollbar">
                    {photos.map((photo) => {
                        const isUsed = Object.values(slots).some(s => s.photoId === photo.id.toString());
                        return (
                            <button
                                key={photo.id}
                                onClick={() => {
                                    if (selectedSlotId) {
                                        handlePhotoSelect(photo.id.toString());
                                    }
                                }}
                                className={`h-full aspect-square rounded-xl overflow-hidden relative group border-2 transition-all flex-shrink-0 ${isUsed ? 'border-gray-200 opacity-60' : selectedSlotId ? 'border-[#D75F1E] shadow-lg scale-95' : 'border-transparent'
                                    }`}
                            >
                                <img src={photo.preview} className="w-full h-full object-cover" />
                                {isUsed && (
                                    <div className="absolute top-1 right-1 bg-green-500 rounded-full w-5 h-5 flex items-center justify-center border border-white">
                                        <i className="ri-check-line text-white text-xs font-bold"></i>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* CENTER PANEL (60%): CANVAS */}
            <div className="h-[60%] flex items-center justify-center p-6 bg-[#F3F4F6] relative overflow-hidden">
                <div
                    ref={containerRef}
                    className="bg-white shadow-[0_20px_60px_-15px_rgba(0,0,0,0.3)] relative transition-all duration-300 transform origin-center"
                    style={{
                        aspectRatio: `${selectedSize.width} / ${selectedSize.height}`,
                        height: isPanoramic ? 'auto' : '100%',
                        width: isPanoramic ? '60vh' : 'auto', // Empirical fix for rotation sizing
                        maxHeight: '100%',
                        maxWidth: '100%',
                        transform: isPanoramic ? 'rotate(90deg)' : 'none',
                    }}
                >
                    {activeLayout.slots.map(slot => {
                        const state = slots[slot.id];
                        // Safety check: if layout changed but effects haven't run to init slots, skip.
                        if (!state) return null;

                        const isActive = selectedSlotId === slot.id;
                        const photo = state?.photoId ? photos.find(p => p.id.toString() === state.photoId) : null;
                        const slotEl = slotRefs.current[slot.id];

                        // Calculate Strict Dimensions for CSS
                        let imgStyle: React.CSSProperties = {
                            position: 'absolute',
                            left: '50%',
                            top: '50%',
                            transform: 'translate(-50%, -50%)', // Initial Center
                            maxWidth: 'none',
                            maxHeight: 'none',
                        };

                        const pDim = state.photoId ? photoDims[state.photoId] : null;

                        if (photo && pDim && containerSize) {
                            const logicalSlotW = isPanoramic ? slot.h * containerSize.h : slot.w * containerSize.w;
                            const logicalSlotH = isPanoramic ? slot.w * containerSize.w : slot.h * containerSize.h;

                            const geom = calculateImageGeometry(
                                logicalSlotW,
                                logicalSlotH,
                                pDim.w,
                                pDim.h,
                                state.zoom,
                                state.rotation,
                                state.pan
                            );

                            imgStyle.transform = `translate(-50%, -50%) translate(${geom.contentRect.x}px, ${geom.contentRect.y}px) rotate(${state.rotation}deg)`;

                            // Use calculated dimensions directly (logic handles swap)
                            imgStyle.width = `${geom.contentRect.w + 0.5}px`;
                            imgStyle.height = `${geom.contentRect.h + 0.5}px`;

                            imgStyle.objectFit = undefined;
                        } else {
                            imgStyle.width = '100%'; imgStyle.height = '100%'; imgStyle.objectFit = 'cover';
                        }

                        return (
                            <div
                                id={`slot-${slot.id}`}
                                ref={el => { slotRefs.current[slot.id] = el; }}
                                key={slot.id}
                                onMouseDown={(e) => handleMouseDown(e, slot.id)}
                                onTouchStart={(e) => handleTouchStart(e, slot.id)}
                                onMouseUp={() => handleSlotClick(slot.id)}
                                className={`absolute overflow-hidden group transition-all duration-200 cursor-grab active:cursor-grabbing ${isActive ? 'z-10 bg-gray-50' : 'hover:bg-gray-50'
                                    }`}
                                style={{
                                    left: (slot.x * 100) + '%',
                                    top: (slot.y * 100) + '%',
                                    width: (slot.w * 100) + '%',
                                    height: (slot.h * 100) + '%',
                                    border: isActive ? '3px solid #D75F1E' : '2px solid white',
                                    zIndex: isActive ? 20 : 1,
                                    backgroundColor: '#fff'
                                }}
                            >
                                {photo ? (
                                    <>
                                        <img
                                            src={getPhotoPreview(photo)}
                                            draggable={false}
                                            className="absolute max-w-none select-none pointer-events-none"
                                            onLoad={(e) => handleImageLoad(photo.id.toString(), e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                                            style={imgStyle}
                                        />
                                        {isActive && (
                                            <div className="absolute top-2 right-2 bg-black/50 text-white p-1 rounded-full pointer-events-none animate-pulse">
                                                <i className="ri-hand-line"></i>
                                            </div>
                                        )}
                                    </>
                                ) : (
                                    <div className="w-full h-full flex flex-col items-center justify-center bg-gray-100 text-gray-300">
                                        <i className="ri-add-circle-line text-4xl mb-2"></i>
                                        <span className="text-xs font-bold uppercase tracking-widest text-gray-400">Foto</span>
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>

            {/* BOTTOM PANEL (20%): TOOLS & LAYOUTS */}
            <div className="h-[20%] bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.1)] z-30 flex flex-col">
                {/* Tool Strip */}
                <div className="h-12 bg-gray-800 flex items-center justify-between px-6 text-white">
                    {activeState && activeState.photoId ? (
                        <div className="flex items-center gap-6">
                            <div className="flex items-center gap-3">
                                <i className="ri-zoom-in-line text-gray-400"></i>
                                <input
                                    type="range" min="1" max="5" step="0.1"
                                    value={activeState.zoom}
                                    onChange={(e) => updateSlot({ zoom: parseFloat(e.target.value) })}
                                    className="w-32 accent-[#D75F1E] h-1.5 bg-gray-600 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                            <button onClick={() => updateSlot({ rotation: (activeState.rotation + 90) % 360 })} className="h-8 w-8 rounded bg-gray-700 hover:bg-gray-600 flex items-center justify-center">
                                <i className="ri-refresh-line"></i>
                            </button>
                        </div>
                    ) : (
                        <span className="text-gray-400 text-sm italic">Selecciona una foto para editar</span>
                    )}

                    <button
                        onClick={generateFinalImage}
                        disabled={isGenerating}
                        className="bg-[#D75F1E] text-white px-6 py-1.5 rounded-full font-bold shadow-lg flex items-center gap-2 hover:scale-105 transition-transform"
                    >
                        {isGenerating ? '...' : 'FINALIZAR'} <i className="ri-arrow-right-line"></i>
                    </button>
                </div>

                {/* Layouts Strip */}
                <div className="flex-1 overflow-x-auto p-2 flex items-center gap-4 custom-scrollbar bg-white">
                    {layouts.map(layout => (
                        <button
                            key={layout.id}
                            onClick={() => setActiveLayout(layout)}
                            className={`flex-shrink-0 flex flex-col items-center gap-2 group w-20 ${activeLayout.id === layout.id ? 'opacity-100' : 'opacity-40 hover:opacity-100'}`}
                        >
                            <div className={`w-full aspect-[3/2] bg-gray-100 rounded border border-gray-300 relative overflow-hidden ${activeLayout.id === layout.id ? 'ring-2 ring-[#D75F1E] border-[#D75F1E]' : ''}`}>
                                {layout.slots.map(s => (
                                    <div key={s.id} className="absolute border-[0.5px] border-white bg-[#555]" style={{ left: s.x * 100 + '%', top: s.y * 100 + '%', width: s.w * 100 + '%', height: s.h * 100 + '%' }} />
                                ))}
                            </div>
                            <span className="text-[9px] font-bold uppercase tracking-tighter text-gray-600 text-center leading-tight h-6 overflow-hidden">{layout.name}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Exit Confirmation Modal */}
            <ConfirmModal
                isOpen={showExitConfirm}
                title="¿Salir del editor?"
                message="Si sales ahora, perderás todos los cambios realizados."
                confirmText="Salir sin guardar"
                cancelText="Continuar editando"
                onConfirm={onClose}
                onCancel={() => setShowExitConfirm(false)}
                isDangerous={true}
            />
        </div >
    );
}
