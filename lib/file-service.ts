import { copy, mkdir, pathExists, unlink, readdir, stat, readFile } from 'fs-extra';
import path from 'path';
import sharp from 'sharp';
import { prisma } from './db';
import { EditParams, Photo } from '../app/types';

import os from 'os';

// Directories
// Changed to APPDATA/localfoto_hotfolder/temp_uploads for persistence and write permissions in packaged app
const appData = process.env.APPDATA || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Preferences') : path.join(os.homedir(), '.local', 'share'));
export const TEMP_UPLOAD_DIR = path.join(appData, 'localfoto-hotfolder', 'temp_uploads');
const PRINT_BASE_PATH = process.env.PRINT_BASE_PATH || 'C:\\DNP\\HotFolderPrint\\Prints';

// Types for Print Configuration
interface PrintConfig {
    folderName: string;
    imageWidth?: number;
    imageHeight?: number;
    canvasWidth?: number;
    canvasHeight?: number;
}

// Configuration for each size
const PRINT_CONFIGS: Record<string, PrintConfig> = {
    'kiosco': {
        folderName: 's4x6',
        imageWidth: 1200, imageHeight: 1800, canvasWidth: 1200, canvasHeight: 1800 // Default 4x6 sizes
    },
    'large': {
        folderName: 's6x8',
        imageWidth: 1800, imageHeight: 2400, canvasWidth: 1800, canvasHeight: 2400 // Default 6x8 sizes
    },
    'square-large': {
        folderName: 's6x6',
        imageWidth: 1800, imageHeight: 1800, canvasWidth: 1800, canvasHeight: 1800 // Default 6x6 sizes 
    },
    'medium': {
        folderName: 's6x8', // Prints on 6x8 paper
        imageWidth: 1500, // 5" @ 300dpi
        imageHeight: 2100, // 7" @ 300dpi
        canvasWidth: 1800, // 6" @ 300dpi
        canvasHeight: 2400 // 8" @ 300dpi
    },
    'square-small': {
        folderName: 's6x6', // Prints on 6x6 paper
        imageWidth: 1500, // 5" @ 300dpi
        imageHeight: 1500, // 5" @ 300dpi
        canvasWidth: 1800, // 6" @ 300dpi
        canvasHeight: 1800 // 6" @ 300dpi
    },
    'panoramic': {
        folderName: 's6x14',
        imageWidth: 4200,
        imageHeight: 1800,
        canvasWidth: 4200,
        canvasHeight: 1800
    },
    // Collage Mappings
    'kiosco_collage': {
        folderName: 's4x6',
        imageWidth: 1200, imageHeight: 1800, canvasWidth: 1200, canvasHeight: 1800
    },
    'medium_collage': {
        folderName: 's6x8',
        imageWidth: 1500, imageHeight: 2100, canvasWidth: 1800, canvasHeight: 2400
    },
    'large_collage': {
        folderName: 's6x8',
        imageWidth: 1800, imageHeight: 2400, canvasWidth: 1800, canvasHeight: 2400
    },
    'square_small_collage': {
        folderName: 's6x6',
        imageWidth: 1500, imageHeight: 1500, canvasWidth: 1800, canvasHeight: 1800
    },
    'square_large_collage': {
        folderName: 's6x6',
        imageWidth: 1800, imageHeight: 1800, canvasWidth: 1800, canvasHeight: 1800
    },
    'panoramic_collage': {
        folderName: 's6x14',
        imageWidth: 4200, imageHeight: 1800, canvasWidth: 4200, canvasHeight: 1800
    },
    // Overlay Mappings (Instant)
    'overlay_10x15': {
        folderName: 's4x6',
        imageWidth: 1200, imageHeight: 1800, canvasWidth: 1200, canvasHeight: 1800
    },
    'overlay_13x18': {
        folderName: 's6x8',
        imageWidth: 1500, imageHeight: 2100, canvasWidth: 1800, canvasHeight: 2400
    },
    'overlay_15x20': {
        folderName: 's6x8',
        imageWidth: 1800, imageHeight: 2400, canvasWidth: 1800, canvasHeight: 2400
    },
    // Calendar Mappings
    'calendar_10x15': {
        folderName: 's4x6',
        imageWidth: 1200, imageHeight: 1800, canvasWidth: 1200, canvasHeight: 1800
    },
    'calendar_15x20': {
        folderName: 's6x8',
        imageWidth: 1800, imageHeight: 2400, canvasWidth: 1800, canvasHeight: 2400
    },
    'photostrip_6x8_pack4': {
        folderName: 's6x2',
        imageWidth: 2400, imageHeight: 1800, canvasWidth: 2400, canvasHeight: 1800
    },
    // Album Mappings (Instant)
    'album_10x15_instant': {
        folderName: 's4x6',
        imageWidth: 1200, imageHeight: 1800, canvasWidth: 1200, canvasHeight: 1800
    },
    'album_15x15_instant': {
        folderName: 's6x6',
        imageWidth: 1800, imageHeight: 1800, canvasWidth: 1800, canvasHeight: 1800
    },
    'album_15x20_instant': {
        folderName: 's6x8',
        imageWidth: 1800, imageHeight: 2400, canvasWidth: 1800, canvasHeight: 2400
    }
};

