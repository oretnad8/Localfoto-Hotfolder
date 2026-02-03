'use server';

import fs from 'fs/promises';
import path from 'path';

// Update imports if needed, fs/promises is fine.
// Logic:
export interface OverlayAsset {
    id: string; // Added ID
    original: string;
    thumbnail: string;
}

export async function getOverlays(orientation: 'horizontal' | 'vertical'): Promise<OverlayAsset[]> {
    try {
        const appData = process.env.APPDATA || process.env.HOME || process.cwd();
        // Target: %APPDATA%/localfoto-hotfolder/overlays/[orientation]
        const baseDir = path.join(appData, 'localfoto-hotfolder', 'overlays');
        const overlayDir = path.join(baseDir, orientation);
        const thumbDir = path.join(baseDir, 'thumbnails', orientation);

        // Ensure directories exist
        try {
            await fs.mkdir(baseDir, { recursive: true });
            await fs.mkdir(overlayDir, { recursive: true });
            await fs.mkdir(thumbDir, { recursive: true });
        } catch (e) {
            console.error("Failed to create overlay dirs:", e);
        }

        const files = await fs.readdir(overlayDir);

        // Filter for images
        const imageFiles = files.filter(file => /\.(png|jpg|jpeg|webp)$/i.test(file));

        return imageFiles.map(file => ({
            id: file, // Use filename as ID
            original: `/api/local-assets?path=${orientation}/${file}`,
            thumbnail: `/api/local-assets?path=thumbnails/${orientation}/${file}`
        }));
    } catch (error) {
        console.error("Error reading overlays from AppData:", error);
        return [];
    }
}
