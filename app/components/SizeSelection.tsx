"use client";

import { useState, useEffect, useRef } from 'react';
import { Size } from '../types';
import { getProducts } from '../actions/products';
import { getLabSettings } from '../actions/settings';
import PhotoStripThumbnail from './PhotoStripThumbnail';

interface SizeSelectionProps {
  category?: string;
  onSizeSelect: (size: Size) => void;
  onBack: () => void;
  initialMode?: 'single' | 'collage' | 'overlay' | 'album';
  onModeChange?: (mode: 'single' | 'collage' | 'overlay' | 'album') => void;
}

const SizeSelection = ({ category, onSizeSelect, onBack, initialMode = 'single', onModeChange }: SizeSelectionProps) => {
  const [selectedSize, setSelectedSize] = useState<Size | null>(null);
  const [sizes, setSizes] = useState<Size[]>([]);
  const [mode, setMode] = useState<'single' | 'collage' | 'overlay' | 'album'>(initialMode);
  const scrollRef = useRef<HTMLDivElement>(null);

  const getGradientForSku = (sku: string) => {
    if (sku.includes('collage')) {
      return 'from-indigo-500 via-purple-500 to-pink-500';
    }
    switch (sku) {
      case 'kiosco': return 'from-pink-400 via-red-500 to-pink-300';
      case 'medium': return 'from-teal-400 via-blue-500 to-blue-600';
      case 'large': return 'from-purple-300 via-pink-300 to-purple-400';
      case 'square-small': return 'from-orange-300 via-yellow-400 to-red-400';
      case 'square-large': return 'from-indigo-400 via-purple-500 to-pink-400';
      case 'panoramic': return 'from-yellow-400 via-orange-500 to-red-500';
      case 'photostrip_6x8_pack4': return 'from-white via-slate-50 to-white';
      case 'overlay_10x15':
      case 'overlay_10x15_lab': return 'from-purple-500 via-pink-500 to-orange-400';
      case 'overlay_13x18': return 'from-blue-500 via-indigo-500 to-purple-500';
      case 'overlay_15x20':
      case 'overlay_15x21_lab': return 'from-emerald-500 via-teal-500 to-cyan-500';
      case 'overlay_20x30_lab': return 'from-rose-500 via-pink-500 to-fuchsia-500';
      case 'calendar_10x15':
      case 'calendar_10x15_lab': return 'from-cyan-500 via-blue-500 to-indigo-500';
      case 'calendar_15x20':
      case 'calendar_15x20_lab': return 'from-orange-400 via-amber-500 to-yellow-500';
      case 'calendar_20x30_lab': return 'from-red-500 via-orange-500 to-yellow-500';
      // LABORATORIO LOCAL
      case 'PIC1015L': return 'from-pink-500 via-fuchsia-500 to-purple-500';
      case 'PIC1318L': return 'from-cyan-400 via-blue-500 to-indigo-600';
      case 'PIC1521L': return 'from-orange-400 via-amber-400 to-red-500';
      case 'PIC2020L': return 'from-purple-400 via-pink-400 to-rose-500';
      case 'PIC2025L': return 'from-teal-400 via-emerald-400 to-green-500';
      case 'PIC2030L': return 'from-sky-400 via-blue-500 to-cyan-500';
      // ALBUMES
      case 'album_10x15_instant': return 'from-purple-600 via-pink-600 to-pink-500';
      case 'album_15x15_instant': return 'from-blue-600 via-indigo-600 to-cyan-500';
      case 'album_15x20_instant': return 'from-amber-600 via-orange-600 to-red-600';
      case 'album_20x20_lab': return 'from-emerald-600 via-teal-600 to-green-600';
      case 'album_20x30_lab': return 'from-slate-700 via-slate-800 to-black';
      default: return 'from-gray-300 via-gray-400 to-gray-500';
    }
  };

  useEffect(() => {
    // Initial scroll position based on initialMode
    if (scrollRef.current) {
      // Needs a small delay to ensure rendering is complete and widths are calculated
      setTimeout(() => {
        const width = scrollRef.current?.clientWidth || 0;
        let scrollTarget = 0;
        if (initialMode === 'collage') scrollTarget = width;
        if (initialMode === 'overlay') scrollTarget = width * 2;
        if (initialMode === 'album') scrollTarget = width * 3;

        if (scrollTarget > 0) {
          scrollRef.current?.scrollTo({ left: scrollTarget, behavior: 'auto' });
        }
      }, 100);
    }
  }, [sizes]); // Run after sizes load/render implies layout is ready-ish

  useEffect(() => {
    Promise.all([
      getProducts(),
      getLabSettings()
    ]).then(([products, settings]) => {
      const visibility = settings.productVisibility || {};
      const targetCategory = category || 'instant';

      console.log("[SizeSelection] Initial products from DB:", products);
      console.log("[SizeSelection] Target category:", targetCategory);
      console.log("[SizeSelection] Visibility settings:", visibility);

      const filtered = products.filter((p: any) => {
        const pCat = p.category || 'instant';
        const isVisible = visibility[p.sku] !== false;

        // Now that we have proper categorization in DB, exact match is sufficient for core types.
        // But for Albums, we want to include them in the same flow.
        const isAlbumForCategory = (targetCategory === 'instant' && pCat === 'album_instant') ||
          (targetCategory === 'lab' && pCat === 'album_lab');

        const isCompatibleCategory = pCat === targetCategory || isAlbumForCategory;

        if (!isCompatibleCategory) console.log(`Skipping ${p.sku}: category '${pCat}' !== '${targetCategory}'`);
        if (!isVisible) console.log(`Skipping ${p.sku}: hidden by visibility`);

        return isCompatibleCategory && isVisible;
      });

      console.log("[SizeSelection] Filtered products:", filtered);

      const mappedSizes: Size[] = filtered.map((p: any) => ({
        id: p.sku,
        name: p.name,
        dimensions: p.description,
        price: p.price.toString(),
        width: p.width,
        height: p.height,
        gradient: getGradientForSku(p.sku),
        category: p.category,
        requiresEven: p.sku === 'kiosco',
        isCollage: !!p.isCollage,
        isOverlay: !!p.isOverlay, // Map the flag
        isCalendar: p.sku.includes('calendar') || !!p.isCalendar,
        isPhotoStrip: !!p.isPhotoStrip,
        isAlbum: !!p.isAlbum || p.sku.startsWith('album'),
        albumConfig: p.albumConfig ? (typeof p.albumConfig === 'string' ? JSON.parse(p.albumConfig) : p.albumConfig) : undefined,
        maxPhotos: p.maxPhotos
      }));

      setSizes(mappedSizes);
    });
  }, [category]);

  // Lock to prevent scroll events from overriding click events
  const isScrollingProgrammatically = useRef(false);

  const handleScroll = () => {
    if (scrollRef.current) {
      // If we are scrolling programmatically, do not update state based on scroll position
      if (isScrollingProgrammatically.current) return;

      const scrollLeft = scrollRef.current.scrollLeft;
      const width = scrollRef.current.clientWidth;
      const index = Math.round(scrollLeft / width);
      if (index === 0 && mode !== 'single') { setMode('single'); onModeChange?.('single'); }
      else if (index === 1 && mode !== 'collage') { setMode('collage'); onModeChange?.('collage'); }
      else if (index === 2 && mode !== 'overlay') { setMode('overlay'); onModeChange?.('overlay'); }
      else if (index === 3 && mode !== 'album') { setMode('album'); onModeChange?.('album'); }
    }
  };

  const scrollToMode = (targetMode: 'single' | 'collage' | 'overlay' | 'album') => {
    if (!scrollRef.current) return;

    // Set lock
    isScrollingProgrammatically.current = true;

    const width = scrollRef.current.clientWidth;
    let scrollTarget = 0;
    if (targetMode === 'collage') scrollTarget = width;
    if (targetMode === 'overlay') scrollTarget = width * 2;
    if (targetMode === 'album') scrollTarget = width * 3;

    scrollRef.current.scrollTo({ left: scrollTarget, behavior: 'smooth' });
    scrollRef.current.scrollTo({ left: scrollTarget, behavior: 'smooth' });
    setMode(targetMode);
    onModeChange?.(targetMode);

    // Release lock after scroll animation finishes (approx 500ms)
    setTimeout(() => {
      isScrollingProgrammatically.current = false;
    }, 600);
  };

  const handleSizeClick = (size: Size) => {
    setSelectedSize(size);
    setTimeout(() => {
      onSizeSelect(size);
    }, 300);
  };

  const SizePreview = ({ size, isSelected, isMobile = false }: { size: Size; isSelected: boolean; isMobile?: boolean }) => {
    const scale = isMobile ? 4 : 6;
    const width = size.width * scale;
    const height = size.height * scale;
    const isOverlay = size.isOverlay;

    return (
      <div className="flex justify-center items-center">
        <div className="relative group">
          <div
            className={`transition-all duration-500 ease-out relative overflow-hidden ${size.isPhotoStrip ? '' : 'border-4 border-white shadow-lg'} ${isSelected ? 'ring-4 ring-brand-500 ring-offset-2 scale-105' : 'hover:scale-110'
              }`}
            style={{
              width: `${width}px`,
              height: `${height}px`,
              maxWidth: isMobile ? '120px' : '300px',
              maxHeight: isMobile ? '160px' : '300px'
            }}
          >
            <div className={`w-full h-full ${size.isPhotoStrip ? 'bg-transparent' : `bg-gradient-to-br ${size.gradient}`} relative flex items-center justify-center`}>
              {size.isPhotoStrip ? (
                <PhotoStripThumbnail />
              ) : size.isCollage ? (
                <div className="w-full h-full grid grid-cols-2 grid-rows-2 absolute inset-0">
                  <div className="border-r border-b border-white/80 backdrop-blur-[2px]"></div>
                  <div className="border-b border-white/80 backdrop-blur-[2px]"></div>
                  <div className="border-r border-white/80 backdrop-blur-[2px]"></div>
                  <div className="backdrop-blur-[2px]"></div>
                </div>
              ) : size.isCalendar ? (
                <div className="flex flex-col items-center justify-center p-2 text-center w-full h-full">
                  <div className="absolute inset-x-2 top-2 h-2 bg-white/20 rounded-t-sm"></div>
                  <i className="ri-calendar-event-line text-white text-3xl drop-shadow-md z-10"></i>
                </div>
              ) : isOverlay ? (
                <div className="flex flex-col items-center justify-center p-2 text-center w-full h-full">
                  <div className="absolute inset-2 border-2 border-white/30 border-dashed rounded-sm"></div>
                  <i className="ri-magic-line text-white text-3xl drop-shadow-md z-10"></i>
                </div>
              ) : (
                <div
                  className="absolute inset-0 bg-gradient-to-r from-transparent via-white/30 to-transparent transform -skew-x-12 -translate-x-full transition-transform duration-1000 ease-in-out"
                  style={{
                    animation: 'slideShine 3s infinite ease-in-out'
                  }}
                ></div>
              )}
            </div>
          </div>

          {isSelected && (
            <div className="absolute -top-2 -right-2 w-6 h-6 bg-[#D75F1E] rounded-full flex items-center justify-center shadow-lg animate-bounce">
              <i className="ri-check-line text-white text-sm"></i>
            </div>
          )}
        </div>
      </div>
    );
  };
  /* Filters */
  const singleSizes = sizes.filter(s => !s.isCollage && !s.isOverlay && !s.isAlbum);
  const collageSizes = sizes.filter(s => s.isCollage && !s.isPhotoStrip && !s.isAlbum);
  const overlaySizes = sizes
    .filter(s => (s.isOverlay || s.isPhotoStrip) && !s.isAlbum)
    .sort((a, b) => {
      // 1. Calendars go last
      if (a.isCalendar && !b.isCalendar) return 1;
      if (!a.isCalendar && b.isCalendar) return -1;
      // 2. Sort by Price (optional, keeps existing logic)
      return parseFloat(a.price) - parseFloat(b.price);
    });

  const albumSizes = sizes.filter(s => s.isAlbum);

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 to-blue-50 px-4 sm:px-8 py-8 sm:py-12 flex flex-col">
      <div className="max-w-6xl w-full mx-auto flex-1 flex flex-col">
        {/* Header */}
        {/* Header - Refactored for Accessibility/Responsiveness */}
        <div className="flex flex-col sm:flex-row items-center justify-between mb-4 sm:mb-8 gap-4 px-2">

          {/* Back Button - Always visible, top left or inline */}
          <button
            onClick={onBack}
            className="self-start sm:self-center flex items-center gap-2 text-[#2D3A52] hover:text-[#D75F1E] transition-all duration-200 hover:scale-105 z-10"
          >
            <i className="ri-arrow-left-line text-xl"></i>
            <span className="text-base sm:text-lg font-medium">Volver</span>
          </button>

          {/* Center Navigation - Flexible */}
          <div className="flex-1 flex flex-col items-center w-full sm:w-auto">
            <div className="flex items-center justify-center gap-2 sm:gap-6 w-full">
              {/* Left Arrow */}
              <button
                className={`flex flex-col items-center p-2 rounded-lg hover:bg-black/5 transition-all duration-300 ${mode !== 'single' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                onClick={() => {
                  if (mode === 'album') scrollToMode('overlay');
                  else if (mode === 'overlay') scrollToMode('collage');
                  else scrollToMode('single');
                }}
                aria-label="Anterior"
              >
                <i className="ri-arrow-left-s-line text-3xl sm:text-4xl text-[#D75F1E] leading-none"></i>
                <span className="text-[10px] sm:text-xs font-bold text-[#D75F1E] uppercase tracking-widest hidden sm:block">
                  {mode === 'album' ? 'RECUERDOS' : mode === 'overlay' ? 'COLLAGE' : 'CLÁSICOS'}
                </span>
              </button>

              {/* Title Area - Allows text scaling */}
              <div className="text-center px-2 flex-1 max-w-md">
                <h1 className="text-xl sm:text-3xl font-bold text-[#2D3A52] leading-tight break-words">
                  {mode === 'single' ? 'Formatos Clásicos' : mode === 'collage' ? 'Composiciones Collage' : mode === 'overlay' ? 'Recuerdos Especiales' : 'Álbumes y Photobooks'}
                </h1>
                <p className="text-sm sm:text-base text-[#2D3A52]/60 mt-1 hidden sm:block">
                  {mode === 'single' ? 'Calidad fotográfica premium' : mode === 'collage' ? 'Múltiples fotos en una impresión' : mode === 'overlay' ? 'Diseños y productos exclusivos' : 'Tus mejores historias en formato libro'}
                </p>
              </div>

              {/* Right Arrow */}
              <button
                className={`flex flex-col items-center p-2 rounded-lg hover:bg-black/5 transition-all duration-300 ${mode !== 'album' ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
                onClick={() => {
                  if (mode === 'single') scrollToMode('collage');
                  else if (mode === 'collage') scrollToMode('overlay');
                  else scrollToMode('album');
                }}
                aria-label="Siguiente"
              >
                <i className="ri-arrow-right-s-line text-3xl sm:text-4xl text-[#D75F1E] leading-none"></i>
                <span className="text-[10px] sm:text-xs font-bold text-[#D75F1E] uppercase tracking-widest hidden sm:block">
                  {mode === 'single' ? 'COLLAGE' : mode === 'collage' ? 'RECUERDOS' : 'ÁLBUMES'}
                </span>
              </button>
            </div>
          </div>

          {/* Spacer/Balance for Desktop */}
          <div className="hidden sm:block w-20"></div>
        </div>

        {/* Scrollable Container */}
        <div
          ref={scrollRef}
          onScroll={handleScroll}
          className="flex overflow-x-auto snap-x snap-mandatory scroll-smooth w-full no-scrollbar flex-1 pb-8"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
        >
          {/* View 1: Standard */}
          <div className="w-full flex-shrink-0 snap-center snap-stop-always px-2 flex flex-col items-center justify-start pt-4 sm:pt-8 min-h-[50vh]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto w-full">
              {singleSizes.length === 0 && <p className="text-center text-gray-400 col-span-3">No hay formatos disponibles</p>}
              {singleSizes.map((size) => (
                <div
                  key={size.id}
                  className={`bg-white/80 backdrop-blur-sm rounded-2xl p-6 cursor-pointer transition-all duration-500 ease-out hover:shadow-2xl hover:-translate-y-1 sm:hover:-translate-y-2 flex flex-col items-center sm:block ${selectedSize?.id === size.id
                    ? 'ring-4 ring-[#D75F1E] shadow-2xl scale-[1.02] sm:-translate-y-2'
                    : 'shadow-lg'
                    }`}
                  onClick={() => handleSizeClick(size)}
                >
                  <div className="mb-6 flex justify-center w-full">
                    <SizePreview
                      size={size}
                      isSelected={selectedSize?.id === size.id}
                      isMobile={false}
                    />
                  </div>

                  <div className="text-center w-full">
                    <h3 className="text-lg font-bold text-[#2D3A52] mb-2">{size.name}</h3>
                    <p className="text-[#2D3A52]/70 mb-3">{size.dimensions}</p>
                    <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2 inline-block shadow-sm">
                      <span className="text-brand-600 font-bold text-lg">${size.price}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* View 2: Collage */}
          <div className="w-full flex-shrink-0 snap-center snap-stop-always px-2 flex flex-col items-center justify-start pt-4 sm:pt-8 min-h-[50vh]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto w-full">
              {collageSizes.length === 0 && <p className="text-center text-gray-400 col-span-3">No hay composiciones disponibles</p>}
              {collageSizes.map((size) => (
                <div
                  key={size.id}
                  className={`bg-white/80 backdrop-blur-sm rounded-2xl p-6 cursor-pointer transition-all duration-500 ease-out hover:shadow-2xl hover:-translate-y-1 sm:hover:-translate-y-2 flex flex-col items-center sm:block ${selectedSize?.id === size.id
                    ? 'ring-4 ring-[#D75F1E] shadow-2xl scale-[1.02] sm:-translate-y-2'
                    : 'shadow-lg'
                    }`}
                  onClick={() => handleSizeClick(size)}
                >
                  <div className="mb-6 flex justify-center w-full">
                    <SizePreview
                      size={size}
                      isSelected={selectedSize?.id === size.id}
                      isMobile={false}
                    />
                  </div>

                  <div className="text-center w-full">
                    <h3 className="text-lg font-bold text-[#2D3A52] mb-2">Foto Collage</h3>
                    <p className="text-[#2D3A52]/70 mb-3">{size.dimensions}</p>
                    <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2 inline-block shadow-sm">
                      <span className="text-brand-600 font-bold text-lg">${size.price}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* View 3: Overlay */}
          <div className="w-full flex-shrink-0 snap-center px-2 flex flex-col items-center justify-start pt-4 sm:pt-8 min-h-[50vh]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto w-full">
              {overlaySizes.length === 0 && (
                <div className="col-span-3 flex flex-col items-center justify-center opacity-50 py-12">
                  <i className="ri-magic-line text-6xl text-gray-300 mb-4"></i>
                  <p className="text-center text-gray-400 text-lg">Próximamente</p>
                  <p className="text-sm text-gray-400">Marcos y diseños exclusivos</p>
                </div>
              )}
              {overlaySizes.map((size) => (
                <div
                  key={size.id}
                  className={`bg-white/80 backdrop-blur-sm rounded-2xl p-6 cursor-pointer transition-all duration-500 ease-out hover:shadow-2xl hover:-translate-y-1 sm:hover:-translate-y-2 flex flex-col items-center sm:block ${selectedSize?.id === size.id
                    ? 'ring-4 ring-[#D75F1E] shadow-2xl scale-[1.02] sm:-translate-y-2'
                    : 'shadow-lg'
                    }`}
                  onClick={() => handleSizeClick(size)}
                >
                  <div className="mb-6 flex justify-center w-full">
                    <SizePreview
                      size={size}
                      isSelected={selectedSize?.id === size.id}
                      isMobile={false}
                    />
                  </div>

                  <div className="text-center w-full">
                    <h3 className="text-lg font-bold text-[#2D3A52] mb-2">{size.name}</h3>
                    <p className="text-[#2D3A52]/70 mb-3">{size.dimensions}</p>
                    <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2 inline-block shadow-sm">
                      <span className="text-brand-600 font-bold text-lg">${size.price}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* View 4: Album */}
          <div className="w-full flex-shrink-0 snap-center px-2 flex flex-col items-center justify-start pt-4 sm:pt-8 min-h-[50vh]">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-3 gap-6 lg:gap-8 max-w-5xl mx-auto w-full">
              {albumSizes.length === 0 && (
                <div className="col-span-3 flex flex-col items-center justify-center opacity-50 py-12">
                  <i className="ri-book-line text-6xl text-gray-300 mb-4"></i>
                  <p className="text-center text-gray-400 text-lg">Próximamente</p>
                  <p className="text-sm text-gray-400">Tus mejores historias en papel</p>
                </div>
              )}
              {albumSizes.map((size) => (
                <div
                  key={size.id}
                  className={`bg-white/80 backdrop-blur-sm rounded-2xl p-6 cursor-pointer transition-all duration-500 ease-out hover:shadow-2xl hover:-translate-y-1 sm:hover:-translate-y-2 flex flex-col items-center sm:block ${selectedSize?.id === size.id
                    ? 'ring-4 ring-[#D75F1E] shadow-2xl scale-[1.02] sm:-translate-y-2'
                    : 'shadow-lg'
                    }`}
                  onClick={() => handleSizeClick(size)}
                >
                  <div className="mb-6 flex justify-center w-full">
                    <div className="flex justify-center items-center">
                      <div className="relative group">
                        <div
                          className={`transition-all duration-500 ease-out relative overflow-hidden border-4 border-white shadow-lg ${selectedSize?.id === size.id ? 'ring-4 ring-brand-500 ring-offset-2 scale-105' : 'hover:scale-110'}`}
                          style={{
                            width: `${size.width * 6}px`,
                            height: `${size.height * 6}px`,
                            maxWidth: '300px',
                            maxHeight: '300px'
                          }}
                        >
                          <div className={`w-full h-full bg-gradient-to-br ${size.gradient} relative flex items-center justify-center`}>
                            <i className="ri-book-open-line text-white text-4xl drop-shadow-md z-10"></i>
                            <div className="absolute inset-x-2 bottom-2 h-1 bg-white/30 rounded-full"></div>
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>

                  <div className="text-center w-full">
                    <h3 className="text-lg font-bold text-[#2D3A52] mb-2">{size.name}</h3>
                    <p className="text-[#2D3A52]/70 mb-3">{size.dimensions}</p>
                    <div className="bg-white/90 backdrop-blur-sm rounded-lg px-3 py-2 inline-block shadow-sm">
                      <span className="text-brand-600 font-bold text-lg">${size.price}</span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Pagination Dots */}
        <div className="flex justify-center gap-2 mt-4">
          <button
            className={`w-3 h-3 rounded-full transition-all duration-300 ${mode === 'single' ? 'bg-[#D75F1E] w-6' : 'bg-gray-300 hover:bg-gray-400'}`}
            onClick={() => scrollToMode('single')}
          />
          <button
            className={`w-3 h-3 rounded-full transition-all duration-300 ${mode === 'collage' ? 'bg-[#D75F1E] w-6' : 'bg-gray-300 hover:bg-gray-400'}`}
            onClick={() => scrollToMode('collage')}
          />
          <button
            className={`w-3 h-3 rounded-full transition-all duration-300 ${mode === 'overlay' ? 'bg-[#D75F1E] w-6' : 'bg-gray-300 hover:bg-gray-400'}`}
            onClick={() => scrollToMode('overlay')}
          />
          <button
            className={`w-3 h-3 rounded-full transition-all duration-300 ${mode === 'album' ? 'bg-[#D75F1E] w-6' : 'bg-gray-300 hover:bg-gray-400'}`}
            onClick={() => scrollToMode('album')}
          />
        </div>
      </div>

      <style jsx>{`
        @keyframes slideShine {
          0% { 
            transform: translateX(-100%) skewX(-12deg); 
          }
          50% { 
            transform: translateX(100%) skewX(-12deg); 
          }
          100% { 
            transform: translateX(200%) skewX(-12deg); 
          }
        }
        .no-scrollbar::-webkit-scrollbar {
          display: none;
        }
        .no-scrollbar {
          -ms-overflow-style: none;
          scrollbar-width: none; 
        }
      `}</style>
    </div>
  );
};

export default SizeSelection;