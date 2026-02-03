import React, { memo } from 'react';
import { Photo } from '../types';

interface PhotoGridProps {
    photos: Photo[];
    onEdit?: (photo: Photo) => void;
    onDelete?: (photoId: string) => void;
    selectedIds?: Set<string | number>;
    onToggleSelect?: (photo: Photo) => void;
    showEditBadge?: boolean;
    aspectRatio?: number;
}

// Memoized Individual Photo Item to prevent re-renders of the entire grid
const PhotoItem = memo(({
    photo,
    isSelected,
    isSelectionMode,
    isBulkSelectionActive,
    onEdit,
    onDelete,
    onToggleSelect,
    showEditBadge,
    aspectRatio
}: {
    photo: Photo,
    isSelected: boolean,
    isSelectionMode: boolean,
    isBulkSelectionActive: boolean,
    onEdit?: (photo: Photo) => void,
    onDelete?: (photoId: string) => void,
    onToggleSelect?: (photo: Photo) => void,
    showEditBadge: boolean,
    aspectRatio: number
}) => {
    return (
        <div
            style={{
                aspectRatio: aspectRatio || 1,
                contentVisibility: 'auto',
                containIntrinsicSize: `250px ${250 / (aspectRatio || 1)}px`
            }}
            className={`
                relative border-[3px] border-white rounded-md overflow-hidden shadow-md transition-all duration-200 group bg-gray-100
                ${isSelectionMode && isSelected ? 'ring-4 ring-brand-500 scale-95' : 'hover:shadow-lg'}
                ${isSelectionMode && !isSelected ? 'opacity-90 hover:opacity-100' : ''}
            `}
        >
            {/* Click Handling for Selection */}
            <div
                className="w-full h-full cursor-pointer relative overflow-hidden"
                onClick={() => onToggleSelect && onToggleSelect(photo)}
            >
                {/* Background Layer (Simulated for Thumbnails) */}
                <div className="absolute inset-0 z-0">
                    {photo.editParams?.background === 'white' && <div className="w-full h-full bg-white" />}
                    {photo.editParams?.background === 'black' && <div className="w-full h-full bg-black" />}
                    {photo.editParams?.background === 'blur' && (
                        <img
                            src={photo.preview}
                            className="w-full h-full object-cover blur-sm scale-110 opacity-70"
                        />
                    )}
                </div>

                {/* Main Image with Margin & Filter - Z-10 */}
                <div className="relative z-10 w-full h-full transition-all duration-300 pointer-events-none flex items-center justify-center overflow-hidden">
                    <div
                        className="w-full h-full flex items-center justify-center transition-transform duration-300 origin-center"
                        style={{ padding: photo.editParams?.margin ? `${photo.editParams.margin}%` : '0px' }}
                    >
                        <img
                            src={photo.preview}
                            alt={photo.name}
                            loading="eager"
                            decoding="async"
                            className="w-full h-full object-cover shadow-sm"
                            onLoad={(e) => {
                                const img = e.currentTarget;
                                const wrapper = img.parentElement; // The div with padding
                                if (!wrapper) return;

                                const isVertical = img.naturalHeight > img.naturalWidth;
                                // Only force rotation if we are in a horizontal container (aspectRatio > 1) AND image is vertical
                                if (aspectRatio > 1 && isVertical) {
                                    // Inverse aspect ratio dimensions for the wrapper
                                    wrapper.style.width = `${100 / aspectRatio}%`;
                                    wrapper.style.height = `${100 * aspectRatio}%`;
                                    wrapper.style.transform = 'rotate(-90deg)';
                                    // Ensure image covers the new wrapper dimensions
                                    img.style.objectFit = 'cover';
                                } else {
                                    wrapper.style.width = '100%';
                                    wrapper.style.height = '100%';
                                    wrapper.style.transform = '';
                                }
                            }}
                            style={{
                                filter: `
                                    brightness(${photo.editParams?.brightness || 1}) 
                                    contrast(${photo.editParams?.contrast || 1}) 
                                    saturate(${photo.editParams?.saturation !== undefined ? photo.editParams.saturation : 1}) 
                                    ${photo.editParams?.filter === 'sepia' ? 'sepia(1)' : ''}
                                    ${photo.editParams?.filter === 'bw' ? 'grayscale(1)' : ''}
                                `
                            }}
                        />
                    </div>
                </div>
            </div>

            {/* Selection Checkmark Overlay - Z-50 */}
            {isSelectionMode && isSelected && (
                <div className="absolute top-2 right-2 w-8 h-8 bg-brand-500 rounded-full flex items-center justify-center shadow-lg z-50 pointer-events-none">
                    <i className="ri-check-line text-white text-xl"></i>
                </div>
            )}

            {/* Quantity Badge - Z-50 */}
            {photo.quantity && photo.quantity > 1 && (
                <div className={`absolute bottom-2 ${photo.editParams ? 'left-10' : 'left-2'} bg-brand-500 text-white min-w-[24px] h-6 px-1.5 rounded-full flex items-center justify-center text-[15px] font shadow-lg z-[15] border border-white/20 transition-all duration-300 pointer-events-none`}>
                    {photo.quantity}
                </div>
            )}

            {/* Overlays / Buttons (Layer 2: Controls UI - Z-50) */}
            <div className="absolute inset-0 z-50 pointer-events-none">
                {/* Top Left: Edit Button */}
                {onEdit && !isBulkSelectionActive && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onEdit(photo);
                        }}
                        className="absolute top-2 left-2 w-8 h-8 bg-white/90 hover:bg-white text-[#2D3A52] rounded-full flex items-center justify-center shadow-md pointer-events-auto opacity-0 group-hover:opacity-100 transition-opacity transform hover:scale-110"
                        title="Editar"
                    >
                        <i className="ri-pencil-line"></i>
                    </button>
                )}

                {/* Bottom Right: Delete Button (Only if onDelete provided) */}
                {onDelete && (
                    <button
                        onClick={(e) => {
                            e.stopPropagation();
                            onDelete(photo.id.toString());
                        }}
                        className="absolute bottom-2 right-2 w-8 h-8 bg-white/90 hover:bg-red-50 text-red-600 rounded-full flex items-center justify-center shadow-md pointer-events-auto opacity-0 group-hover:opacity-100 transition-opacity transform hover:scale-110"
                        title="Eliminar"
                    >
                        <i className="ri-delete-bin-line"></i>
                    </button>
                )}

                {/* Info Badge */}
                {showEditBadge && photo.editParams && (
                    <div className="absolute bottom-2 left-2 pointer-events-none">
                        <span className="inline-flex items-center gap-1 text-[10px] bg-brand-500 text-white px-2 py-0.5 rounded-full font-bold uppercase shadow-sm">
                            <i className="ri-magic-line"></i>
                        </span>
                    </div>
                )}
            </div>
        </div>
    );
}, (prev, next) => {
    return (
        prev.photo.id === next.photo.id &&
        prev.isSelected === next.isSelected &&
        prev.isSelectionMode === next.isSelectionMode &&
        prev.isBulkSelectionActive === next.isBulkSelectionActive &&
        prev.photo.preview === next.photo.preview && // Check for preview updates
        prev.photo.quantity === next.photo.quantity && // Check quantity updates
        JSON.stringify(prev.photo.editParams) === JSON.stringify(next.photo.editParams) // Check editParams updates
    );
});

export default function PhotoGrid({
    photos,
    onEdit,
    onDelete,
    selectedIds,
    onToggleSelect,
    showEditBadge = true,
    aspectRatio = 1
}: PhotoGridProps) {

    const isSelectionMode = !!onToggleSelect;
    const isBulkSelectionActive = selectedIds ? selectedIds.size > 0 : false;

    return (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4 overflow-y-auto max-h-[60vh] p-2">
            {photos.map((photo: Photo) => (
                <PhotoItem
                    key={photo.id}
                    photo={photo}
                    isSelected={selectedIds ? selectedIds.has(photo.id) : false}
                    isSelectionMode={isSelectionMode}
                    isBulkSelectionActive={isBulkSelectionActive}
                    onEdit={onEdit}
                    onDelete={onDelete}
                    onToggleSelect={onToggleSelect}
                    showEditBadge={showEditBadge}
                    aspectRatio={aspectRatio}
                />
            ))}
        </div>
    );
}
