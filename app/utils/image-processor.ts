import { EditParams } from '../types';

/**
 * Utility to generate a composite image (Baking) on the Client Side.
 * Incorporates Background, Margins, and Filters into the final output file.
 */
export const generateCompositeImage = async (
    imageSrc: string,
    params: EditParams,
    outputSize?: { w: number, h: number }
): Promise<Blob> => {
    return new Promise((resolve, reject) => {
        const image = new Image();
        image.crossOrigin = 'anonymous';
        image.src = imageSrc;

        image.onload = () => {
            try {
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');

                if (!ctx) {
                    reject(new Error('Could not get canvas context'));
                    return;
                }

                // A. Dimensiones
                // Determine base width/height
                let targetWidth = image.naturalWidth;
                let targetHeight = image.naturalHeight;

                // Handle Rotation (Swapping dimensions if 90 or 270 degrees)
                const rotation = params.rotation || 0;
                const radians = (rotation * Math.PI) / 180;
                const isRotated90 = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;

                // If outputSize is provided, force it. Otherwise use natural size (swapped if rotated)
                if (outputSize) {
                    canvas.width = outputSize.w;
                    canvas.height = outputSize.h;
                } else {
                    if (isRotated90) {
                        canvas.width = targetHeight;
                        canvas.height = targetWidth;
                    } else {
                        canvas.width = targetWidth;
                        canvas.height = targetHeight;
                    }
                }

                const width = canvas.width;
                const height = canvas.height;

                // B. Capa 1 (Fondo)
                const bg = params.background || 'white';

                if (bg === 'white') {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, width, height);
                } else if (bg === 'black') {
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(0, 0, width, height);
                } else if (bg === 'blur') {
                    // Draw blurred background filling the canvas
                    ctx.save();
                    ctx.filter = 'blur(40px)';
                    // We draw the image identifying center. 
                    // To cover full canvas with blur:
                    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight) * 1.2;
                    const w = image.naturalWidth * scale;
                    const h = image.naturalHeight * scale;
                    ctx.drawImage(image, (width - w) / 2, (height - h) / 2, w, h);
                    ctx.restore(); // Remove blur
                }

                // DRAWING LOGIC (Using 2-stage approach: Draw Transformed Image -> Clip -> Filter)

                // 1. Setup Safe Area Clipping
                const marginVal = params.margin || 0;
                // Margin is strictly percentage of the *short edge* (as per layout logic)
                const isLandscape = width > height;
                const shortEdge = Math.min(width, height);
                // In Editor, we use 'margin' % of short edge.
                // marginVal is e.g. 5 or 10.
                const marginPx = (shortEdge * marginVal) / 100;

                const safeX = marginPx;
                const safeY = marginPx;
                const safeW = width - (marginPx * 2);
                const safeH = height - (marginPx * 2);

                // --- BACKGROUND LAYER ---
                if (bg === 'white') {
                    ctx.fillStyle = '#FFFFFF';
                    ctx.fillRect(0, 0, width, height);
                } else if (bg === 'black') {
                    ctx.fillStyle = '#000000';
                    ctx.fillRect(0, 0, width, height);
                } else if (bg === 'blur') {
                    // Optimized Blur BG
                    ctx.save();
                    ctx.filter = 'blur(50px)';
                    // Draw image scaled to cover
                    const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
                    const bw = image.naturalWidth * scale;
                    const bh = image.naturalHeight * scale;
                    ctx.drawImage(image, (width - bw) / 2, (height - bh) / 2, bw, bh);
                    // Add semi-transparent overlay to ensure text readability if needed or match editor style
                    ctx.fillStyle = 'rgba(0,0,0,0.3)';
                    ctx.fillRect(0, 0, width, height);
                    ctx.restore();
                }

                // --- FOREGROUND (IMAGE) LAYER ---
                ctx.save();

                // Apply Clip to Safe Area
                ctx.beginPath();
                ctx.rect(safeX, safeY, safeW, safeH);
                ctx.clip();

                // Apply Filters
                const filter = params.filter || 'original';
                const brightness = params.brightness || 1;
                const contrast = params.contrast || 1;
                const saturation = params.saturation || 1;

                let filterString = `brightness(${brightness}) contrast(${contrast}) saturate(${saturation})`;
                if (filter === 'bw') filterString += ' grayscale(100%)';
                if (filter === 'sepia') filterString += ' sepia(100%)';
                ctx.filter = filterString;

                // --- DRAWING THE CROPPED IMAGE ---
                // params.crop contains { x, y, width, height } in Image Coordinates (Unrotated usually, unless EasyCrop behaves otherwise)
                // However, EasyCrop WITH rotation returns coordinates relative to the *Original* image.
                // BUT, to render it correctly inside our Safe Area, we must:
                // 1. Move to Center of Safe Area
                // 2. Rotate Context match params.rotation
                // 3. Draw the cropped chunk centered.

                // Wait, if we use crop, we don't need context rotation IF the crop is already the specific pixels we want.
                // BUT EasyCrop's crop rect is aligned with the element.
                // If rotation = 0, simple: drawImage(img, crop.x, crop.y, crop.w, crop.h, 0, 0, safeW, safeH)

                // If rotation != 0, EasyCrop still returns coordinates on the *unrotated source*.
                // Correct path:
                // 1. Create temporary canvas for the Source Image.
                // 2. If rotation is needed, rotate that temp canvas? No, expensive.

                // Let's rely on standard Context transformations.

                const centerX = safeX + safeW / 2;
                const centerY = safeY + safeH / 2;

                ctx.translate(centerX, centerY);
                // Rotate the canvas to match the image's orientation
                if (rotation) ctx.rotate((rotation * Math.PI) / 180);

                if (params.crop) {
                    // Draw the specific cropped area from the source image
                    // We draw it centered at (0,0) (which is now centerX, centerY)
                    // and stretched to fit the Safe Area (which effectively "zooms" it).
                    // Note: If rotated, the Safe Area dimensions in the rotated context are different?
                    // No, we rotate the content, the clip stays fixed?
                    // "rotation" rotates the drawing context.
                    // If we rotate 90deg, the X axis points Down.
                    // So we must draw the image such that it aligns.

                    // Actually, simpler:
                    // If crop is present, it defines exactly what part of the source image to show.
                    // We draw THAT part, covering the full Safe Area.
                    // If rotation is 0, this is direct.
                    // If rotation is 90, we draw the crop, but rotated.

                    // ISSUE: If rotation is 90, the "width" of crop might correspond to "height" of Safe Area?
                    // React-Easy-Crop handles this math.
                    // We just need to map Source Rect -> Dest Rect.

                    // If rotation is used, we just apply rotation context, then draw image normally?
                    // NO. params.crop is always in Source coords.

                    // Assuming for now standard behavior:
                    // We draw the source rect `crop` into `dw, dh`.
                    // But we center it.

                    // To support rotation + crop correctly:
                    // 1. Move to (0,0) of context.
                    // 2. Draw image shifted by -crop.x -crop.w/2 ??

                    // Let's try the direct 9-arg method without rotation context first?
                    // No, invalid if rotated.

                    // Robust method:
                    // Use scale provided by user if no crop? 
                    // User provides CROP. So we use CROP.
                    // We assume Crop is "what to show".
                    // The DESTINATION is {-safeW/2, -safeH/2, safeW, safeH} (The full safe area).

                    // If rotated 90 or 270, we swap safeW/safeH for the destination draw?
                    const isVertical = Math.abs(rotation) === 90 || Math.abs(rotation) === 270;
                    const dstW = isVertical ? safeH : safeW;
                    const dstH = isVertical ? safeW : safeH;

                    ctx.drawImage(
                        image,
                        params.crop.x, params.crop.y, params.crop.width, params.crop.height,
                        -dstW / 2, -dstH / 2, dstW, dstH
                    );

                } else {
                    // Fallback: Draw Full Image Centered and Fitted
                    // (Should not happen if crop is always passed, which it is)
                    ctx.drawImage(
                        image,
                        -image.naturalWidth / 2,
                        -image.naturalHeight / 2
                    );
                }

                ctx.restore();

                // E. Retorno
                canvas.toBlob((blob) => {
                    if (blob) {
                        resolve(blob);
                    } else {
                        reject(new Error('Canvas conversion to Blob failed'));
                    }
                }, 'image/jpeg', 0.95);

            } catch (error) {
                reject(error);
            }
        };

        image.onerror = () => {
            reject(new Error('Failed to load image source'));
        };
    });
};