/**
 * Process and save image using Sharp
 * Applies rotation, crop, color adjustments, and fits to canvas.
 */
async function processAndSaveImage(
    sourcePath: string,
    targetPath: string,
    config: PrintConfig,
    params?: EditParams
) {
    console.log(`[ImageProc] Starting processing for ${path.basename(sourcePath)} -> ${config.folderName} (${config.imageWidth}x${config.imageHeight})`);

    try {
        // 1. Initial Load & Orientation
        // Rotate usage: .rotate() tells sharp to auto-orient based on EXIF.
        const input = sharp(sourcePath).rotate();
        const metadata = await input.metadata();

        let pipeline = input;

        // 2. User Edits (Rotation) - Doing this early to establish correct dims
        if (params?.rotation) {
            pipeline = pipeline.rotate(params.rotation, { background: '#ffffff' });
        }

        // Snapshot buffer for dimension checks (necessary for accurate cropping/resizing calculations)
        // Optimized: only buffer if we really need to (e.g. crop is present or rotation happened)
        // For safety/stability, we buffer once here to "bake" the rotation.
        let bakedBuffer = await pipeline.png().toBuffer();
        let currentImg = sharp(bakedBuffer);
        const currentMeta = await currentImg.metadata();
        const curW = currentMeta.width || 0;
        const curH = currentMeta.height || 0;

        // 3. Color Adjustments
        if (params) {
            const brightness = params.brightness || 1;
            const saturation = params.saturation || 1;
            // Contrast logic (linear approximation)
            if (brightness !== 1 || saturation !== 1 || params.contrast !== 1) {
                currentImg = currentImg.modulate({
                    brightness: brightness,
                    saturation: saturation,
                });
                if (params.contrast && params.contrast !== 1) {
                    const slope = params.contrast;
                    const intercept = 128 * (1 - params.contrast);
                    currentImg = currentImg.linear(slope, intercept);
                }
            }
        }

        // 4. Crop (Robust Composite Method - Fixed for Sharp)
        if (params?.crop) {
            const { x, y, width, height } = params.crop;
            const cropX = Math.round(x);
            const cropY = Math.round(y);
            const cropW = Math.round(width);
            const cropH = Math.round(height);

            // 1. Calculate Intersection with Image
            // We can only .extract() what exists.
            const absLeft = Math.max(0, cropX);
            const absTop = Math.max(0, cropY);
            const absRight = Math.min(curW, cropX + cropW);
            const absBottom = Math.min(curH, cropY + cropH);

            const extractW = absRight - absLeft;
            const extractH = absBottom - absTop;

            if (extractW > 0 && extractH > 0) {
                // 2. Extract relative chunk
                // Note: .extract is strict about bounds.
                const extractConfig = {
                    left: absLeft,
                    top: absTop,
                    width: extractW,
                    height: extractH
                };

                // Explicitly encode as PNG to ensure valid headers for re-ingestion
                const effectsBuffer = await currentImg.png().toBuffer();
                const extractedBuffer = await sharp(effectsBuffer).extract(extractConfig).png().toBuffer();

                // 3. Composite onto Result Canvas
                // Target offsets on the new canvas
                const targetX = absLeft - cropX;
                const targetY = absTop - cropY;

                currentImg = sharp({
                    create: {
                        width: Math.max(1, cropW),
                        height: Math.max(1, cropH),
                        channels: 4,
                        background: { r: 255, g: 255, b: 255, alpha: 1 }
                    }
                }).composite([{
                    input: extractedBuffer,
                    left: targetX,
                    top: targetY
                }]);
            } else {
                // Crop is completely outside image? Return white square.
                currentImg = sharp({
                    create: {
                        width: Math.max(1, cropW),
                        height: Math.max(1, cropH),
                        channels: 4,
                        background: { r: 255, g: 255, b: 255, alpha: 1 }
                    }
                });
            }
        }

        // 5. Smart Fit & Canvas Logic (The "White Margin" Creator)
        if (config.imageWidth && config.imageHeight && config.canvasWidth && config.canvasHeight) {

            // Re-read metadata after crop/mods
            // Force PNG to ensure valid headers for re-ingestion
            const processedBuffer = await currentImg.png().toBuffer();
            let finalInput = sharp(processedBuffer);
            const finalMeta = await finalInput.metadata();

            let w = finalMeta.width || 0;
            let h = finalMeta.height || 0;

            // Auto-Rotate Logic for Best Fit
            // If the image is Landscape (Width > Height) and the target paper is Portrait 
            // (e.g. 4x6 or 6x8), we MUST rotate the image 90 degrees to fit the paper 
            // without cropping the sides. The user can simply hold the print sideways.
            if (w > h && config.imageWidth < config.imageHeight) {
                console.log(`[ImageProc] Auto-rotating Landscape image (${w}x${h}) onto Portrait paper (${config.imageWidth}x${config.imageHeight})`);
                finalInput = finalInput.rotate(90);
                // Swap dimensions to reflect rotation for any subsequent logic
                const temp = w;
                w = h;
                h = temp;
            } else if (h > w && config.imageWidth > config.imageHeight) {
                console.log(`[ImageProc] Auto-rotating Portrait image (${w}x${h}) onto Landscape paper (${config.imageWidth}x${config.imageHeight})`);
                finalInput = finalInput.rotate(90);
                // Swap dimensions to reflect rotation for any subsequent logic
                const temp = w;
                w = h;
                h = temp;
            }

            // Resize to Image Area
            const resizeOptions: sharp.ResizeOptions = {
                width: config.imageWidth,
                height: config.imageHeight,
                fit: (params?.fit === 'contain') ? 'contain' : 'cover',
                background: { r: 255, g: 255, b: 255, alpha: 1 }
            };

            const resizedImageBuffer = await finalInput
                .resize(resizeOptions)
                .png() // Force PNG for transparency support in composite
                .toBuffer();

            // Composite onto White Canvas
            await sharp({
                create: {
                    width: config.canvasWidth,
                    height: config.canvasHeight,
                    channels: 4,
                    background: { r: 255, g: 255, b: 255, alpha: 1 } // White Borders
                }
            })
                .composite([{
                    input: resizedImageBuffer,
                    gravity: 'center' // Center the 5x7 on the 6x8
                }])
                .withMetadata({ density: 300 })
                .jpeg({ quality: 95 })
                .toFile(targetPath);

        } else {
            // No strict config? Just save what we have.
            await currentImg
                .withMetadata({ density: 300 })
                .jpeg({ quality: 95 })
                .toFile(targetPath);
        }

        console.log(`[ImageProc] Success: ${targetPath}`);

    } catch (error: any) {
        console.error(`[ImageProc] FAILED for ${sourcePath}:`, error);
        console.error(error.stack);
        throw error; // Trigger fallback in caller
    }
}

