import { NextRequest, NextResponse } from 'next/server';
import { writeFile, mkdir } from 'fs/promises';
import path from 'path';
import { TEMP_UPLOAD_DIR, moveOrderFilesToHotFolder } from '@/lib/file-service';
import { prisma } from '@/lib/db';

export async function POST(request: NextRequest) {
    try {
        const formData = await request.formData();

        // Extract basic data
        const customerName = formData.get('customerName') as string || 'Cliente';
        const productSizeId = formData.get('productSize') as string; // 'kiosco', 'large', etc.
        const orderIdFn = formData.get('orderId') as string; // Ideally passed by client, or we create one

        const files = formData.getAll('photos') as File[];

        if (!productSizeId) {
            return NextResponse.json({ error: 'Falta productSize' }, { status: 400 });
        }

        // Ensure Temp Dir exists
        try {
            await mkdir(TEMP_UPLOAD_DIR, { recursive: true });
        } catch (err) {
            console.error('Error creating temp directory:', err);
        }

        const uploadedPhotos = [];

        // Save files to Temp Dir
        for (let i = 0; i < files.length; i++) {
            const file = files[i];
            const metadataStr = formData.get(`metadata_${i}`) as string;
            let metadata: any = {};
            try {
                metadata = JSON.parse(metadataStr || '{}');
            } catch (e) { }

            const bytes = await file.arrayBuffer();
            const buffer = Buffer.from(bytes);

            // Sanitizar nombre
            const timestamp = Date.now();
            const sanitizedOriginalName = file.name.replace(/[^a-zA-Z0-9.-]/g, '_');
            const fileName = `${timestamp}_${i}_${sanitizedOriginalName}`;

            const filePath = path.join(TEMP_UPLOAD_DIR, fileName);
            await writeFile(filePath, buffer);

            uploadedPhotos.push({
                fileName: fileName,
                originalName: metadata.originalName || file.name,
                quantity: metadata.quantity || 1,
                // Pass edits if we had them, but PhotoUpload says they are burned in.
            });
        }

        // Create Order in DB
        // We need 'size' object for the Order Items.
        // We will mock basic size data if only ID is available, 
        // OR we should look it up. For standard sizes we map 'kiosco' -> 10x15.
        // Since we don't have the Size DB accessible easily here without query,
        // we'll construct a minimal size object required by moveOrderFilesToHotFolder.
        // Based on file-service, it needs: id, category, [width, height]?

        // Let's create a minimal order record.
        // Note: In a real app we might want to query `prisma.size.findUnique`...
        // But for robust hotfolder routing, `file-service.ts` looks at `PRINT_CONFIGS[sizeId]`.
        // So just passing `id` is enough for Instant Logic. 
        // For Fuji Logic, it needs `width`/`height`.
        // We can infer width/height from the ID if we use standard mappings.

        // Minimal Size Object
        const sizeObj = {
            id: productSizeId,
            name: productSizeId,
            category: 'instant', // default
            width: 10, // fallback
            height: 15 // fallback
        };

        // Update sizeObj based on known IDs if needed for Fuji
        if (productSizeId === 'kiosco') { sizeObj.width = 10; sizeObj.height = 15; sizeObj.category = 'lab'; }
        if (productSizeId === 'large') { sizeObj.width = 15; sizeObj.height = 20; sizeObj.category = 'lab'; }

        // Construct Items JSON
        const items = [{
            size: sizeObj,
            photos: uploadedPhotos.map(p => ({
                fileName: p.fileName,
                quantity: p.quantity,
                editParams: {} // Already burned in
            }))
        }];

        // Generate or Reuse Order ID
        // If client sends orderId (e.g. valid UUID), use it? 
        // Usually safer to create new one or upsert if valid.
        // Prisma `create` will error if ID exists.
        // If client logic generates a random ID, we can use it.
        const finalOrderId = orderIdFn || `order_${Date.now()}`;

        // UPSERT Order (Update if exists, Create if new) to handle retries/back-navigation
        const orderData = {
            client: JSON.stringify({ name: customerName }),
            items: JSON.stringify(items),
            status: 'pending',
            paymentMethod: 'counter',
            total: 0,
            filesCopied: false
        };

        const order = await prisma.order.upsert({
            where: {
                id: finalOrderId // strictly use the determinstic ID
            },
            update: orderData,
            create: {
                id: finalOrderId,
                ...orderData,
                // Only set orderNumber on creation if possible, or let default take over?
                // If using SQLite/Postgres with AutoInc, orderNumber is usually default.
                // But we were manually calculating it?
                // Checking previous code: "orderNumber: nextOrderNumber"
                // If we upsert, we might lose orderNumber if we don't include it in create?
                // We should re-fetch nextOrderNumber if creating.
                orderNumber: await (async () => {
                    const last = await prisma.order.findFirst({ orderBy: { orderNumber: 'desc' } });
                    return (last?.orderNumber ?? 0) + 1;
                })()
            }
        });

        // Trigger HotFolder Move
        // This is async "fire and forget" usually, OR await to confirm success.
        // Given critical nature, we await.
        await moveOrderFilesToHotFolder(order.id);

        return NextResponse.json({ success: true, orderId: order.id });

    } catch (error: any) {
        console.error('Upload Order Error:', error);
        return NextResponse.json({ error: error.message || 'Error del servidor' }, { status: 500 });
    }
}
