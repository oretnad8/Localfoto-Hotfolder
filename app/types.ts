export interface AlbumVariant {
    id: string;
    name: string;
    pages: number;
    price: number;
    visible: boolean;
}

export interface PromotionPack {
    qty: number;
    price: number;
}

export interface AlbumConfig {
    variants: AlbumVariant[];
    specialCoverRule?: 'window_5x8' | 'none';
    packs?: PromotionPack[];
}

export interface Size {
    id: string;
    name: string;
    dimensions: string;
    price: string;
    width: number;
    height: number;
    gradient: string;
    category?: string;
    requiresEven?: boolean;
    isCollage?: boolean;
    isOverlay?: boolean;
    isCalendar?: boolean;
    isPhotoStrip?: boolean;
    isAlbum?: boolean;
    albumConfig?: AlbumConfig;
    maxPhotos?: number;
}

export interface EditParams {
    rotation: number;
    scale: number;
    zoom?: number; // Added as per request
    brightness: number; // 0.5 to 1.5, default 1
    saturation: number; // 0.5 to 1.5, default 1
    contrast: number;   // 0.5 to 1.5, default 1
    fit: 'contain' | 'cover';
    crop?: { x: number; y: number; width: number; height: number }; // Output Crop (Pixels on Image)
    viewerCrop?: { x: number; y: number }; // UI State (Pan Offset)
    aspectRatio?: number;
    resize?: { width?: number; height?: number };
    // New optional fields
    filter?: 'original' | 'bw' | 'sepia';
    background?: 'white' | 'black' | 'blur';
    margin?: 0 | 5 | 10; // mm
    // Collage properties
    layoutId?: string;
    collageSlots?: Array<{
        id: string; // Slot ID or Index
        photoId?: string; // ID of the photo placed here
        file?: File;
        preview?: string;
        zoom?: number;
        pan?: { x: number; y: number };
    }>;
}

export interface Photo {
    id: string;
    name: string;
    preview: string;
    file: File;
    editParams?: EditParams;
    sourcePath?: string;
    quantity?: number;
    isEdited?: boolean;
}

export interface CartItem {
    id: number;
    size: Size;
    photos: Photo[];
    totalPhotos: number;
    subtotal: number;
}

export interface OrderItem {
    size: Size;
    photos: Array<{
        id: string;
        file?: File;
    }>;
}

export interface Order {
    id: string;
    items: CartItem[];
    total: number;
    totalPhotos: number;
    createdAt: Date;
    status: string;
    kiosk: {
        name: string;
        address: string;
    };
    customerName?: string;
    customerEmail?: string;
    paymentMethod?: string;
    paidAt?: Date;
    orderNumber?: number;
}

export interface PrinterStatus {
    Name: string;
    Model: string;
    Status: string;
    MediaType: string;
    MediaRemaining: number;
    LifeCounter: number;
    SerialNumber: string;
    FirmwareVersion: string;
    ColorDataVersion: string;
}
