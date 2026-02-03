'use client';

import { useState, useRef, useCallback, useEffect, ChangeEvent, DragEvent } from 'react';
import { useSearchParams } from 'next/navigation';
import { generateCompositeImage } from '../utils/image-processor';
import { Photo, Size, EditParams } from '../types';
import ImageEditorModal from './ImageEditorModal';
import BatchEditToolbar from './BatchEditToolbar';
import PhotoGrid from './PhotoGrid';
// import { processImage } from '../actions/process-image';
// import heic2any from 'heic2any'; // Removed static import

interface PhotoUploadProps {
  selectedSize: Size | null;
  initialPhotos?: Photo[];
  onPhotosUploaded: (photos: Photo[]) => void;
  onBack: () => void;
}

const PhotoUpload = ({ selectedSize, initialPhotos = [], onPhotosUploaded, onBack }: PhotoUploadProps) => {
  const [photos, setPhotos] = useState<Photo[]>(initialPhotos);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [processingProgress, setProcessingProgress] = useState({ current: 0, total: 0 });
  const [warningMessage, setWarningMessage] = useState<string | null>(null);
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);


  const searchParams = useSearchParams();
  const orderId = searchParams.get('orderId') || 'unknown_order';
  const customerName = searchParams.get('customerName') || 'Cliente';

  const fileInputRef = useRef<HTMLInputElement>(null);

  const MAX_PHOTOS = 300;
  const SUPPORTED_FORMATS = ['image/jpeg', 'image/png', 'image/heic', 'image/heif'];
  const MAX_DIMENSION = 12000;

  const isEvenOnlySize = (sizeId: string) => {
    return sizeId === 'kiosco' || sizeId === 'overlay_10x15';
  };

  const isMultiPhotoProduct = selectedSize?.isCollage ||
    selectedSize?.isAlbum || // Added back
    selectedSize?.isPhotoStrip ||
    (selectedSize?.isCalendar && (selectedSize?.id?.includes('10x15') || selectedSize?.id?.includes('15x20') || selectedSize?.id?.includes('20x30')));

  const validateFile = (file: File) => {
    if (!SUPPORTED_FORMATS.includes(file.type) && !file.name.toLowerCase().endsWith('.heic')) {
      return 'Formato no soportado. Usa JPG, PNG o HEIC.';
    }
    if (file.size > 50 * 1024 * 1024) {
      return 'Archivo muy grande. Máximo 50MB.';
    }
    return null;
  };

  const createImagePreview = (file: File): Promise<string> => {
    return new Promise((resolve) => {
      const img = new Image();
      const canvas = document.createElement('canvas');
      const ctx = canvas.getContext('2d');

      img.onload = () => {
        const maxSize = 1920;
        let { width, height } = img;

        if (width > maxSize || height > maxSize) {
          if (width > height) {
            height = (height * maxSize) / width;
            width = maxSize;
          } else {
            width = (width * maxSize) / height;
            height = maxSize;
          }
        }

        canvas.width = width;
        canvas.height = height;
        if (ctx) ctx.drawImage(img, 0, 0, width, height);

        resolve(canvas.toDataURL('image/jpeg', 0.8));
      };

      img.src = URL.createObjectURL(file);
    });
  };

  const processFiles = async (files: FileList) => {
    setIsProcessing(true);
    const fileArray = Array.from(files);
    const totalToProcess = Math.min(fileArray.length, MAX_PHOTOS - photos.length);
    setProcessingProgress({ current: 0, total: totalToProcess });
    87
    const newPhotos: any[] = [];
    let processedCount = 0;

    for (const file of fileArray) {
      if (photos.length + newPhotos.length >= MAX_PHOTOS) break;

      processedCount++;
      setProcessingProgress(prev => ({ ...prev, current: processedCount }));

      const error = validateFile(file);
      if (error) {
        alert(error);
        continue;
      }

      let currentFile = file;
      let currentPreview = '';

      const isHeic = file.type === 'image/heic' || file.type === 'image/heif' || file.name.toLowerCase().endsWith('.heic');

      if (isHeic) {
        try {
          // Client-side conversion using heic2any
          const heic2any = (await import('heic2any')).default;
          const convertedBlob = await heic2any({
            blob: file,
            toType: 'image/jpeg',
            quality: 0.8
          });

          const finalBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
          currentPreview = URL.createObjectURL(finalBlob);

          // Replace the original HEIC file with the converted JPEG for further processing
          currentFile = new File(
            [finalBlob],
            file.name.replace(/\.heic$/i, '.jpg').replace(/\.heif$/i, '.jpg'),
            { type: 'image/jpeg' }
          );

        } catch (e) {
          console.error("HEIC conversion failed on client-side:", e);
          alert(`No se pudo procesar la imagen HEIC: ${file.name}. Intenta con otro formato.`);
          continue;
        }
      } else {
        currentPreview = await createImagePreview(file);
      }

      const photoId = (Date.now() + Math.random()).toString();

      newPhotos.push({
        id: photoId,
        file: currentFile,
        preview: currentPreview,
        name: currentFile.name,
        quantity: 1 // Default to 1 to pass validation
      });
    }

    setPhotos(prev => [...prev, ...newPhotos]);
    setIsProcessing(false);
  };

  const handleDrag = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  }, []);

  const handleDrop = useCallback((e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processFiles(e.dataTransfer.files);
    }
  }, [photos.length]);

  const handleFileSelect = (e: ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      processFiles(e.target.files);
    }
  };

  // Ensure thumbnails match the current product orientation (Smart Rotation)
  useEffect(() => {
    if (!selectedSize || photos.length === 0) return;

    const ratio = selectedSize.width / selectedSize.height;
    let hasChanges = false;

    const updatedPhotos = photos.map(p => {
      // Only process local-media URLs (backend generated)
      if (typeof p.preview === 'string' && p.preview.includes('local-media://')) {
        const url = new URL(p.preview.replace('local-media://', 'http://placeholder/')); // Dummy base for parsing
        const currentRatio = url.searchParams.get('targetRatio');

        // If ratio is different or missing, update it
        if (!currentRatio || Math.abs(parseFloat(currentRatio) - ratio) > 0.01) {
          hasChanges = true;
          // Reconstruct URL with new ratio
          // We use simple string manipulation to preserve the custom protocol
          let newPreview = p.preview;

          // Remove old param if exists
          if (newPreview.includes('targetRatio=')) {
            newPreview = newPreview.replace(/&targetRatio=[^&]*/, '');
          }
          // Remove old cache buster
          if (newPreview.includes('_t=')) {
            newPreview = newPreview.replace(/&_t=[^&]*/, '');
          }

          return {
            ...p,
            preview: `${newPreview}&targetRatio=${ratio}&_t=${Date.now()}`
          };
        }
      }
      return p;
    });

    if (hasChanges) {
      setPhotos(updatedPhotos);
    }
  }, [selectedSize, photos]); // Check dependencies carefully to avoid loops
  // Note: 'photos' dependency might cause loop if we setPhotos. 
  // Optimization: Only run if 'selectedSize' changes or ON MOUNT.
  // Actually, better to run only when selectedSize ID changes to avoid loops.


  const removePhoto = (photoId: string) => {
    setPhotos(prev => prev.filter(photo => photo.id !== photoId));
    setSelectedIds(prev => {
      const next = new Set(prev);
      next.delete(photoId);
      return next;
    });
  };

  const removeSelectedPhotos = () => {
    if (!showDeleteConfirm) {
      setShowDeleteConfirm(true);
      // Auto-reset after 3 seconds if not clicked
      setTimeout(() => setShowDeleteConfirm(false), 3000);
      return;
    }

    setPhotos(prev => prev.filter(photo => !selectedIds.has(photo.id.toString())));
    setSelectedIds(new Set());
    setShowDeleteConfirm(false);
  };

  async function handleContinue() {
    if (!selectedSize) {
      alert("Por favor selecciona un tamaño de impresión");
      return;
    }

    const validPhotos = photos.filter(p => (p.quantity || 0) > 0);
    if (validPhotos.length === 0) {
      console.log('Validation Failed. Photos:', photos);
      alert("No has seleccionado ninguna foto para imprimir (cantidad > 0)");
      return;
    }

    // Validation for specific products
    if (selectedSize?.isAlbum) {
      let minPhotos = 10;
      if (selectedSize.id === 'album_15x15_instant') minPhotos = 20;
      else if (selectedSize.id === 'album_15x20_instant' || selectedSize.id === 'album_20x20_lab' || selectedSize.id === 'album_20x30_lab') minPhotos = 12;

      if (photos.length < minPhotos) {
        setWarningMessage(`Para crear este álbum necesitas seleccionar al menos ${minPhotos} fotos.`);
        return;
      }
    }

    if (selectedSize && isEvenOnlySize(selectedSize.id)) {
      const totalPrints = photos.filter(p => (p.quantity || 0) > 0).reduce((sum, p) => sum + (p.quantity || 1), 0);
      if (totalPrints % 2 !== 0) {
        setWarningMessage('Este formato requiere una cantidad par de fotos (2, 4, 6, etc.)\n(Total actual: ' + totalPrints + ')');
        return;
      }
    }

    // VALIDACIÓN PARA PRODUCTOS "PARES" (Collage y Overlay 10x15)
    if (selectedSize?.id === 'kiosco_collage' && photos.length < 4) {
      setWarningMessage('Para el Collage 10x15 (Pack Par), debes seleccionar al menos 4 fotos.');
      return;
    }

    if (selectedSize?.id === 'overlay_10x15' && photos.length < 2) {
      setWarningMessage('Para el Overlay 10x15 (Pack Par), debes seleccionar al menos 2 fotos.');
      return;
    }

    setIsProcessing(true);

    try {
      // Just pass the valid photos to the parent handler
      // The parent (app/page.tsx or KioskUploadView) handles the next step (Cart/Editor/Upload)
      if (onPhotosUploaded) {
        onPhotosUploaded(validPhotos);
      } else {
        console.warn('No handler for onPhotosUploaded');
      }
    } catch (e: any) {
      console.error(e);
      setWarningMessage('Error al continuar.');
    } finally {
      setIsProcessing(false);
    }
  }

  const handleToggleSelect = (photo: Photo) => {
    setSelectedIds(prev => {
      const photoId = photo.id.toString();
      const next = new Set(prev);
      if (next.has(photoId)) {
        next.delete(photoId);
      } else {
        next.add(photoId);
      }
      return next;
    });
  };

  const updateQuantity = (amount: number) => {
    setPhotos(prev => prev.map(p => {
      if (selectedIds.has(p.id.toString())) {
        const currentQty = p.quantity || 1;
        const newQty = Math.max(1, currentQty + amount);
        return { ...p, quantity: newQty };
      }
      return p;
    }));
  };

  const handleSelectAll = () => {
    if (selectedIds.size === photos.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(photos.map(p => p.id.toString())));
    }
  };

  const totalPhotos = photos.reduce((sum, p) => sum + (p.quantity || 1), 0);

  return (
    <div className="min-h-screen bg-white px-4 py-8 sm:px-8 sm:py-12">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between mb-8 gap-4">
          <div className="w-full sm:w-auto flex justify-start">
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-[#2D3A52] hover:text-brand-600 transition-colors duration-200 px-2 py-1"
            >
              <i className="ri-arrow-left-line text-xl"></i>
              <span className="text-base sm:text-lg font-medium">Volver</span>
            </button>
          </div>

          <div className="text-center flex-1">
            <h1 className="text-xl sm:text-3xl font-bold text-[#2D3A52] mb-1 sm:mb-2">Carga tus Fotos</h1>
            <p className="text-sm sm:text-lg text-[#2D3A52]/70">Selecciona los recuerdos desde tu Galería</p>
          </div>

          <div className="w-auto sm:w-24"></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Área de carga */}
          <div className="lg:col-span-2">
            <div
              className={`border-3 border-dashed rounded-2xl p-6 sm:p-12 text-center transition-all duration-300 cursor-pointer ${dragActive
                ? 'border-brand-500 bg-brand-500/5'
                : 'border-[#CEDFE7] hover:border-brand-500 hover:bg-[#FCF4F3]'
                }`}
              onDragEnter={handleDrag}
              onDragLeave={handleDrag}
              onDragOver={handleDrag}
              onDrop={handleDrop}
              onClick={() => fileInputRef.current?.click()}
            >
              <div className="w-16 h-16 sm:w-24 sm:h-24 bg-[#CEDFE7] rounded-full flex items-center justify-center mx-auto mb-4 sm:mb-6">
                <i className={`ri-upload-cloud-fill text-3xl sm:text-4xl ${dragActive ? 'text-brand-500' : 'text-[#2D3A52]'}`}></i>
              </div>

              <h3 className="text-xl sm:text-2xl font-bold text-[#2D3A52] mb-2 sm:mb-4">
                {dragActive ? '¡Suelta tus fotos aquí!' : 'Arrastra tus fotos aquí'}
              </h3>

              <p className="text-[#2D3A52]/70 mb-4 sm:mb-6 text-sm sm:text-base">
                o <span className="text-brand-600 font-semibold">haz clic para seleccionar</span>
              </p>

              <div className="text-xs sm:text-sm text-[#2D3A52]/60">
                <p>Formatos: JPG, PNG, HEIC</p>
                <p>Máximo: {MAX_PHOTOS} fotos | Tamaño: hasta 50MB c/u</p>
              </div>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png,image/heic,image/heif,.heic,.HEIC"
              onChange={handleFileSelect}
              className="hidden"
            />

            {/* Lista de fotos cargadas */}
            {photos.length > 0 && (
              <div className="mt-8">
                <div className="flex items-center justify-between mb-4">
                  <h3 className="text-xl font-bold text-[#2D3A52]">
                    Fotos Cargadas ({photos.length})
                  </h3>
                  <button
                    onClick={handleSelectAll}
                    className="text-sm font-bold text-brand-600 hover:text-brand-700 transition-colors"
                  >
                    {selectedIds.size === photos.length ? 'Deseleccionar todas' : 'Seleccionar todas'}
                  </button>
                </div>
                <div className="flex-1 min-h-0 overflow-y-auto">
                  <PhotoGrid
                    photos={photos}
                    aspectRatio={selectedSize ? (selectedSize.width / selectedSize.height) : 1}
                    onEdit={setEditingPhoto}
                    onDelete={removePhoto}
                    selectedIds={selectedIds}
                    onToggleSelect={handleToggleSelect}
                  />
                </div>

                {/* Floating Quantity Control Bar (Top & Responsive) */}
                {selectedIds.size > 0 && (
                  <div className="fixed top-6 left-1/2 -translate-x-1/2 bg-[#2D3A52]/90 text-white px-4 sm:px-8 py-3 sm:py-5 rounded-2xl sm:rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.3)] flex flex-col sm:flex-row items-center gap-3 sm:gap-8 z-[115] animate-in fade-in slide-in-from-top-8 duration-500 border border-white/10 backdrop-blur-xl w-[90vw] sm:w-auto">
                    <div className="flex items-center gap-3 sm:gap-4 border-b sm:border-b-0 sm:border-r border-white/20 pb-2 sm:pb-0 sm:pr-8 w-full sm:w-auto justify-center">
                      <div className="w-8 h-8 sm:w-10 sm:h-10 bg-brand-500 rounded-lg sm:rounded-2xl flex items-center justify-center font-black text-sm sm:text-lg shadow-lg rotate-3">
                        {selectedIds.size}
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-gray-400 leading-none mb-1">
                          Fotos
                        </span>
                        <span className="text-[10px] sm:text-xs font-bold uppercase tracking-wider text-white leading-none">
                          Seleccionadas
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 sm:gap-6">
                      <span className="hidden xs:inline text-[8px] sm:text-[10px] font-black uppercase tracking-[0.2em] text-gray-400">Copias:</span>
                      <div className="flex items-center bg-white/5 rounded-xl sm:rounded-2xl p-1 sm:p-1.5 border border-white/10 shadow-inner">
                        <button
                          onClick={(e) => { e.stopPropagation(); updateQuantity(-1); }}
                          className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-white/10 active:scale-90 rounded-lg sm:rounded-xl transition-all text-brand-400"
                        >
                          <i className="ri-subtract-line text-xl sm:text-2xl"></i>
                        </button>
                        <div className="w-12 sm:w-16 text-center text-xl sm:text-2xl font-black text-white font-mono tracking-tighter">
                          {(() => {
                            const selectedPhotos = photos.filter(p => selectedIds.has(p.id.toString()));
                            if (selectedPhotos.length === 0) return 1;
                            const firstQty = selectedPhotos[0]?.quantity || 1;
                            const allSame = selectedPhotos.every(p => (p.quantity || 1) === firstQty);
                            return allSame ? firstQty : '-';
                          })()}
                        </div>
                        <button
                          onClick={(e) => { e.stopPropagation(); updateQuantity(1); }}
                          className="w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center hover:bg-white/10 active:scale-90 rounded-lg sm:rounded-xl transition-all text-brand-400"
                        >
                          <i className="ri-add-line text-xl sm:text-2xl"></i>
                        </button>
                      </div>
                    </div>

                    <BatchEditToolbar
                      onFilterChange={(v) => {
                        setPhotos(prev => prev.map(p => selectedIds.has(p.id.toString()) ? { ...p, editParams: { ...p.editParams, filter: v } as any } : p));
                        if (editingPhoto && selectedIds.has(editingPhoto.id.toString())) {
                          setEditingPhoto(prev => ({ ...prev!, editParams: { ...prev!.editParams, filter: v } as any }));
                        }
                      }}
                      onBackgroundChange={(v) => {
                        setPhotos(prev => prev.map(p => selectedIds.has(p.id.toString()) ? { ...p, editParams: { ...p.editParams, background: v } as any } : p));
                        if (editingPhoto && selectedIds.has(editingPhoto.id.toString())) {
                          setEditingPhoto(prev => ({ ...prev!, editParams: { ...prev!.editParams, background: v } as any }));
                        }
                      }}
                      onMarginChange={(v) => {
                        setPhotos(prev => prev.map(p => selectedIds.has(p.id.toString()) ? { ...p, editParams: { ...p.editParams, margin: v } as any } : p));
                        if (editingPhoto && selectedIds.has(editingPhoto.id.toString())) {
                          setEditingPhoto(prev => ({ ...prev!, editParams: { ...prev!.editParams, margin: v } as any }));
                        }
                      }}
                      theme="dark"
                    />

                    <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto justify-center">
                      <button
                        onClick={(e) => { e.stopPropagation(); removeSelectedPhotos(); }}
                        className={`group flex items-center justify-center transition-all duration-300 active:scale-95 shadow-lg border relative overflow-hidden ${showDeleteConfirm
                          ? 'w-32 sm:w-40 h-10 sm:h-12 bg-red-600 border-red-700 text-white rounded-xl sm:rounded-2xl px-4'
                          : 'w-10 h-10 sm:w-12 sm:h-12 bg-red-100 hover:bg-red-500 text-red-600 hover:text-white rounded-xl sm:rounded-2xl border-red-200'
                          }`}
                        title={showDeleteConfirm ? "Click para confirmar" : "Eliminar seleccionadas"}
                      >
                        {showDeleteConfirm ? (
                          <div className="flex items-center gap-2 whitespace-nowrap animate-in fade-in slide-in-from-right-2 duration-300">
                            <i className="ri-delete-bin-line text-lg"></i>
                            <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider">¿Eliminar {selectedIds.size}?</span>
                          </div>
                        ) : (
                          <i className="ri-delete-bin-line text-lg sm:text-2xl"></i>
                        )}

                        {showDeleteConfirm && (
                          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent animate-shimmer"></div>
                        )}
                      </button>

                      <button
                        onClick={() => {
                          setSelectedIds(new Set());
                          setShowDeleteConfirm(false);
                        }}
                        className="group w-8 h-8 sm:w-12 sm:h-12 flex items-center justify-center bg-white/5 hover:bg-white/10 text-gray-400 hover:text-white rounded-full sm:rounded-2xl transition-all duration-300 active:scale-95 border border-white/5"
                        title="Deseleccionar todo"
                      >
                        <i className="ri-close-line text-lg sm:text-2xl group-hover:rotate-90 transition-transform duration-300"></i>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Panel lateral de información */}
          <div className="lg:col-span-1">
            <div className="bg-gradient-to-br from-[#CEDFE7] to-[#FCF4F3] rounded-2xl p-6 sticky top-8">
              <h3 className="text-xl font-bold text-[#2D3A52] mb-6">Resumen del Pedido</h3>

              {/* Tamaño seleccionado */}
              <div className="mb-6">
                <h4 className="font-semibold text-[#2D3A52] mb-2">Tamaño Seleccionado</h4>
                <div className="bg-white/80 rounded-lg p-3">
                  <p className="font-medium text-[#2D3A52]">{selectedSize?.name}</p>
                  <p className="text-sm text-[#2D3A52]/70">{selectedSize?.dimensions}</p>
                  <p className="text-lg font-bold text-brand-600">
                    {(() => {
                      if (!selectedSize) return '-';
                      if (selectedSize.isAlbum && selectedSize.albumConfig?.variants) {
                        const visibleVariants = selectedSize.albumConfig.variants.filter(v => v.visible);
                        if (visibleVariants.length > 0) {
                          const prices = visibleVariants.map(v => v.price);
                          const minPrice = Math.min(...prices);
                          const maxPrice = Math.max(...prices);
                          return minPrice === maxPrice
                            ? `$${minPrice}`
                            : `Desde $${minPrice} hasta $${maxPrice}`;
                        }
                      }
                      return `$${selectedSize.price} ${isEvenOnlySize(selectedSize.id) ? 'el par' : 'c/u'}`;
                    })()}
                  </p>
                </div>
              </div>

              {/* Contador de fotos */}
              <div className="mb-6">
                <h4 className="font-semibold text-[#2D3A52] mb-2">Total de Impresiones</h4>
                <div className="bg-white/80 rounded-lg p-3 text-center relative overflow-hidden">
                  <p className="text-3xl font-bold text-brand-500">{totalPhotos}</p>
                  <p className="text-sm text-[#2D3A52]/70">impresiones</p>

                  {/* Promotion Badge */}
                  {(() => {
                    const isLabFormat = selectedSize && ['PIC1015L', 'PIC1318L'].includes(selectedSize.id);
                    if (!isLabFormat) return null;

                    const packs = selectedSize.albumConfig?.packs || [];
                    const activePack = packs.find(p => p.qty === totalPhotos);

                    if (activePack) {
                      return (
                        <div className="mt-3 py-2 px-3 bg-brand-500 text-white rounded-xl shadow-lg animate-bounce-subtle">
                          <div className="flex items-center justify-center gap-2">
                            <i className="ri-medal-line text-lg"></i>
                            <div className="text-left">
                              <p className="text-[10px] font-black uppercase tracking-[0.1em] leading-none mb-0.5">Promoción activa</p>
                              <p className="text-xs font-bold leading-none">Pack {activePack.qty} fotos</p>
                            </div>
                          </div>
                        </div>
                      );
                    }

                    // If no pack is active, but we are in a lab format, maybe show a hint or just return null
                    return null;
                  })()}
                </div>
              </div>

              {/* Precio Total - Ocultar para productos multi-foto (se calcula al final o es precio fijo por producto compuesto) */}
              {!isMultiPhotoProduct && (
                <div className="mb-6">
                  <h4 className="font-semibold text-[#2D3A52] mb-2 uppercase text-[10px] tracking-widest opacity-60">Subtotal</h4>
                  <div className="bg-white/90 backdrop-blur-sm rounded-2xl p-6 border-2 border-brand-500/10 shadow-xl relative overflow-hidden group">
                    {/* Decorative brand accent */}
                    <div className="absolute -top-10 -right-10 w-24 h-24 bg-brand-500/5 rounded-full blur-2xl group-hover:bg-brand-500/10 transition-colors"></div>

                    <p className="text-4xl font-black text-center text-[#2D3A52] tracking-tighter">
                      {(() => {
                        if (!selectedSize) return '$0';

                        // Check for pack promo
                        if (['PIC1015L', 'PIC1318L'].includes(selectedSize.id)) {
                          const packs = selectedSize.albumConfig?.packs || [];
                          const activePack = packs.find(p => p.qty === totalPhotos);
                          if (activePack) return `$${activePack.price.toLocaleString('es-CL')}`;
                        }

                        // Default: Price per unit * total
                        // If it requires even, price is per pair (implied by previous logic in Cart)
                        if (isEvenOnlySize(selectedSize.id)) {
                          return `$${((parseFloat(selectedSize.price) || 0) * Math.ceil(totalPhotos / 2)).toLocaleString('es-CL')}`;
                        }

                        return `$${((parseFloat(selectedSize.price) || 0) * totalPhotos).toLocaleString('es-CL')}`;
                      })()}
                    </p>

                    <div className="flex items-center justify-center gap-3 mt-2">
                      <div className="h-[1px] flex-1 bg-gradient-to-r from-transparent to-brand-200"></div>
                      <p className="text-[10px] text-brand-600 font-black uppercase tracking-[0.2em] whitespace-nowrap">Total a pagar</p>
                      <div className="h-[1px] flex-1 bg-gradient-to-l from-transparent to-brand-200"></div>
                    </div>
                  </div>
                </div>
              )}

              {/* Restricciones */}
              {selectedSize && isEvenOnlySize(selectedSize.id) && (
                <div className="mb-6 p-4 bg-yellow-50 border border-yellow-200 rounded-lg">
                  <div className="flex items-start gap-2">
                    <i className="ri-information-line text-yellow-600 mt-0.5"></i>
                    <div>
                      <p className="text-sm font-medium text-yellow-800">Restricción de Cantidad</p>
                      <p className="text-xs text-yellow-700 mt-1">
                        Este tamaño requiere una cantidad par de fotos (2, 4, 6, etc.)
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* Botón continuar */}
              {photos.length > 0 && (
                <button
                  onClick={handleContinue}
                  className="w-full bg-brand-500 text-white py-3 sm:py-4 rounded-xl font-bold text-base sm:text-lg hover:bg-brand-600 transition-all duration-200 transform hover:scale-105 shadow-lg whitespace-normal sm:whitespace-nowrap"
                >
                  Continuar
                  <i className="ri-arrow-right-line ml-2"></i>
                </button>
              )}
            </div>
          </div>
        </div>

        {
          isProcessing && (
            <div className="fixed inset-0 bg-[#2D3A52]/80 backdrop-blur-sm flex items-center justify-center z-[100] px-4">
              <div className="bg-white rounded-3xl p-10 text-center shadow-2xl max-w-sm w-full transform transition-all scale-100">
                <div className="w-20 h-20 bg-brand-50 rounded-2xl flex items-center justify-center mx-auto mb-6 relative">
                  <i className="ri-loader-4-line text-brand-500 text-3xl animate-spin"></i>
                  <div className="absolute inset-0 rounded-2xl border-2 border-brand-500/20 animate-ping"></div>
                </div>

                <h3 className="text-xl font-black text-[#2D3A52] mb-1 uppercase tracking-wider">
                  Procesando
                </h3>

                <div className="mb-6">
                  <div className="flex justify-between items-end mb-2">
                    <span className="text-[10px] font-black text-brand-500 uppercase tracking-widest">
                      {Math.round((processingProgress.current / processingProgress.total) * 100)}%
                    </span>
                    <span className="text-[10px] font-bold text-gray-400">
                      {processingProgress.current} de {processingProgress.total} fotos
                    </span>
                  </div>
                  <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden p-0.5 border border-gray-100">
                    <div
                      className="h-full bg-gradient-to-r from-brand-400 to-brand-600 rounded-full transition-all duration-300 ease-out shadow-[0_0_10px_var(--brand-500)] shadow-brand-500/30"
                      style={{ width: `${(processingProgress.current / processingProgress.total) * 100}%` }}
                    />
                  </div>
                </div>

                <p className="text-xs text-gray-400 font-medium">
                  Por favor espera, estamos optimizando tus recuerdos...
                </p>
              </div>
            </div>
          )
        }

        {
          warningMessage && (
            <div className="fixed inset-0 bg-[#2D3A52]/80 backdrop-blur-sm flex items-center justify-center z-[110] px-4">
              <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden transform transition-all scale-100">
                <div className="bg-brand-500 p-6 text-white text-center">
                  <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-white/30">
                    <i className="ri-error-warning-line text-3xl"></i>
                  </div>
                  <h3 className="text-xl font-black uppercase tracking-wider">¡Atención!</h3>
                </div>
                <div className="p-8 text-center">
                  <p className="text-[#2D3A52] font-medium leading-relaxed mb-8">
                    {warningMessage}
                  </p>
                  <button
                    onClick={() => setWarningMessage(null)}
                    className="w-full bg-brand-500 text-white py-4 rounded-2xl font-black uppercase tracking-widest shadow-xl hover:scale-[1.02] active:scale-[0.98] transition-all"
                  >
                    Entendido
                  </button>
                </div>
              </div>
            </div>
          )
        }
      </div >

      {/* Modal de Edición */}
      {
        editingPhoto && (
          <ImageEditorModal
            photo={editingPhoto}
            aspectRatio={selectedSize ? (selectedSize.width / selectedSize.height) : undefined}
            onClose={() => setEditingPhoto(null)}
            onSave={(editParams, previewUrl) => {
              // Non-destructive update: Keep original 'file' but update 'preview' and 'editParams'
              setPhotos(prev => prev.map(p =>
                p.id === editingPhoto.id
                  ? { ...p, preview: previewUrl, editParams: { ...p.editParams, ...editParams } }
                  : p
              ));
              setEditingPhoto(null);
            }}
          />
        )
      }
    </div >
  );
};

export default PhotoUpload;