function sanitizeFilename(name: string): string {
    return name.replace(/[^a-z0-9]/gi, '_').toLowerCase();
}

/**
 * Cleanup old files in TEMP_UPLOAD_DIR older than 3 days
 */
export async function cleanupOldTempFiles() {
    try {
        if (!await pathExists(TEMP_UPLOAD_DIR)) return;

        const files = await readdir(TEMP_UPLOAD_DIR);
        const now = Date.now();
        const THREE_DAYS = 3 * 24 * 60 * 60 * 1000;

        for (const file of files) {
            const filePath = path.join(TEMP_UPLOAD_DIR, file);
            const stats = await stat(filePath);
            if (now - stats.mtimeMs > THREE_DAYS) {
                await unlink(filePath);
                console.log(`Deleted old temp file: ${file}`);
            }
        }
    } catch (e) {
        console.error("Error during cleanup:", e);
    }
}

// Helper to read config without depending on actions
async function safeReadLabConfig() {
    try {
        const appData = process.env.APPDATA || process.env.HOME || process.cwd();
        // correct folder name: localfoto-hotfolder (matches settings.ts)
        const configPath = path.join(appData, 'localfoto-hotfolder', 'config.json');

        console.log(`[FileService] Reading lab config from: ${configPath}`);

        if (await pathExists(configPath)) {
            const content = await readFile(configPath, 'utf-8');
            const config = JSON.parse(content);
            console.log(`[FileService] Loaded Config: enableFujiRouting=${config.enableFujiRouting}`);
            return config;
        } else {
            console.log(`[FileService] Config file not found at ${configPath}`);
        }
    } catch (e) {
        console.warn("Failed to read lab config", e);
    }
    return {};
}

