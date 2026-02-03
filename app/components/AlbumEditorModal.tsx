'use client';

import React, { useState, useEffect, useRef, MouseEvent, TouchEvent } from 'react';
import { Photo, Size, AlbumConfig } from '../types';
import { COLLAGE_LAYOUTS, CollageLayout } from './collage/layouts';
import { calculateImageGeometry } from './collage/collage-logic';
import { renderCollageToCanvas, SlotRenderState } from './collage/collage-render';

interface AlbumEditorModalProps {
    photos: Photo[];
    selectedSize: Size;
    selectedVariantId?: string;
    onVariantChange: (id: string) => void;
    onSave: (finalImages: File[]) => void;
    onClose: () => void;
    onAddMorePhotos: (variantId?: string) => void;
}

interface SlotState {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
}

interface AlbumPageState {
    layoutId: string;
    slots: Record<string, SlotState>;
}

export default function AlbumEditorModal({ photos, selectedSize, selectedVariantId: externalVariantId, onVariantChange, onSave, onClose, onAddMorePhotos }: AlbumEditorModalProps) {
    const config = selectedSize.albumConfig as AlbumConfig;
    const variants = config?.variants || [];
    const [selectedVariantId, setSelectedVariantId] = useState<string>(externalVariantId || variants[0]?.id || '');
    const [showPhotoWarning, setShowPhotoWarning] = useState(false);
    const [pendingVariantId, setPendingVariantId] = useState<string | null>(null);

    const [showExitConfirm, setShowExitConfirm] = useState(false);

    useEffect(() => {
        if (externalVariantId && externalVariantId !== selectedVariantId) {
            setSelectedVariantId(externalVariantId);
        }
    }, [externalVariantId]);

    const activeVariant = variants.find(v => v.id === selectedVariantId) || variants[0];


    const [currentPage, setCurrentPage] = useState(0);
    const [pages, setPages] = useState<AlbumPageState[]>([]);
    const [isGenerating, setIsGenerating] = useState(false);

    const [selectedSlotId, setSelectedSlotId] = useState<string | null>(null);
    const [photoDims, setPhotoDims] = useState<Record<string, { w: number, h: number }>>({});
    const [containerSize, setContainerSize] = useState<{ w: number, h: number } | null>(null);
    const [dragging, setDragging] = useState<{ startX: number; startY: number; initialPan: { x: number; y: number }; slotId: string } | null>(null);

    const containerRef = useRef<HTMLDivElement>(null);
    const wrapperRef = useRef<HTMLDivElement>(null);
    const [wrapperSize, setWrapperSize] = useState<{ w: number, h: number } | null>(null);

    // Measure Wrapper (Available Space)
    useEffect(() => {
        const updateWrapperSize = () => {
            if (wrapperRef.current) {
                const rect = wrapperRef.current.getBoundingClientRect();
                setWrapperSize({ w: rect.width, h: rect.height });
            }
        };
        updateWrapperSize();
        window.addEventListener('resize', updateWrapperSize);
        return () => window.removeEventListener('resize', updateWrapperSize);
    }, []);

    // Initialize pages
    useEffect(() => {
        if (!activeVariant) return;
        const shuffledPhotos = [...photos].sort(() => Math.random() - 0.5);
        const initialPages: AlbumPageState[] = [];
        let photoPointer = 0;

        for (let i = 0; i < activeVariant.pages; i++) {
            const layout = { id: 'full', name: 'Lleno', type: 'grid' as const, slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] } as CollageLayout;

            const pageSlots: Record<string, SlotState> = {};
            layout.slots.forEach(slot => {
                const assignedPhotoId = photoPointer < shuffledPhotos.length ? shuffledPhotos[photoPointer].id.toString() : null;
                if (assignedPhotoId) photoPointer++;
                pageSlots[slot.id] = { photoId: assignedPhotoId, zoom: 1, pan: { x: 0, y: 0 }, rotation: 0 };
            });
            initialPages.push({ layoutId: layout.id, slots: pageSlots });
        }
        setPages(initialPages);
    }, [selectedVariantId]);

    // Container measure
    useEffect(() => {
        const updateSize = () => { if (containerRef.current) { const rect = containerRef.current.getBoundingClientRect(); setContainerSize({ w: rect.width, h: rect.height }); } };
        // Use ResizeObserver for more robust sizing
        const observer = new ResizeObserver(updateSize);
        if (containerRef.current) observer.observe(containerRef.current);

        // Initial call
        updateSize();

        return () => observer.disconnect();
    }, [currentPage, wrapperSize, pages.length]); // Re-observe if REF recreates or page changes

    // Handlers
    const handlePageChange = (delta: number) => {
        const next = currentPage + delta;
        if (next >= 0 && next < (activeVariant?.pages || 0)) {
            setCurrentPage(next);
            setSelectedSlotId(null);
        }
    };

    const handleLayoutChange = (layoutId: string) => {
        const newPages = [...pages];
        const page = { ...newPages[currentPage] };
        page.layoutId = layoutId;
        const layout = (layoutId === 'full')
            ? { id: 'full', slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] } as CollageLayout
            : (COLLAGE_LAYOUTS.find(l => l.id === layoutId) || COLLAGE_LAYOUTS[0]);

        const newSlots: Record<string, SlotState> = {};
        const oldSlotsArray = Object.values(page.slots);
        layout.slots.forEach((slot, idx) => {
            newSlots[slot.id] = oldSlotsArray[idx] || { photoId: null, zoom: 1, pan: { x: 0, y: 0 }, rotation: 0 };
        });
        page.slots = newSlots;
        newPages[currentPage] = page;
        setPages(newPages);
        setSelectedSlotId(null);
    };

    const updateSlot = (slotId: string, updates: Partial<SlotState>) => {
        setPages(prev => prev.map((p, i) => i === currentPage ? { ...p, slots: { ...p.slots, [slotId]: { ...p.slots[slotId], ...updates } } } : p));
    };

    const startDrag = (clientX: number, clientY: number, slotId: string) => {
        if (selectedSlotId !== slotId) setSelectedSlotId(slotId);
        const slotState = pages[currentPage].slots[slotId];
        if (!slotState?.photoId) return;
        setDragging({ startX: clientX, startY: clientY, initialPan: { ...slotState.pan }, slotId });
    };

    const moveDrag = (clientX: number, clientY: number) => {
        if (!dragging || !containerSize) return;
        const layoutId = pages[currentPage].layoutId;
        const layout = (layoutId === 'full') ? { id: 'full', slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] } as CollageLayout : COLLAGE_LAYOUTS.find(l => l.id === layoutId);
        const slot = layout?.slots.find(s => s.id === dragging.slotId);
        const slotState = pages[currentPage].slots[dragging.slotId];
        const pDim = slotState.photoId ? photoDims[slotState.photoId] : null;

        if (slot && pDim) {
            const slotW = slot.w * containerSize.w;
            const slotH = slot.h * containerSize.h;
            const dxPx = clientX - dragging.startX;
            const dyPx = clientY - dragging.startY;
            const testX = dragging.initialPan.x + (dxPx / slotW);
            const testY = dragging.initialPan.y + (dyPx / slotH);
            const geom = calculateImageGeometry(slotW, slotH, pDim.w, pDim.h, slotState.zoom, slotState.rotation, { x: testX, y: testY });
            updateSlot(dragging.slotId, { pan: { x: Math.max(-geom.limits.x, Math.min(geom.limits.x, testX)), y: Math.max(-geom.limits.y, Math.min(geom.limits.y, testY)) } });
        }
    };

    const handleMouseMove = (e: MouseEvent) => { if (dragging) { e.preventDefault(); moveDrag(e.clientX, e.clientY); } };
    const handleTouchMove = (e: TouchEvent) => { if (dragging) { e.preventDefault(); moveDrag(e.touches[0].clientX, e.touches[0].clientY); } };
    const stopDrag = () => setDragging(null);

    const handleSave = async () => {
        setIsGenerating(true);
        try {
            const files: File[] = [];
            const canvas = document.createElement('canvas');
            const DCM_TO_PX = 118; // 300 DPI approx
            const width = selectedSize.width * DCM_TO_PX;
            const height = selectedSize.height * DCM_TO_PX;

            for (let i = 0; i < pages.length; i++) {
                const page = pages[i];
                const layout = (page.layoutId === 'full')
                    ? { id: 'full', name: 'Lleno', type: 'grid' as const, slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] } as CollageLayout
                    : (COLLAGE_LAYOUTS.find(l => l.id === page.layoutId) || COLLAGE_LAYOUTS[0]);

                const renderSlots: Record<string, SlotRenderState> = {};
                Object.entries(page.slots).forEach(([slotId, state]) => {
                    const photo = photos.find(p => p.id.toString() === state.photoId);
                    if (photo) {
                        renderSlots[slotId] = {
                            ...state,
                            previewUrl: photo.preview
                        };
                    }
                });

                await renderCollageToCanvas(canvas, layout, renderSlots, width, height);
                const blob = await new Promise<Blob | null>(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.95));
                if (blob) {
                    files.push(new File([blob], `album_page_${i + 1}.jpg`, { type: 'image/jpeg' }));
                }
            }

            onSave(files);
        } catch (error) {
            console.error("Error saving album:", error);
            alert("Error al guardar el álbum.");
        } finally {
            setIsGenerating(false);
        }
    };

    const handlePhotoSelect = (photoId: string) => {
        if (!selectedSlotId) return;
        updateSlot(selectedSlotId, {
            photoId,
            zoom: 1,
            pan: { x: 0, y: 0 },
            rotation: 0
        });
    };

    const handleImageLoad = (photoId: string, naturalWidth: number, naturalHeight: number) => {
        if (!photoDims[photoId]) {
            setPhotoDims(prev => ({ ...prev, [photoId]: { w: naturalWidth, h: naturalHeight } }));
        }
    };

    const activeSlot = selectedSlotId ? pages[currentPage]?.slots[selectedSlotId] : null;




    // Calculate Canvas Dimensions based on Wrapper
    const getCanvasStyle = () => {
        if (!wrapperSize) return { opacity: 0 }; // Hide until measured

        const padding = 32; // 16px padding on each side
        const availW = wrapperSize.w - padding;
        const availH = wrapperSize.h - padding;
        const aspect = selectedSize.width / selectedSize.height;

        let w = availW;
        let h = w / aspect;

        if (h > availH) {
            h = availH;
            w = h * aspect;
        }

        return {
            width: `${w}px`,
            height: `${h}px`
        };
    };

    return (
        <div
            className="fixed inset-0 bg-[#E8EBF2] z-50 flex flex-col select-none touch-none overflow-hidden"
            onMouseMove={handleMouseMove}
            onMouseUp={stopDrag}
            onTouchMove={handleTouchMove}
            onTouchEnd={stopDrag}
            style={{ touchAction: 'none' }}
        >
            {/* TOP PANEL: PHOTOS */}
            <div className="flex-shrink-0 bg-white shadow-md z-20 flex flex-col h-[20vh] md:h-[18vh]">
                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100">
                    <div className="flex items-center gap-2">
                        <i className="ri-image-line text-[#D75F1E]"></i>
                        <h3 className="font-bold text-gray-800 text-xs uppercase tracking-widest">Tus Fotos</h3>
                    </div>
                    <div className="flex items-center gap-4">
                        <div className="bg-gray-100 px-3 py-1 rounded-full">
                            <span className="text-[10px] font-black text-gray-400">Página {currentPage + 1} de {activeVariant?.pages || 0}</span>
                        </div>
                        <button onClick={() => setShowExitConfirm(true)} className="text-red-500 font-bold text-[10px] px-3 py-1 bg-red-50 rounded-full hover:bg-red-100 transition-colors">SALIR</button>
                    </div>
                </div>
                <div className="flex-1 overflow-x-auto p-3 flex items-center gap-3 custom-scrollbar">
                    {photos.map((photo) => {
                        const isUsed = pages.some(p => Object.values(p.slots).some(s => s.photoId === photo.id.toString()));
                        return (
                            <button
                                key={photo.id}
                                onClick={() => selectedSlotId && handlePhotoSelect(photo.id.toString())}
                                className={`h-full aspect-square rounded-xl overflow-hidden relative group border-2 transition-all flex-shrink-0 ${isUsed ? 'border-gray-200 opacity-40 grayscale' :
                                    selectedSlotId ? 'border-[#D75F1E] shadow-lg scale-95' : 'border-transparent'
                                    }`}
                            >
                                <img src={photo.preview} className="w-full h-full object-cover" />
                                {isUsed && (
                                    <div className="absolute inset-0 flex items-center justify-center">
                                        <i className="ri-check-line text-white text-xl font-bold drop-shadow-md"></i>
                                    </div>
                                )}
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* CENTER PANEL: CANVAS */}
            <div
                ref={wrapperRef}
                className="flex-1 flex items-center justify-center p-4 md:p-6 bg-[#F3F4F6] relative overflow-hidden group/canvas min-h-0"
            >
                {/* Navigation Arrows */}
                <button
                    onClick={() => handlePageChange(-1)}
                    disabled={currentPage === 0}
                    className={`absolute left-2 md:left-8 w-10 h-10 md:w-14 md:h-14 rounded-full bg-white shadow-2xl flex items-center justify-center z-40 transition-all duration-300 ${currentPage === 0 ? 'opacity-0 -translate-x-10 pointer-events-none' : 'hover:scale-110 active:scale-95 text-[#D75F1E]'
                        }`}
                >
                    <i className="ri-arrow-left-s-line text-2xl md:text-4xl"></i>
                </button>

                <div
                    ref={containerRef}
                    className="bg-white shadow-[0_30px_70px_-15px_rgba(0,0,0,0.3)] relative transition-all duration-500 transform origin-center"
                    style={getCanvasStyle()}
                >
                    {pages[currentPage] ? (() => {
                        const layoutId = pages[currentPage].layoutId;
                        const layout = (layoutId === 'full')
                            ? { id: 'full', slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }] } as CollageLayout
                            : (COLLAGE_LAYOUTS.find(l => l.id === layoutId) || COLLAGE_LAYOUTS[0]);

                        return layout.slots.map(slot => {
                            const state = pages[currentPage].slots[slot.id];
                            if (!state) return null;

                            const isActive = selectedSlotId === slot.id;
                            const photo = state.photoId ? photos.find(p => p.id.toString() === state.photoId) : null;
                            const pDim = state.photoId ? photoDims[state.photoId] : null;

                            let imgStyle: React.CSSProperties = {
                                position: 'absolute',
                                left: '50%',
                                top: '50%',
                                transform: 'translate(-50%, -50%)',
                                maxWidth: 'none',
                                maxHeight: 'none',
                            };

                            if (photo && pDim && containerSize) {
                                const geom = calculateImageGeometry(
                                    slot.w * containerSize.w,
                                    slot.h * containerSize.h,
                                    pDim.w,
                                    pDim.h,
                                    state.zoom,
                                    state.rotation,
                                    state.pan
                                );

                                imgStyle.transform = `translate(-50%, -50%) translate(${geom.contentRect.x}px, ${geom.contentRect.y}px) rotate(${state.rotation}deg)`;
                                imgStyle.width = `${geom.contentRect.w + 0.5}px`;
                                imgStyle.height = `${geom.contentRect.h + 0.5}px`;
                            } else {
                                imgStyle.width = '100%'; imgStyle.height = '100%'; imgStyle.objectFit = 'cover';
                            }

                            return (
                                <div
                                    key={slot.id}
                                    onMouseDown={(e) => startDrag(e.clientX, e.clientY, slot.id)}
                                    onTouchStart={(e) => startDrag(e.touches[0].clientX, e.touches[0].clientY, slot.id)}
                                    onClick={() => setSelectedSlotId(slot.id)}
                                    className={`absolute overflow-hidden group transition-all duration-300 cursor-grab active:cursor-grabbing bg-gray-50 ${isActive ? 'z-20 ring-4 ring-[#D75F1E] ring-inset' : 'hover:bg-gray-100'
                                        }`}
                                    style={{
                                        left: (slot.x * 100) + '%',
                                        top: (slot.y * 100) + '%',
                                        width: (slot.w * 100) + '%',
                                        height: (slot.h * 100) + '%',
                                    }}
                                >
                                    {photo ? (
                                        <>
                                            <img
                                                src={photo.preview}
                                                draggable={false}
                                                className="absolute max-w-none select-none pointer-events-none"
                                                onLoad={(e) => handleImageLoad(photo.id.toString(), e.currentTarget.naturalWidth, e.currentTarget.naturalHeight)}
                                                style={imgStyle}
                                            />
                                            {isActive && (
                                                <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
                                                    <div className="bg-black/20 p-2 rounded-full backdrop-blur-sm opacity-0 group-hover:opacity-100 transition-opacity">
                                                        <i className="ri-hand-line text-white text-2xl"></i>
                                                    </div>
                                                </div>
                                            )}
                                        </>
                                    ) : (
                                        <div className="w-full h-full flex flex-col items-center justify-center text-gray-300 gap-2">
                                            <i className="ri-add-circle-line text-4xl"></i>
                                            <span className="text-[10px] font-black uppercase tracking-widest">Añadir Foto</span>
                                        </div>
                                    )}
                                </div>
                            );
                        });
                    })() : (
                        <div className="absolute inset-0 flex items-center justify-center bg-gray-50 animate-pulse">
                            <span className="text-[10px] font-black text-gray-300 uppercase tracking-widest">Iniciando Editor...</span>
                        </div>
                    )}
                </div>

                <button
                    onClick={() => handlePageChange(1)}
                    disabled={currentPage === (activeVariant?.pages || 0) - 1}
                    className={`absolute right-2 md:right-8 w-10 h-10 md:w-14 md:h-14 rounded-full bg-white shadow-2xl flex items-center justify-center z-40 transition-all duration-300 ${currentPage === (activeVariant?.pages || 0) - 1 ? 'opacity-0 translate-x-10 pointer-events-none' : 'hover:scale-110 active:scale-95 text-[#D75F1E]'
                        }`}
                >
                    <i className="ri-arrow-right-s-line text-2xl md:text-4xl"></i>
                </button>
            </div>

            {/* BOTTOM PANEL: TOOLS & LAYOUTS */}
            <div className="flex-shrink-0 bg-white shadow-[0_-10px_40px_rgba(0,0,0,0.1)] z-30 flex flex-col h-auto shrink-0 relative">

                {/* 1. Tool Strip (Zoom, Rotate, Delete) - Always visible */}
                <div className="flex-shrink-0 h-10 md:h-12 bg-gray-900 flex items-center justify-between px-4 md:px-6 text-white overflow-x-auto custom-scrollbar gap-4">
                    {activeSlot && activeSlot.photoId ? (
                        <div className="flex items-center gap-4 md:gap-8 flex-shrink-0">
                            <div className="flex items-center gap-2 md:gap-3">
                                <i className="ri-zoom-in-line text-gray-500"></i>
                                <input
                                    type="range" min="1" max="5" step="0.1"
                                    value={activeSlot.zoom}
                                    onChange={(e) => updateSlot(selectedSlotId!, { zoom: parseFloat(e.target.value) })}
                                    className="w-20 md:w-32 accent-[#D75F1E] h-1.5 bg-gray-700 rounded-lg appearance-none cursor-pointer"
                                />
                            </div>
                            <div className="h-6 w-px bg-gray-700 hidden md:block" />
                            <button
                                onClick={() => updateSlot(selectedSlotId!, { rotation: (activeSlot.rotation + 90) % 360 })}
                                className="flex items-center gap-2 hover:text-[#D75F1E] transition-colors text-xs md:text-sm font-bold whitespace-nowrap"
                            >
                                <i className="ri-refresh-line"></i> <span className="hidden sm:inline">Rotar</span>
                            </button>
                            <button
                                onClick={() => updateSlot(selectedSlotId!, { photoId: null })}
                                className="flex items-center gap-2 hover:text-red-400 transition-colors text-xs md:text-sm font-bold whitespace-nowrap"
                            >
                                <i className="ri-delete-bin-line"></i> <span className="hidden sm:inline">Quitar</span>
                            </button>
                        </div>
                    ) : (
                        <div className="flex items-center gap-2 text-gray-500 italic text-[10px] md:text-sm whitespace-nowrap">
                            <i className="ri-information-line"></i>
                            <span>Selecciona una foto para editar</span>
                        </div>
                    )}

                    <button
                        onClick={handleSave}
                        disabled={isGenerating}
                        className="bg-brand-500 text-white px-4 md:px-8 py-1.5 md:py-2 rounded-full font-black shadow-lg flex items-center gap-2 hover:scale-105 active:scale-95 transition-all text-[10px] md:text-xs uppercase tracking-widest disabled:opacity-50 flex-shrink-0 ml-auto"
                    >
                        {isGenerating ? '...' : 'FINALIZAR'} <i className="ri-arrow-right-line"></i>
                    </button>
                </div>

                {/* 2. Info & Variant Stats (Fixed Row) */}
                <div className="flex items-center justify-between px-4 py-2 border-b border-gray-100 bg-gray-50/50">
                    <div className="flex items-center gap-4">
                        {/* Variant Selector */}
                        <div className="flex items-center gap-2">
                            <i className="ri-book-open-line text-[#D75F1E]"></i>
                            <select
                                value={selectedVariantId}
                                onChange={(e) => {
                                    const nextId = e.target.value;
                                    const nextVariant = variants.find(v => v.id === nextId);
                                    if (nextVariant && nextVariant.pages > photos.length) {
                                        setPendingVariantId(nextId);
                                        setShowPhotoWarning(true);
                                    } else {
                                        setSelectedVariantId(nextId);
                                        onVariantChange(nextId);
                                        setCurrentPage(0);
                                    }
                                }}
                                className="text-xs font-bold bg-transparent border-none outline-none focus:ring-0 text-gray-800 cursor-pointer pr-8"
                            >
                                {variants.filter(v => v.visible !== false).map(v => (
                                    <option key={v.id} value={v.id}>
                                        {v.name} ({v.pages} págs)
                                    </option>
                                ))}
                            </select>
                        </div>

                        {/* Price */}
                        <div className="flex items-baseline gap-1 border-l border-gray-200 pl-4">
                            <span className="text-sm font-black text-[#2D3A52]">${activeVariant?.price || selectedSize.price}</span>
                        </div>
                    </div>
                    <span className="text-[10px] text-gray-400 font-bold hidden sm:block">DISEÑOS DE PÁGINA:</span>
                </div>


                {/* 3. Layout Selector (Carousel) */}
                <div className="flex-1 overflow-x-auto p-3 flex items-center gap-3 custom-scrollbar bg-white h-24 md:h-28">
                    {/* Full Layout Option */}
                    <button
                        onClick={() => handleLayoutChange('full')}
                        className={`flex-shrink-0 flex flex-col items-center gap-1 group w-16 md:w-20 transition-all ${pages[currentPage]?.layoutId === 'full' ? 'opacity-100' : 'opacity-40 hover:opacity-100'}`}
                    >
                        <div className={`w-full aspect-[4/3] bg-gray-100 rounded-lg border-2 relative overflow-hidden transition-all ${pages[currentPage]?.layoutId === 'full' ? 'ring-2 ring-[#D75F1E]/20 border-[#D75F1E] bg-white' : 'border-gray-200'}`}>
                            <div className="absolute inset-0 bg-gray-300 border border-white m-1 rounded-sm"></div>
                        </div>
                        <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest ${pages[currentPage]?.layoutId === 'full' ? 'text-[#D75F1E]' : 'text-gray-400'}`}>Lleno</span>
                    </button>

                    {/* Dynamic Layouts */}
                    {COLLAGE_LAYOUTS.map(layout => {
                        const isSelected = pages[currentPage]?.layoutId === layout.id;
                        return (
                            <button
                                key={layout.id}
                                onClick={() => handleLayoutChange(layout.id)}
                                className={`flex-shrink-0 flex flex-col items-center gap-1 group w-16 md:w-20 transition-all ${isSelected ? 'opacity-100' : 'opacity-40 hover:opacity-100'}`}
                            >
                                <div className={`w-full aspect-[4/3] bg-gray-100 rounded-lg border-2 relative overflow-hidden transition-all ${isSelected ? 'ring-2 ring-[#D75F1E]/20 border-[#D75F1E] bg-white' : 'border-gray-200'}`}>
                                    {layout.slots.map(s => (
                                        <div
                                            key={s.id}
                                            className={`absolute border-[0.5px] rounded-sm bg-gray-400 transition-colors ${isSelected ? 'bg-brand-500 border-white/50' : 'border-white'}`}
                                            style={{ left: s.x * 100 + '%', top: s.y * 100 + '%', width: s.w * 100 + '%', height: s.h * 100 + '%' }}
                                        />
                                    ))}
                                </div>
                                <span className={`text-[8px] md:text-[9px] font-black uppercase tracking-widest truncate max-w-full px-1 ${isSelected ? 'text-[#D75F1E]' : 'text-gray-400'}`}>
                                    {layout.name}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* Photo Requirement Warning Modal */}
            {showPhotoWarning && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl max-w-md w-full overflow-hidden transform transition-all scale-100">
                        <div className="bg-brand-500 p-6 text-white text-center">
                            <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-white/30">
                                <i className="ri-image-add-line text-3xl"></i>
                            </div>
                            <h3 className="text-xl font-black uppercase tracking-wider">¡Faltan Fotos!</h3>
                        </div>
                        <div className="p-8 text-center">
                            <p className="text-[#2D3A52] font-medium leading-relaxed mb-8">
                                La variante seleccionada requiere al menos <span className="font-black text-brand-500">{variants.find(v => v.id === pendingVariantId)?.pages} fotos</span> (1 por página).
                                <br />
                                Actualmente solo tienes <span className="font-bold underline">{photos.length} fotos</span>.
                            </p>
                            <div className="flex flex-col gap-3">
                                <button
                                    onClick={() => onAddMorePhotos(pendingVariantId || undefined)}
                                    className="w-full bg-brand-500 text-white py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all"
                                >
                                    Agregar más fotografías
                                </button>
                                <button
                                    onClick={() => {
                                        setShowPhotoWarning(false);
                                        setPendingVariantId(null);
                                    }}
                                    className="w-full bg-gray-100 text-gray-500 py-4 rounded-2xl font-black uppercase tracking-widest hover:bg-gray-200 transition-colors"
                                >
                                    Cancelar cambio
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
            {/* Exit Confirmation Modal */}
            {showExitConfirm && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[100] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden transform transition-all scale-100 p-6 text-center">
                        <div className="w-16 h-16 bg-red-50 rounded-full flex items-center justify-center mx-auto mb-4">
                            <i className="ri-door-open-line text-3xl text-red-500"></i>
                        </div>
                        <h3 className="text-xl font-black text-[#2D3A52] mb-2">¿Quieres salir?</h3>
                        <p className="text-gray-500 text-sm mb-8 leading-relaxed">
                            Si sales ahora, perderás todo el progreso y los cambios realizados en tu álbum.
                        </p>
                        <div className="flex gap-3">
                            <button
                                onClick={() => setShowExitConfirm(false)}
                                className="flex-1 py-3 bg-gray-100 text-gray-600 rounded-xl font-bold text-sm hover:bg-gray-200 transition-colors"
                            >
                                CANCELAR
                            </button>
                            <button
                                onClick={onClose}
                                className="flex-1 py-3 bg-red-500 text-white rounded-xl font-bold text-sm hover:bg-red-600 shadow-lg hover:shadow-red-500/30 transition-all"
                            >
                                SALIR
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
