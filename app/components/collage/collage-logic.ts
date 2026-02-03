
/**
 * pure shared logic for Collage WYSIWYG
 * Normalized values are relative to the SLOT dimensions (0.0 - 1.0)
 */

export interface Dimensions {
    width: number;
    height: number;
}

export interface Point {
    x: number;
    y: number;
}

export interface SlotComputedProps {
    slotRect: { x: number, y: number, w: number, h: number }; // Relative to Container
    contentRect: { w: number, h: number, x: number, y: number }; // Pixel values relative to Slot Center
    // For Debug / Constraints
    scales: { base: number, combined: number };
    limits: { x: number, y: number }; // Normalized limits
}

/**
 * Calculates the exact rendered dimensions of an image in 'cover' mode,
 * including zoom and rotation adjustments.
 */
export function calculateImageGeometry(
    slotW: number,
    slotH: number,
    naturalW: number,
    naturalH: number,
    zoom: number,
    rotation: number,
    pan: Point
): SlotComputedProps {

    // 1. Determine Effective Aspect Ratio
    const isRotated = Math.abs(rotation) % 180 === 90;
    const effNaturalW = isRotated ? naturalH : naturalW;
    const effNaturalH = isRotated ? naturalW : naturalH;

    if (slotW === 0 || slotH === 0 || effNaturalH === 0) {
        return {
            slotRect: { x: 0, y: 0, w: slotW, h: slotH },
            contentRect: { w: 0, h: 0, x: 0, y: 0 },
            scales: { base: 1, combined: 1 },
            limits: { x: 0, y: 0 }
        };
    }

    const imgRatio = effNaturalW / effNaturalH;
    const slotRatio = slotW / slotH;

    // 2. Base Scale (Cover Logic)
    // If image is "wider" than slot, height dictates scale.
    // If image is "talller" than slot, width dictates scale.
    let baseW, baseH;

    if (imgRatio > slotRatio) {
        // Image is wider: Match Height
        baseH = slotH;
        baseW = slotH * imgRatio;
    } else {
        // Image is taller: Match Width
        baseW = slotW;
        baseH = slotW / imgRatio;
    }

    const renderW = baseW * zoom;
    const renderH = baseH * zoom;

    // 4. Calculate PHYSICAL dimensions for the raw image (before rotation)
    // If rotated 90/270, the slot-covering Width/Height must be swapped back
    // to match the original image aspect ratio.
    const physicalW = isRotated ? renderH : renderW;
    const physicalH = isRotated ? renderW : renderH;

    // 5. Calculate Normalized Restraints (Braking Logic)
    // The image must cover the slot.
    // Max movement is (VisualImageDim - SlotDim) / 2.
    // Normalized: (VisualImageDim - SlotDim) / 2 / SlotDim
    const maxPxX = (renderW - slotW) / 2;
    const maxPxY = (renderH - slotH) / 2;

    const limitX = maxPxX / slotW; // Normalized
    const limitY = maxPxY / slotH; // Normalized

    // 6. Apply Pan
    const clampedPanX = Math.max(-limitX, Math.min(limitX, pan.x));
    const clampedPanY = Math.max(-limitY, Math.min(limitY, pan.y));

    // 7. Calculate Final Pixel Offsets (Center-Relative)
    const pixelOffsetX = clampedPanX * slotW;
    const pixelOffsetY = clampedPanY * slotH;

    return {
        slotRect: { x: 0, y: 0, w: slotW, h: slotH },
        contentRect: {
            w: physicalW,
            h: physicalH,
            x: pixelOffsetX,
            y: pixelOffsetY
        },
        scales: {
            base: imgRatio > slotRatio ? (slotH / effNaturalH) : (slotW / effNaturalW),
            combined: zoom
        },
        limits: {
            x: limitX,
            y: limitY
        }
    };
}
