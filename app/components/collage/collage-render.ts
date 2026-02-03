import { CollageLayout } from './layouts';
import { calculateImageGeometry, SlotComputedProps } from './collage-logic';

export type SlotRenderState = {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
    // We need the actual image HTMLImageElement or source url to draw
    // For off-screen rendering, passing the URL is easier
    previewUrl?: string;
};

export async function renderCollageToCanvas(
    canvas: HTMLCanvasElement,
    layout: CollageLayout,
    slots: Record<string, SlotRenderState>,
    width: number,
    height: number
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Reset Canvas
    canvas.width = width;
    canvas.height = height;

    // Fill Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    // Gutter configuration (Proportional? Or fixed px?)
    // User logic had fixed 4px gutter in previous version.
    // Ideally this should be configurable or percentage based for true resolution independence.
    // For now, let's keep it small or 0 if "seamless".
    // Let's assume a small fixed buffer relative to size? 
    // The previous code had `const gutter = 4`.
    // If output is 4000px, 4px is tiny. If output is 800px, 4px is visible.
    // Let's try to maintain the visual look. 
    // However, for simplified logic, we map slots 0-1.

    const gutter = Math.max(1, Math.round(width * 0.002)); // 0.2% gutter

    // Pre-load all images
    const imageCache: Record<string, HTMLImageElement> = {};
    const uniquePhotoIds = Array.from(new Set(Object.values(slots).map(s => s.photoId).filter(Boolean)));

    // We need to map photoId to URL. 
    // The slots state must provide the URL or we need a lookup.
    // Updated type SlotRenderState to include previewUrl.

    await Promise.all(
        Object.values(slots).map(async (slot) => {
            if (slot.previewUrl && !imageCache[slot.previewUrl]) {
                const img = new Image();
                img.crossOrigin = "anonymous";
                await new Promise<void>((resolve) => {
                    img.onload = () => resolve();
                    img.onerror = () => resolve(); // Don't block
                    img.src = slot.previewUrl!;
                });
                imageCache[slot.previewUrl] = img;
            }
        })
    );

    for (const slot of layout.slots) {
        const state = slots[slot.id];
        if (!state || !state.photoId || !state.previewUrl) continue;

        const img = imageCache[state.previewUrl];
        if (!img) continue;

        // Geometry: Slot Dimensions
        const sx = slot.x * width;
        const sy = slot.y * height;
        const sw = slot.w * width;
        const sh = slot.h * height;

        const drawX = sx + gutter;
        const drawY = sy + gutter;
        const drawW = Math.max(0, sw - (gutter * 2));
        const drawH = Math.max(0, sh - (gutter * 2));

        ctx.save();
        ctx.beginPath();
        ctx.rect(drawX, drawY, drawW, drawH);
        ctx.clip(); // Masking

        // Shared Math Logic
        const geom = calculateImageGeometry(
            drawW,
            drawH,
            img.naturalWidth,
            img.naturalHeight,
            state.zoom,
            state.rotation,
            state.pan
        );

        // Center of Slot
        const slotCenterX = drawX + drawW / 2;
        const slotCenterY = drawY + drawH / 2;

        // Apply Calculated Pan Offset
        const imgCenterX = slotCenterX + geom.contentRect.x;
        const imgCenterY = slotCenterY + geom.contentRect.y;

        // Translate to Image Center & Rotate
        ctx.translate(imgCenterX, imgCenterY);
        ctx.rotate((state.rotation * Math.PI) / 180);

        // Draw Centered
        ctx.drawImage(img, -geom.contentRect.w / 2, -geom.contentRect.h / 2, geom.contentRect.w, geom.contentRect.h);

        ctx.restore();
    }
}
