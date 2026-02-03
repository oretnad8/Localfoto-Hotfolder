import { LayoutSlot } from './layouts';
import { calculateImageGeometry } from './collage-logic';

export type StripSlotState = {
    photoId: string | null;
    zoom: number;
    pan: { x: number; y: number };
    rotation: number;
    previewUrl?: string;
};

export type StripData = {
    layoutId: string;
    slots: Record<string, StripSlotState>;
};

export async function renderPhotoStripToCanvas(
    canvas: HTMLCanvasElement,
    strips: StripData[],
    allLayouts: Record<string, LayoutSlot[]>,
    width: number,
    height: number
) {
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    // Reset Canvas (Target: 1800x2400)
    canvas.width = width;
    canvas.height = height;

    // Fill Background
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);

    const stripWidth = width / 4;
    const gutter = Math.max(1, Math.round(width * 0.002));

    // Pre-load images
    const imageCache: Record<string, HTMLImageElement> = {};
    const photoUrls = strips.flatMap(s => Object.values(s.slots).map(slot => slot.previewUrl)).filter((url): url is string => !!url);
    const uniqueUrls = Array.from(new Set(photoUrls));

    await Promise.all(
        uniqueUrls.map(async (url) => {
            const img = new Image();
            img.crossOrigin = "anonymous";
            await new Promise<void>((resolve) => {
                img.onload = () => resolve();
                img.onerror = () => resolve();
                img.src = url;
            });
            imageCache[url] = img;
        })
    );

    // Render each strip
    for (let i = 0; i < 4; i++) {
        const strip = strips[i];
        if (!strip) continue;

        const layoutSlots = allLayouts[strip.layoutId];
        if (!layoutSlots) continue;

        const stripOffsetX = i * stripWidth;

        for (const slot of layoutSlots) {
            const state = strip.slots[slot.id];
            if (!state || !state.photoId || !state.previewUrl) continue;

            const img = imageCache[state.previewUrl];
            if (!img) continue;

            // Slot Dimensions relative to whole canvas
            const sx = stripOffsetX + (slot.x * stripWidth);
            const sy = slot.y * height;
            const sw = slot.w * stripWidth;
            const sh = slot.h * height;

            const drawX = sx + gutter;
            const drawY = sy + gutter;
            const drawW = Math.max(0, sw - (gutter * 2));
            const drawH = Math.max(0, sh - (gutter * 2));

            ctx.save();
            ctx.beginPath();
            ctx.rect(drawX, drawY, drawW, drawH);
            ctx.clip();

            const geom = calculateImageGeometry(
                drawW,
                drawH,
                img.naturalWidth,
                img.naturalHeight,
                state.zoom,
                state.rotation,
                state.pan
            );

            const slotCenterX = drawX + drawW / 2;
            const slotCenterY = drawY + drawH / 2;
            const imgCenterX = slotCenterX + geom.contentRect.x;
            const imgCenterY = slotCenterY + geom.contentRect.y;

            ctx.translate(imgCenterX, imgCenterY);
            ctx.rotate((state.rotation * Math.PI) / 180);

            const isRotated = Math.abs(state.rotation) % 180 === 90;
            const finalDrawW = isRotated ? geom.contentRect.h : geom.contentRect.w;
            const finalDrawH = isRotated ? geom.contentRect.w : geom.contentRect.h;

            ctx.drawImage(img, -finalDrawW / 2, -finalDrawH / 2, finalDrawW, finalDrawH);
            ctx.restore();
        }

        // Draw strip separator line (visual only, for the 4-cut logic)
        if (i < 3) {
            ctx.strokeStyle = '#EEEEEE';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo((i + 1) * stripWidth, 0);
            ctx.lineTo((i + 1) * stripWidth, height);
            ctx.stroke();
        }
    }
}
