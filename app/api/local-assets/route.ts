import { NextRequest, NextResponse } from 'next/server';
import fs from 'fs';
import path from 'path';

export async function GET(request: NextRequest) {
    const searchParams = request.nextUrl.searchParams;
    const filePath = searchParams.get('path');

    if (!filePath) {
        return new NextResponse("Missing path", { status: 400 });
    }

    // Security: Only allow serving from APPDATA/localfoto-hotfolder/overlays
    const appData = process.env.APPDATA || process.env.HOME || process.cwd();
    const allowedRoot = path.join(appData, 'localfoto-hotfolder', 'overlays');

    // Normalize logic
    // The client sends relative path: "horizontal/frame1.png"
    // We construct full path.
    const fullPath = path.join(allowedRoot, filePath);

    // Verify it's inside the root
    if (!fullPath.startsWith(allowedRoot)) {
        return new NextResponse("Forbidden", { status: 403 });
    }

    if (!fs.existsSync(fullPath)) {
        return new NextResponse("File not found", { status: 404 });
    }

    const fileBuffer = fs.readFileSync(fullPath);
    // Determine mime type simple
    const ext = path.extname(fullPath).toLowerCase();
    let contentType = 'application/octet-stream';
    if (ext === '.png') contentType = 'image/png';
    if (ext === '.jpg' || ext === '.jpeg') contentType = 'image/jpeg';
    if (ext === '.webp') contentType = 'image/webp';

    return new NextResponse(fileBuffer, {
        headers: {
            'Content-Type': contentType,
            'Cache-Control': 'public, max-age=3600'
        }
    });
}
