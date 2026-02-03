'use client';

import { useState, useEffect, useCallback } from 'react';
import OverlayEditorModal from './OverlayEditorModal';
import ImageEditorModal from './ImageEditorModal';
import PhotoGrid from './PhotoGrid';
import { generateCompositeImage } from '../utils/image-processor';
import { Photo, Size, EditParams } from '../types';
import BatchEditToolbar from './BatchEditToolbar';
import BluetoothUploadView from './BluetoothUploadView';
// import heic2any from 'heic2any'; // Removed static import

interface KioskUploadViewProps {
    selectedSize: Size | null;
    onPhotosUploaded: (photos: Photo[]) => void;
    onBack: () => void;
}

type Drive = {
    mountpoints: { path: string }[];
    isRemovable: boolean;
    label: string;
    isSystem: boolean;
};

// States: 'idle' | 'scanning_drives' | 'drive_selection' | 'scanning_files' | 'gallery'
type ViewState = 'idle' | 'scanning_drives' | 'drive_selection' | 'scanning_files' | 'gallery' | 'bluetooth';

const KioskUploadView = ({ selectedSize, onPhotosUploaded, onBack }: KioskUploadViewProps) => {
    const [viewState, setViewState] = useState<ViewState>('idle');
    const [drives, setDrives] = useState<Drive[]>([]);

    // Navigation State
    const [currentPath, setCurrentPath] = useState<string>('');
    const [history, setHistory] = useState<string[]>([]);
    const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
    const [warningMessage, setWarningMessage] = useState<string | null>(null);
    const [folders, setFolders] = useState<{ name: string, path: string }[]>([]);

    const [photos, setPhotos] = useState<Photo[]>([]);

    // GLOBAL SELECTION STATE: Map path/ID -> Photo Object
    // This ensures we don't lose selection when changing folders
    const [selectedPhotosMap, setSelectedPhotosMap] = useState<Map<string | number, Photo>>(new Map());

    const [editingPhoto, setEditingPhoto] = useState<Photo | null>(null);
    const [isProcessing, setIsProcessing] = useState(false);
    const [showNoUSBErr, setShowNoUSBErr] = useState(false);

    // Derived generic Set for PhotoGrid compatibility
    const selectedIds = new Set(selectedPhotosMap.keys());

    const isEvenOnlySize = (sizeId: string) => {
        return sizeId === 'kiosco' || sizeId === 'overlay_10x15';
    };

    // --- Step 1: Detect Drives ---
    const handleStartUsb = async () => {
        setViewState('scanning_drives');
        try {
            const result = await (window as any).electron.getRemovableDrives() as { success: boolean, drives: Drive[] };
            if (result.success && result.drives) {
                setDrives(result.drives);
                if (result.drives.length === 0) {
                    setViewState('idle');
                    setShowNoUSBErr(true);
                } else {
                    setViewState('drive_selection');
                }
            } else {
                setViewState('idle');
                setShowNoUSBErr(true);
            }
        } catch (e) {
            console.error(e);
            alert("Error detectando unidades.");
            setViewState('idle');
        }
    };

    // --- Step 2: Scan/Nav Logic ---
    const loadPath = async (path: string) => {
        setViewState('scanning_files');
        try {
            const result = await (window as any).electron.scanDirectory(path) as { success: boolean, files: any[], folders: any[] };
            if (result.success) {
                // Map files with STABLE ID (path) so selection persists
                const scanned: Photo[] = (result.files || []).map((f: any) => {
                    const cleanPath = f.path.replace(/\\/g, '/');
                    // Always construct fresh URL or append param
                    // Prefer reconstructing to ensure consistency across Windows paths
                    let previewUrl = `local-media:///${cleanPath}`;

                    if (!previewUrl.includes('thumbnail=true')) {
                        previewUrl += '?thumbnail=true';
                    }

                    // Add Smart Orientation Target Ratio if available
                    if (selectedSize) {
                        const ratio = selectedSize.width / selectedSize.height;
                        previewUrl += `&targetRatio=${ratio}`;
                    }

                    // Cache Buster to force refresh when logic changes
                    previewUrl += `&_t=${Date.now()}`;

                    return {
                        id: f.path, // STABLE ID
                        file: {
                            name: f.name,
                            size: 0,
                            type: f.name.toLowerCase().endsWith('.heic') ? 'image/heic' : 'image/jpeg',
                            path: f.path
                        } as unknown as File,
                        preview: previewUrl,
                        name: f.name,
                        sourcePath: f.path
                    };
                });
                console.log('[KioskUpload] Scanned photos preview sample:', scanned.slice(0, 3).map(p => p.preview));

                setPhotos(scanned);
                setFolders(result.folders || []);
                setCurrentPath(path);
                setViewState('gallery');
            } else {
                alert("Error al leer directorio.");
                setViewState('drive_selection'); // fallback
            }
        } catch (e) {
            console.error(e);
            alert("Error leyendo la ruta.");
            setViewState('drive_selection');
        }
    };

    const handleDriveSelect = (drive: Drive) => {
        const path = drive.mountpoints[0]?.path;
        if (!path) return;

        // Reset navigation stack
        setHistory([]);
        setSelectedPhotosMap(new Map()); // Optional: Clear selection on new drive? Or keep?
        // Let's clear to avoid mixing drives.
        loadPath(path);
    };

    const handleEnterFolder = (folderPath: string) => {
        setHistory(prev => [...prev, currentPath]);
        loadPath(folderPath);
    };

    const handleNavigateBack = () => {
        if (history.length === 0) {
            // Back to Drive Selection
            setViewState('drive_selection');
            setDrives([]); // Will re-scan if they click USB again or we can keep them?
            // Actually nice to keep drives but refresh? Let's go to drive_selection view.
            handleStartUsb(); // Refresh drives
            return;
        }

        const prevPath = history[history.length - 1];
        setHistory(prev => prev.slice(0, -1));
        loadPath(prevPath);
    };



    // --- HEIC Processing Logic ---
    useEffect(() => {
        const processHeics = async () => {
            const heicsToProcess = photos.filter(p =>
                (p.name.toLowerCase().endsWith('.heic') || p.name.toLowerCase().endsWith('.heif')) &&
                p.preview.startsWith('local-media://')
            );

            if (heicsToProcess.length === 0) return;

            // Process one by one
            for (const photo of heicsToProcess) {
                try {
                    console.log('Converting HEIC thumbnail for:', photo.name);
                    const res = await fetch(photo.preview);
                    const blob = await res.blob();

                    // heic2any returns Blob or Blob[]
                    const heic2any = (await import('heic2any')).default;
                    const convertedBlob = await heic2any({
                        blob,
                        toType: 'image/jpeg',
                        quality: 0.8 // Thumbnail quality
                    });

                    const finalBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
                    const jpegUrl = URL.createObjectURL(finalBlob);

                    setPhotos(prev => prev.map(p =>
                        p.id === photo.id ? { ...p, preview: jpegUrl } : p
                    ));

                } catch (err) {
                    console.error('Error processing HEIC:', photo.name, err);
                }
            }
        };

        if (viewState === 'gallery') {
            processHeics();
        }
    }, [photos.length, viewState]); // Use length to trigger on load, but check content inside

    // --- Selection Logic ---
    const toggleSelect = useCallback((photo: Photo) => {
        setSelectedPhotosMap(prev => {
            const newMap = new Map(prev);
            if (newMap.has(photo.id)) {
                newMap.delete(photo.id);
            } else {
                newMap.set(photo.id, photo);
            }
            return newMap;
        });
    }, []);

    const selectAllInView = () => {
        const newMap = new Map(selectedPhotosMap);
        photos.forEach(p => newMap.set(p.id, p));
        setSelectedPhotosMap(newMap);
    };

    const deselectAll = () => {
        setSelectedPhotosMap(new Map());
    };

    // --- Bulk Quantity & Delete Logic (Ported from PhotoUpload) ---
    const updateQuantity = (delta: number) => {
        setSelectedPhotosMap(prev => {
            const newMap = new Map(prev);
            // Iterate over selected items
            newMap.forEach((photo, id) => {
                const currentQty = photo.quantity || 1;
                const newQty = Math.max(1, currentQty + delta);
                newMap.set(id, { ...photo, quantity: newQty });
            });
            return newMap;
        });
    };

    const removeSelectedPhotos = () => {
        if (!showDeleteConfirm) {
            setShowDeleteConfirm(true);
            setTimeout(() => setShowDeleteConfirm(false), 3000);
            return;
        }

        // Remove from the main photos list (Visual Delete)
        setPhotos(prev => prev.filter(p => !selectedPhotosMap.has(p.id)));

        // Clear Selection
        setSelectedPhotosMap(new Map());
        setShowDeleteConfirm(false);
    };

    // --- Editor Integration ---
    const handleEditClick = async (photo: Photo) => {
        if (!photo.file.size && (photo.file as any).path) {
            setIsProcessing(true);
            try {
                // STRIP THUMBNAIL PARAM TO GET FULL RES FOR EDITING
                const fullResUrl = photo.preview.split('?')[0];
                const res = await fetch(fullResUrl);
                if (!res.ok) throw new Error("Failed to fetch local file");

                const blob = await res.blob();

                // Check if HEIC
                const isHeic = photo.name.toLowerCase().endsWith('.heic') || photo.name.toLowerCase().endsWith('.heif');

                let finalFile = new File([blob], photo.name, { type: res.headers.get('content-type') || 'image/jpeg' });
                let finalPreview = photo.preview;

                if (isHeic) {
                    console.log('Converting HEIC for editing...');
                    // Use heic2any on client to avoid server limitations/issues
                    try {
                        const heic2any = (await import('heic2any')).default;
                        const convertedBlob = await heic2any({
                            blob: blob,
                            toType: 'image/jpeg',
                            quality: 1.0 // High quality for editing
                        });

                        const finalBlob = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
                        finalPreview = URL.createObjectURL(finalBlob);

                        finalFile = new File(
                            [finalBlob],
                            photo.name.replace(/\.heic$/i, '.jpg').replace(/\.heif$/i, '.jpg'),
                            { type: 'image/jpeg' }
                        );

                    } catch (e) {
                        console.error("heic2any failed:", e);
                        throw new Error("No se pudo convertir la imagen HEIC: " + (e as any).message);
                    }
                }

                const hydratedPhoto = {
                    ...photo,
                    file: finalFile,
                    preview: finalPreview,
                    name: finalFile.name // Ensure name matches file name (e.g. .jpg)
                };

                // Update in view
                setPhotos(prev => prev.map(p => p.id === photo.id ? hydratedPhoto : p));
                // Update in selection map if exists
                if (selectedPhotosMap.has(photo.id)) {
                    const newMap = new Map(selectedPhotosMap);
                    newMap.set(photo.id, hydratedPhoto);
                    setSelectedPhotosMap(newMap);
                }

                setEditingPhoto(hydratedPhoto);
            } catch (e) {
                console.error("Error loading image for editing:", e);
                alert("Error al cargar la imagen para edición.");
            } finally {
                setIsProcessing(false);
            }
        } else {
            setEditingPhoto(photo);
        }
    };

    const handleSaveEdit = (editParams: any, previewUrl: string) => {
        const updatePhoto = (p: Photo) => ({
            ...p,
            preview: previewUrl,
            editParams: { ...p.editParams, ...editParams }
        });

        // Update view
        setPhotos(prev => prev.map(p => p.id === editingPhoto?.id ? updatePhoto(p) : p));

        // Update selection and Auto-select
        const newMap = new Map(selectedPhotosMap);
        if (editingPhoto) {
            newMap.set(editingPhoto.id, updatePhoto(editingPhoto));
        }
        setSelectedPhotosMap(newMap);

        setEditingPhoto(null);
    };

    // --- Batch Edit Logic (Live-Sync) ---
    const handleBatchApply = (field: keyof EditParams, value: any) => {
        // 1. Update main photos array
        setPhotos(prev => prev.map(p => {
            if (selectedPhotosMap.has(p.id)) {
                return {
                    ...p,
                    editParams: { ...p.editParams, [field]: value } as EditParams
                };
            }
            return p;
        }));

        // 2. Update selection map
        setSelectedPhotosMap(prev => {
            const newMap = new Map(prev);
            newMap.forEach((p, id) => {
                newMap.set(id, {
                    ...p,
                    editParams: { ...p.editParams, [field]: value } as EditParams
                });
            });
            return newMap;
        });

        // 3. LIVE-LINK: Inject change into active editor
        if (editingPhoto && selectedPhotosMap.has(editingPhoto.id)) {
            setEditingPhoto(prev => ({
                ...prev!,
                editParams: { ...prev!.editParams, [field]: value } as EditParams
            }));
        }
    };

    // --- Pagination State ---
    // --- Pagination State ---
    // --- Pagination / Auto-Load State ---
    const [visibleLimit, setVisibleLimit] = useState(0);
    const [isLoadingGrid, setIsLoadingGrid] = useState(false); // Explicit state for control
    const BATCH_SIZE = 12; // Adjusted batch size

    // Reset and Auto-Load when photos change
    useEffect(() => {
        if (photos.length > 0) {
            setVisibleLimit(0);
            setIsLoadingGrid(true); // Start loading UI

            const loadInterval = setInterval(() => {
                setVisibleLimit(prev => {
                    const next = prev + BATCH_SIZE;
                    if (next >= photos.length) {
                        clearInterval(loadInterval);

                        // Wait a moment at 100% before closing execution
                        setTimeout(() => {
                            setIsLoadingGrid(false);
                        }, 800); // 0.8s Delay at 100%

                        return photos.length;
                    }
                    return next;
                });
            }, 60);

            return () => clearInterval(loadInterval);
        } else {
            setVisibleLimit(0);
            setIsLoadingGrid(false);
        }
    }, [photos]);

    // Merge selection state (quantity, edits) into the specific photos being displayed
    // This ensures the Grid shows accurate badges (Quantity, Edit) from the Map
    const visiblePhotos = photos.slice(0, visibleLimit).map(p => {
        const selected = selectedPhotosMap.get(p.id);
        if (selected) {
            return {
                ...p,
                quantity: selected.quantity || 1,
                editParams: selected.editParams || p.editParams
            };
        }
        return p;
    });

    // Ensure 100% is displayed correctly
    const progressPercentage = photos.length > 0
        ? Math.round((visibleLimit / photos.length) * 100)
        : 0;


    // Disabled manual scroll handler for pagination (now auto-loads)
    const handleScroll = () => { };


    // --- Submission ---
    const handleContinue = async () => {
        const allSelectedPhotos = Array.from(selectedPhotosMap.values());
        const selectedCount = allSelectedPhotos.length;

        if (selectedCount === 0) {
            setWarningMessage('Debes seleccionar al menos una foto');
            return;
        }

        // Validaciones de Cantidad (Ported from PhotoUpload)
        if (selectedSize?.isAlbum) {
            let minPhotos = 10;
            if (selectedSize.id === 'album_15x15_instant') minPhotos = 20;
            else if (selectedSize.id === 'album_15x20_instant' || selectedSize.id === 'album_20x20_lab' || selectedSize.id === 'album_20x30_lab') minPhotos = 12;

            if (selectedCount < minPhotos) {
                setWarningMessage(`Para crear este álbum necesitas seleccionar al menos ${minPhotos} fotos.`);
                return;
            }
        }

        // Validar cantidad mínima para calendarios 10x15
        if (selectedSize && (selectedSize.id === 'calendar_10x15' || selectedSize.id === 'calendar_10x15_lab') && selectedCount < 12) {
            setWarningMessage('Para crear el calendario 10x15 necesitas seleccionar al menos 12 fotos.');
            return;
        }

        // VALIDACIÓN PARA PRODUCTOS "PARES" (Collage y Overlay 10x15)
        if (selectedSize?.id === 'kiosco_collage' && selectedCount < 4) {
            setWarningMessage('Para el Collage 10x15 (Pack Par), debes seleccionar al menos 4 fotos.');
            return;
        }

        if (selectedSize?.id === 'overlay_10x15' && selectedCount < 2) {
            setWarningMessage('Para el Overlay 10x15 (Pack Par), debes seleccionar al menos 2 fotos.');
            return;
        }

        if (selectedSize && isEvenOnlySize(selectedSize.id)) {
            const totalPrints = allSelectedPhotos.reduce((sum, p) => sum + (p.quantity || 1), 0);
            if (totalPrints % 2 !== 0) {
                setWarningMessage('Este formato requiere una cantidad par de fotos (2, 4, 6, etc.)\n(Total actual: ' + totalPrints + ')');
                return;
            }
        }

        setIsProcessing(true);
        try {
            // Filter and flatten selections
            const finalSelectedPhotos: Photo[] = [];
            selectedPhotosMap.forEach(photo => {
                if (photo.file) finalSelectedPhotos.push(photo);
            });

            if (finalSelectedPhotos.length === 0) {
                alert("Selecciona al menos una foto");
                setIsProcessing(false);
                return;
            }

            // Hydrate and PROCESS all selected files
            const finalPhotos = await Promise.all(finalSelectedPhotos.map(async p => {
                let fileToUpload = p.file;

                // 1. Hydrate if missing (Kiosk mode specific)
                if (!fileToUpload.size && (fileToUpload as any).path) {
                    try {
                        const fullResUrl = p.preview.split('?')[0] + `?nocache=${Date.now()}`;
                        const res = await fetch(fullResUrl);
                        const blob = await res.blob();
                        fileToUpload = new File([blob], p.name, { type: res.headers.get('content-type') || 'image/jpeg' });
                    } catch (err) {
                        console.error("Failed to hydrate file for upload:", p.name, err);
                        throw err;
                    }
                }

                // 2. PROCESS EFFECTS (Burn-in) if needed
                if (p.editParams && (p.editParams.filter || p.editParams.margin || p.editParams.background || p.editParams.rotation || p.editParams.crop)) {
                    try {
                        console.log("Processing effects for:", p.name);
                        try {
                            const imageUrl = URL.createObjectURL(fileToUpload);
                            const blob = await generateCompositeImage(imageUrl, p.editParams);
                            URL.revokeObjectURL(imageUrl);

                            if (blob) {
                                fileToUpload = new File([blob], p.name, { type: 'image/jpeg', lastModified: Date.now() });
                            }
                        } catch (err) {
                            console.error("Error burning effects for", p.name, err);
                        }
                        // Clear params so server doesn't get confused or double apply (though server likely ignores them)
                        // But importantly, the file is now "The Edited Version".
                    } catch (err) {
                        console.error("Failed to burn-in effects:", p.name, err);
                        // Fallback to original if processing fails? Or throw?
                        // Let's log and continue with original but warn?
                    }
                }

                return { ...p, file: fileToUpload, editParams: undefined };
            }));

            onPhotosUploaded(finalPhotos);
        } catch (e) {
            console.error("Error preparando archivos", e);
            alert("Error procesando archivos. Intenta nuevamente.");
        } finally {
            setIsProcessing(false);
        }
    };

    return (
        <div className="min-h-screen bg-white px-8 py-12 relative flex flex-col">
            <div className="max-w-6xl mx-auto w-full flex-1 flex flex-col">
                {/* Header */}
                <div className="flex items-center justify-between mb-8">
                    <button
                        onClick={() => {
                            if (viewState === 'gallery') {
                                // If inside a folder (history > 0), go back
                                if (history.length > 0) {
                                    handleNavigateBack();
                                } else {
                                    // Root -> Back to Drive Selection
                                    setViewState('drive_selection');
                                    setSelectedPhotosMap(new Map());
                                    setPhotos([]);
                                }
                            } else if (viewState === 'drive_selection' || viewState === 'bluetooth') {
                                setViewState('idle');
                                setDrives([]);
                            } else {
                                onBack();
                            }
                        }}
                        className="flex items-center gap-2 text-[#2D3A52] hover:text-brand-600 transition-colors duration-200 whitespace-nowrap"
                    >
                        <i className="ri-arrow-left-line text-xl"></i>
                        <span className="text-lg font-medium">
                            {viewState === 'gallery' && history.length > 0 ? 'Subir Nivel' : 'Volver'}
                        </span>
                    </button>

                    <div className="text-center flex-1">
                        <h1 className="text-3xl font-bold text-[#2D3A52] mb-2">Modo Kiosco</h1>
                        <p className="text-lg text-[#2D3A52]/70 overflow-hidden text-ellipsis whitespace-nowrap px-4">
                            {viewState === 'idle' && 'Selecciona el método de entrada'}
                            {viewState === 'drive_selection' && 'Selecciona la unidad USB'}
                            {viewState === 'bluetooth' && 'Carga por Bluetooth'}
                            {viewState === 'gallery' && (
                                <span title={currentPath} className="font-mono text-base">
                                    {currentPath}
                                </span>
                            )}
                        </p>
                    </div>
                    <div className="w-24"></div>
                </div>

                {/* HEIC Processing Queue */}
                <div className="hidden">
                    {/* We use a specialized useEffect for processing instead of rendering elements */}
                </div>

                {/* Content Area */}
                <div className="flex-1 flex flex-col min-h-0"> {/* Added min-h-0 for flex scrolling */}

                    {/* View: IDLE (Source Selection) */}
                    {viewState === 'idle' && (
                        <div className="grid grid-cols-2 gap-8 max-w-4xl mx-auto w-full mt-12">
                            <button
                                onClick={handleStartUsb}
                                className="flex flex-col items-center justify-center p-12 bg-[#F0F7FA] border-3 border-[#CEDFE7] hover:border-brand-500 rounded-3xl transition-all group hover:bg-brand-500/5"
                            >
                                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mb-6 shadow-lg group-hover:scale-110 transition-transform">
                                    <i className="ri-usb-line text-5xl text-brand-600"></i>
                                </div>
                                <span className="text-2xl font-bold text-[#2D3A52]">USB / Memoria</span>
                            </button>

                            <button
                                onClick={() => setViewState('bluetooth')}
                                className="flex flex-col items-center justify-center p-12 bg-[#F0F7FA] border-3 border-[#CEDFE7] hover:border-brand-500 rounded-3xl transition-all group hover:bg-brand-500/5"
                            >
                                <div className="w-24 h-24 bg-white rounded-full flex items-center justify-center mb-6 shadow-lg group-hover:scale-110 transition-transform">
                                    <i className="ri-bluetooth-line text-5xl text-brand-600"></i>
                                </div>
                                <span className="text-2xl font-bold text-[#2D3A52]">Bluetooth</span>
                            </button>
                        </div>
                    )}

                    {/* View: LOADING */}
                    {(viewState === 'scanning_drives' || viewState === 'scanning_files') && (
                        <div className="flex-1 flex flex-col items-center justify-center">
                            <div className="w-20 h-20 border-4 border-brand-500 border-t-transparent rounded-full animate-spin mb-8"></div>
                            <h3 className="text-2xl font-bold text-[#2D3A52]">
                                {viewState === 'scanning_drives' ? 'Buscando dispositivos...' : 'Leyendo contenido...'}
                            </h3>
                        </div>
                    )}

                    {/* View: DRIVE SELECTION */}
                    {viewState === 'drive_selection' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 max-w-5xl mx-auto w-full mt-8">
                            {drives.map((drive, idx) => (
                                <button
                                    key={idx}
                                    onClick={() => handleDriveSelect(drive)}
                                    className="flex items-center gap-6 p-6 bg-white border-2 border-[#CEDFE7] hover:border-[#D75F1E] rounded-2xl shadow-sm hover:shadow-md transition-all text-left group"
                                >
                                    <div className="w-16 h-16 bg-[#F0F7FA] rounded-xl flex items-center justify-center group-hover:bg-brand-500/10 transition-colors">
                                        <i className="ri-hard-drive-2-line text-3xl text-[#2D3A52] group-hover:text-brand-600"></i>
                                    </div>
                                    <div>
                                        <h3 className="text-lg font-bold text-[#2D3A52]">{drive.label || 'Sin Nombre'}</h3>
                                        <p className="text-sm text-[#2D3A52]/60 font-mono mt-1">{drive.mountpoints[0]?.path}</p>
                                    </div>
                                </button>
                            ))}
                        </div>
                    )}

                    {/* View: GALLERY (Photo Selection) */}
                    {viewState === 'gallery' && (
                        <div className="flex flex-col h-full min-h-0">
                            {/* Toolbar */}
                            <div className="bg-[#F0F7FA] rounded-xl p-4 mb-4 flex items-center justify-between sticky top-0 z-20 shadow-sm border border-[#CEDFE7]">
                                <div className="flex items-center gap-4">
                                    <button onClick={selectAllInView} className="text-sm font-medium text-[#2D3A52] hover:text-[#D75F1E] flex items-center gap-1">
                                        <i className="ri-checkbox-multiple-line"></i> Seleccionar Vista
                                    </button>
                                    <div className="w-px h-4 bg-[#CEDFE7]"></div>
                                    <button onClick={deselectAll} className="text-sm font-medium text-[#2D3A52] hover:text-brand-600 flex items-center gap-1">
                                        <i className="ri-checkbox-blank-line"></i> Limpiar Todo
                                    </button>
                                </div>

                                {/* Center: Batch Edit Actions */}
                                {selectedPhotosMap.size > 0 && (
                                    <div className="mx-4">
                                        <BatchEditToolbar
                                            onFilterChange={(v) => handleBatchApply('filter', v)}
                                            onBackgroundChange={(v) => handleBatchApply('background', v)}
                                            onMarginChange={(v) => handleBatchApply('margin', v)}
                                            theme="light"
                                        />
                                    </div>
                                )}

                                <div className="flex items-center gap-4">
                                    <span className="font-bold text-[#2D3A52] text-lg">
                                        {Array.from(selectedPhotosMap.values()).reduce((sum, p) => sum + (p.quantity || 1), 0)} <span className="font-normal text-sm text-[#2D3A52]/70">copias</span>
                                    </span>
                                    <button
                                        onClick={handleContinue}
                                        disabled={selectedPhotosMap.size === 0}
                                        className={`
                                    px-6 py-2 rounded-lg font-bold shadow-md transition-all flex items-center gap-2
                                    ${selectedPhotosMap.size > 0
                                                ? 'bg-brand-500 text-white hover:bg-brand-600 hover:scale-105'
                                                : 'bg-gray-200 text-gray-400 cursor-not-allowed'}
                                `}
                                    >
                                        Continuar <i className="ri-arrow-right-line"></i>
                                    </button>
                                </div>
                            </div>

                            {/* FOLDERS & GRID - SCROLL CONTAINER */}
                            <div
                                className="flex-1 bg-gray-50 rounded-2xl border border-[#CEDFE7] p-4 overflow-y-auto relative"
                                onScroll={handleScroll}
                            >
                                {/* Folders Section */}
                                {folders.length > 0 && (
                                    <div className="mb-6">
                                        <h4 className="text-sm font-semibold text-[#2D3A52]/70 mb-3 uppercase tracking-wider">Carpetas</h4>
                                        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-4">
                                            {folders.map((folder, idx) => (
                                                <button
                                                    key={idx}
                                                    onClick={() => handleEnterFolder(folder.path)}
                                                    className="flex flex-col items-center p-4 bg-white border border-[#CEDFE7] hover:border-brand-500 rounded-xl hover:shadow-md transition-all group"
                                                >
                                                    <i className="ri-folder-3-fill text-4xl text-[#FFB020] group-hover:text-[#FFC040] mb-2"></i>
                                                    <span className="text-sm font-medium text-[#2D3A52] text-center break-all line-clamp-2 leading-tight">
                                                        {folder.name}
                                                    </span>
                                                </button>
                                            ))}
                                        </div>
                                    </div>
                                )}

                                {/* Photos Grid */}
                                {photos.length > 0 ? (
                                    <div className="flex-1 min-h-0 overflow-y-auto">
                                        <PhotoGrid
                                            photos={visiblePhotos}
                                            aspectRatio={selectedSize ? (selectedSize.width / selectedSize.height) : 1}
                                            onEdit={handleEditClick} // Opens Modal
                                            onDelete={() => { }} // Not strictly "Delete file" in Kiosk, maybe deselect?
                                            selectedIds={new Set(selectedPhotosMap.keys())}
                                            onToggleSelect={toggleSelect}
                                        />
                                    </div>
                                ) : (
                                    <div className="text-center py-12 text-[#2D3A52]/50">
                                        {folders.length === 0 ? 'Carpeta vacía' : 'No hay imágenes en este nivel'}
                                    </div>
                                )}
                            </div>
                        </div>
                    )}
                    {/* View: BLUETOOTH */}
                    {viewState === 'bluetooth' && (
                        <BluetoothUploadView
                            onBack={() => setViewState('idle')}
                            onPhotosReceived={(received) => {
                                setPhotos(received);
                                setViewState('gallery');
                                // Determine folder structure or current path context if needed
                                setCurrentPath('Bluetooth Import');
                                setFolders([]);
                                // Auto-select all received?
                                const newMap = new Map();
                                received.forEach(p => newMap.set(p.id, p));
                                setSelectedPhotosMap(newMap);
                            }}
                        />
                    )}
                </div>

                {/* Loading Grid Overlay (Premium Modal) */}
                {isLoadingGrid && (
                    <div className="absolute inset-0 bg-white/90 backdrop-blur-md z-[60] flex flex-col items-center justify-center rounded-2xl transition-all duration-300">
                        <div className="bg-white p-8 rounded-3xl shadow-[0_20px_50px_rgba(0,0,0,0.1)] border border-gray-100 max-w-sm w-full text-center relative overflow-hidden">
                            {/* Decoration Circle */}
                            <div className="absolute -top-10 -right-10 w-32 h-32 bg-brand-50 rounded-full opacity-50 blur-2xl"></div>

                            <div className="w-16 h-16 bg-brand-50 rounded-full flex items-center justify-center mx-auto mb-6 relative z-10">
                                <i className="ri-gallery-upload-line text-3xl text-brand-500 animate-pulse"></i>
                            </div>

                            <h3 className="text-xl font-black text-[#2D3A52] mb-2 uppercase tracking-wide">Cargando Galería</h3>
                            <p className="text-gray-400 text-xs font-bold mb-6">Por favor espera mientras preparamos tus fotos...</p>

                            <div className="w-full bg-gray-100 rounded-full h-3 overflow-hidden relative">
                                <div
                                    className="h-full bg-gradient-to-r from-brand-400 to-brand-600 rounded-full shadow-lg transition-all duration-150 ease-linear"
                                    style={{ width: `${progressPercentage}%` }}
                                ></div>
                            </div>

                            <div className="flex justify-between items-center mt-3 px-1">
                                <span className="text-[10px] font-bold text-gray-400 uppercase tracking-wider">{Math.min(visibleLimit, photos.length)} / {photos.length} FOTOS</span>
                                <span className="text-xs font-black text-brand-600">{progressPercentage}%</span>
                            </div>
                        </div>
                    </div>
                )}

                {/* Modal No USB */}
                {showNoUSBErr && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-8 max-w-md mx-4 text-center">

                            <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mx-auto mb-4">
                                <i className="ri-usb-line text-red-600 text-3xl"></i>
                            </div>
                            <h3 className="text-xl font-bold text-[#2D3A52] mb-2">No se encontraron unidades</h3>
                            <p className="text-[#2D3A52]/70 mb-6">
                                Conecta una memoria USB y vuelve a intentarlo.
                            </p>
                            <button
                                onClick={() => setShowNoUSBErr(false)}
                                className="bg-[#2D3A52] text-white py-3 px-6 rounded-xl font-medium hover:bg-[#2D3A52]/90 transition-colors"
                            >
                                Entendido
                            </button>
                        </div>
                    </div>
                )}

                {/* Modal Editor */}
                {/* Modal Editor */}
                {editingPhoto && (
                    selectedSize?.category === 'overlay' ? (
                        <OverlayEditorModal
                            photos={photos} // Pass complete list for internal navigation
                            size={selectedSize}
                            onClose={() => setEditingPhoto(null)}
                            onSave={(files) => {
                                // Unified handler for File | File[]
                                // We need to update the photos in the list with these new files
                                const fileArray = Array.isArray(files) ? files : [files];

                                // For Overlays, we might be replacing multiple photos or just one.
                                // Simplest logic: If it returns files, assume they are the new versions of the photos in the same order?
                                // OR, if OverlayEditor returns specifically named files, we match them?
                                // Current OverlayEditor implementation returns a file for EACH photo in the input array.
                                // So we should update ALL photos.

                                const newPhotos = [...photos];
                                fileArray.forEach((file, idx) => {
                                    // Assuming files correspond to photos indices if we passed the whole array
                                    // This is risky if sorting changes. 
                                    // But OverlayEditorModal uses the passed `photos` array order.
                                    if (newPhotos[idx]) {
                                        newPhotos[idx] = {
                                            ...newPhotos[idx],
                                            file: file,
                                            preview: URL.createObjectURL(file), // Update preview
                                            isEdited: true
                                        };
                                    }
                                });
                                setPhotos(newPhotos);
                                setEditingPhoto(null);
                            }}
                        />
                    ) : (

                        <ImageEditorModal
                            photo={editingPhoto}
                            aspectRatio={selectedSize && selectedSize.width && selectedSize.height ? (selectedSize.width / selectedSize.height) : undefined}
                            onClose={() => setEditingPhoto(null)}
                            onSave={handleSaveEdit}
                        />
                    )
                )}
                {/* Floating Quantity Control Bar (Ported from PhotoUpload) */}
                {selectedPhotosMap.size > 0 && (
                    <div className="fixed top-6 left-1/2 -translate-x-1/2 bg-[#2D3A52]/90 text-white px-4 sm:px-8 py-3 sm:py-5 rounded-2xl sm:rounded-[2.5rem] shadow-[0_20px_50px_rgba(0,0,0,0.3)] flex flex-col sm:flex-row items-center gap-3 sm:gap-8 z-[115] animate-in fade-in slide-in-from-top-8 duration-500 border border-white/10 backdrop-blur-xl w-[90vw] sm:w-auto">
                        <div className="flex items-center gap-3 sm:gap-4 border-b sm:border-b-0 sm:border-r border-white/20 pb-2 sm:pb-0 sm:pr-8 w-full sm:w-auto justify-center">
                            <div className="w-8 h-8 sm:w-10 sm:h-10 bg-brand-500 rounded-lg sm:rounded-2xl flex items-center justify-center font-black text-sm sm:text-lg shadow-lg rotate-3">
                                {selectedPhotosMap.size}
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
                                        const values = Array.from(selectedPhotosMap.values());
                                        if (values.length === 0) return 1;
                                        const firstQty = values[0]?.quantity || 1;
                                        const allSame = values.every(p => (p.quantity || 1) === firstQty);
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

                        <div className="flex items-center gap-2 sm:gap-4 w-full sm:w-auto justify-center">
                            <BatchEditToolbar
                                onFilterChange={(v) => handleBatchApply('filter', v)}
                                onBackgroundChange={(v) => handleBatchApply('background', v)}
                                onMarginChange={(v) => handleBatchApply('margin', v)}
                                theme="dark"
                            />

                            <button
                                onClick={(e) => { e.stopPropagation(); removeSelectedPhotos(); }}
                                className={`group flex items-center justify-center transition-all duration-300 active:scale-95 shadow-lg border relative overflow-hidden ${showDeleteConfirm
                                    ? 'w-32 sm:w-40 h-10 sm:h-12 bg-red-600 border-red-700 text-white rounded-xl sm:rounded-2xl px-4'
                                    : 'w-10 h-10 sm:w-12 sm:h-12 bg-red-100 hover:bg-red-500 text-red-600 hover:text-white rounded-xl sm:rounded-2xl border-red-200'
                                    }`}
                                title={showDeleteConfirm ? "Click para confirmar" : "Deseleccionar seleccionadas"}
                            >
                                {showDeleteConfirm ? (
                                    <div className="flex items-center gap-2 whitespace-nowrap animate-in fade-in slide-in-from-right-2 duration-300">
                                        <i className="ri-close-circle-line text-lg"></i>
                                        <span className="text-[10px] sm:text-xs font-black uppercase tracking-wider">¿Quitar?</span>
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
                                    setSelectedPhotosMap(new Map());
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
                {/* Processing Overlay */}
                {isProcessing && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white rounded-2xl p-8 text-center">
                            <div className="w-16 h-16 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
                                <i className="ri-loader-4-line text-white text-3xl animate-spin"></i>
                            </div>
                            <p className="text-lg font-medium text-[#2D3A52]">Procesando...</p>
                        </div>
                    </div>
                )}
            </div>

            {/* Warning Modal (Ported from PhotoUpload) */}
            {warningMessage && (
                <div className="fixed inset-0 bg-[#2D3A52]/80 backdrop-blur-sm flex items-center justify-center z-[110] px-4">
                    <div className="bg-white rounded-3xl shadow-2xl max-w-sm w-full overflow-hidden transform transition-all scale-100">
                        <div className="bg-brand-500 p-6 text-white text-center">
                            <div className="w-16 h-16 bg-white/20 rounded-full flex items-center justify-center mx-auto mb-4 border-2 border-white/30">
                                <i className="ri-error-warning-line text-3xl"></i>
                            </div>
                            <h3 className="text-xl font-black uppercase tracking-wider">¡Atención!</h3>
                        </div>
                        <div className="p-8 text-center">
                            <p className="text-[#2D3A52] font-medium leading-relaxed mb-8 whitespace-pre-line">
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
            )}
        </div>
    );
};

export default KioskUploadView;