export async function moveOrderFilesToHotFolder(orderId: string) {
    const order = await prisma.order.findUnique({
        where: { id: orderId },
    });

    if (!order) throw new Error(`Order ${orderId} not found`);

    if (order.filesCopied) {
        console.log(`Order ${orderId} already copied.`);
        return;
    }

    const items = (typeof order.items === 'string' ? JSON.parse(order.items) : order.items) as any[];

    // Extract client name from JSON
    const clientData = (typeof order.client === 'string' ? JSON.parse(order.client) : order.client) as any;
    const rawName = clientData?.name || 'cliente';
    const clientName = sanitizeFilename(rawName);

    // Format: 755_01012026 (Hmm_DDMMYYYY)
    const now = new Date();
    const hours = now.getHours();
    const minutes = now.getMinutes().toString().padStart(2, '0');
    const day = now.getDate().toString().padStart(2, '0');
    const month = (now.getMonth() + 1).toString().padStart(2, '0');
    const year = now.getFullYear();

    const timestamp = `${hours}${minutes}_${day}${month}${year}`;
    let sequence = 1;

    // Read Lab Configuration
    const labConfig = await safeReadLabConfig();
    const isFujiMode = !!labConfig.enableFujiRouting;

    try {
        for (const item of items) {
            const sizeId = item.size.id;
            let targetDir = '';
            let config: PrintConfig | undefined;
            // For file naming
            let useCustomNaming = false;
            let filePrefix = '';

            // Check Category (handle undefined as 'instant')
            const category = item.size.category || 'instant';

            if (category === 'lab' || category === 'album_lab') {
                if (isFujiMode) {
                    // --- FUJI INKJET MODE ---
                    // Root: C:\Fuji_Hotfolder
                    const fujiRoot = 'C:\\Fuji_Hotfolder';

                    // Determine subfolder based on size
                    // sizes: 10x15, 13x18, 15x20/15x21, 20x20, 20x25, 20x30
                    let subfolder = '';

                    // STRATEGY 1: Dimensions (Width/Height) - PREFERRED
                    // item.size usually has width/height in cm
                    const w = item.size.width;
                    const h = item.size.height;

                    if (w && h) {
                        const dims = [w, h].sort((a, b) => a - b); // sort [min, max] to ignore orientation
                        const min = Math.round(dims[0]);
                        const max = Math.round(dims[1]);
                        const dimStr = `${min}x${max}`;

                        console.log(`[FujiRouting] Checking dimensions: ${w}x${h} -> Sorted: ${dimStr}`);

                        if (min === 10 && max === 15) subfolder = '10x15';
                        else if (min === 13 && max === 18) subfolder = '13x18';
                        else if (min === 15 && (max === 20 || max === 21)) subfolder = '15x20';
                        else if (min === 20 && max === 20) subfolder = '20x20';
                        else if (min === 20 && max === 25) subfolder = '20x25';
                        else if (min === 20 && max === 30) subfolder = '20x30';
                    }

                    // STRATEGY 2: Text Matching (Fallback)
                    if (!subfolder) {
                        const sName = (item.size.name || '').toLowerCase();
                        const sDesc = (item.size.description || '').toLowerCase();
                        const sSku = (item.sku || item.size.sku || '').toLowerCase();

                        // Normalize: remove spaces to match "10 x 15" as "10x15"
                        const normalizedDesc = `${sName}${sDesc}${sSku}`.replace(/\s+/g, '');
                        console.log(`[FujiRouting] Checking size via TEXT. Raw: "${sName} ${sDesc} ${sSku}" -> Normalized: "${normalizedDesc}"`);

                        if (normalizedDesc.includes('10x15')) subfolder = '10x15';
                        else if (normalizedDesc.includes('13x18')) subfolder = '13x18';
                        else if (normalizedDesc.includes('15x20') || normalizedDesc.includes('15x21')) subfolder = '15x20';
                        else if (normalizedDesc.includes('20x20')) subfolder = '20x20';
                        else if (normalizedDesc.includes('20x25')) subfolder = '20x25';
                        else if (normalizedDesc.includes('20x30')) subfolder = '20x30';

                        if (!subfolder) {
                            console.warn(`[FujiRouting] Unknown size for item: "${normalizedDesc}". Routing to root.`);
                        }
                    } else {
                        console.log(`[FujiRouting] Size match by dimensions: ${subfolder}`);
                    }

                    // If no match found, stay in Root or maybe 'Unknown'? User said "Default to Root or log a warning".
                    // We will use fujiRoot directly if subfolder is empty, effectively putting files in root.

                    if (subfolder) {
                        targetDir = path.join(fujiRoot, subfolder);
                    } else {
                        // Warning already logged above if normalizedDesc was checked.
                        // If dimensions failed and text failed, we are here.
                        targetDir = fujiRoot;
                    }

                    // Fuji Config (Passthrough/Dummy)
                    config = {
                        folderName: 'fuji-export',
                        imageWidth: 0, imageHeight: 0, canvasWidth: 0, canvasHeight: 0
                    };

                    // Naming: ${OrderId}_${Sequence}.jpg
                    useCustomNaming = true;
                    const orderNumStr = order.orderNumber ? order.orderNumber.toString() : order.id.slice(0, 5);
                    filePrefix = `${orderNumStr}`;

                } else {
                    // --- DEFAULT LOCAL LAB LOGIC ---
                    // Root: D:\Ordenes Laboratorio
                    const labRoot = 'D:\\Ordenes Laboratorio';
                    const sizeName = item.size.dimensions || item.size.name || 'unknown-size';
                    const safeSize = sizeName.replace(/[^a-z0-9]/gi, '').slice(0, 10);
                    const orderNumStr = order.orderNumber ? order.orderNumber.toString().padStart(5, '0') : order.id.slice(0, 5);

                    const batchFolderName = `${orderNumStr}_${safeSize}_${clientName}`;
                    targetDir = path.join(labRoot, batchFolderName);

                    // Generate Dynamic Config for Processing (300 DPI)
                    const wCm = item.size.width || 10;
                    const hCm = item.size.height || 15;
                    const wPx = Math.round((wCm / 2.54) * 300);
                    const hPx = Math.round((hCm / 2.54) * 300);

                    config = {
                        folderName: 'lab-export',
                        imageWidth: wPx,
                        imageHeight: hPx,
                        canvasWidth: wPx,
                        canvasHeight: hPx
                    };
                }

            } else {
                // --- INSTANT LOGIC ---
                config = PRINT_CONFIGS[sizeId];

                if (!config) {
                    console.warn(`No config found for size: ${sizeId}, skipping...`);
                    continue;
                }
                targetDir = path.join(PRINT_BASE_PATH, config.folderName);
            }

            await mkdir(targetDir, { recursive: true });

            for (const photo of item.photos) {
                let sourcePath = '';
                if (photo.sourcePath) {
                    sourcePath = photo.sourcePath;
                } else if (photo.fileName || photo.name) {
                    const actualName = photo.fileName || photo.name;
                    sourcePath = path.join(TEMP_UPLOAD_DIR, actualName);
                } else {
                    console.error("Photo has no source path or filename", photo);
                    continue;
                }

                if (!(await pathExists(sourcePath))) {
                    console.error(`Source file missing: ${sourcePath}`);
                    continue;
                }

                // Generate Target Filename
                let targetName = '';
                const seqStr = sequence.toString().padStart(3, '0');

                if (useCustomNaming) {
                    // Fuji Mode: OrderId_Sequence.jpg
                    targetName = `${filePrefix}_${seqStr}.jpg`;
                } else {
                    // Default: Client_Timestamp_Seq.jpg
                    targetName = `${clientName}_${timestamp}_${seqStr}.jpg`;
                }

                const targetPath = path.join(targetDir, targetName);
                sequence++;

                // Process
                try {
                    const params = photo.editParams as EditParams | undefined;

                    // If Fuji Mode, do we process? User didn't explicitly say "Raw Copy".
                    // But usually Lab/HotFolders expect processed files.
                    // For now, we will use processAndSaveImage. 
                    // However, if config is empty (width=0), the processor logic needs to handle it.
                    // Let's check processAndSaveImage logic for "no strict config".
                    // It says: "else { Just save what we have }".
                    // So setting dims to 0 works fine for "Pass through" logic usually.

                    await processAndSaveImage(sourcePath, targetPath, config!, params);

                    if (!sourcePath.startsWith(TEMP_UPLOAD_DIR)) {
                        try {
                            await unlink(sourcePath);
                            console.log(`Cleaned up Bluetooth source: ${sourcePath}`);
                        } catch (delErr) {
                            console.error("Failed to delete bluetooth source:", delErr);
                        }
                    } else {
                        // Persist files in TEMP_UPLOAD_DIR for 3 days (do not delete here)
                        // console.log(`Persisting temp file: ${sourcePath}`);
                    }

                } catch (err) {
                    console.error(`Failed to process/save ${sourcePath}`, err);
                    await copy(sourcePath, targetPath);
                }
            }
        }

        await prisma.order.update({
            where: { id: orderId },
            data: { filesCopied: true }
        });

        cleanupOldTempFiles().catch(e => console.error("Cleanup failed", e));

    } catch (error) {
        console.error(`Error processing hotfolder files for ${orderId}`, error);
        throw error;
    }
}
