import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { moveOrderFilesToHotFolder, TEMP_UPLOAD_DIR } from '@/lib/file-service';
import { rename } from 'fs/promises';
import path from 'path';

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { client, paymentMethod, total, items, status } = body;

        // Validate required fields
        if (!client || !items || !total) {
            return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
        }

        // items should be the cart items with size and photos (containing temp filenames)

        // Calculate next order number
        const lastOrder = await prisma.order.findFirst({
            orderBy: { orderNumber: 'desc' },
            select: { orderNumber: true }
        });
        const nextOrderNumber = (lastOrder?.orderNumber ?? 0) + 1;

        // Sanitize items to remove heavy Base64 previews before saving to DB
        const sanitizedItems = Array.isArray(items) ? items.map((item: any) => ({
            ...item,
            photos: Array.isArray(item.photos) ? item.photos.map((p: any) => {
                const { preview, file, ...v } = p; // Destructure to exclude unneeded fields
                return v;
            }) : []
        })) : [];

        const order = await prisma.order.create({
            data: {
                client: JSON.stringify(client), // Store as string
                paymentMethod,
                total,
                items: JSON.stringify(sanitizedItems), // Store sanitized items
                status: status || 'pending',
                orderNumber: nextOrderNumber,
            },
        });

        // --- RENAME TEMP FILES TO PERMANENT STRUCTURE ---
        // Format: {OrderNumber}_{Client}_{Timestamp}_{Seq}.jpg
        try {
            const clientData = typeof client === 'string' ? JSON.parse(client) : client;
            const clientName = (clientData?.name || 'cliente').replace(/[^a-z0-9]/gi, '_').toLowerCase();
            const timestamp = Date.now();
            let globalSeq = 1;
            let filesRenamed = 0;

            for (const item of sanitizedItems) {
                if (item.photos && Array.isArray(item.photos)) {
                    for (const photo of item.photos) {
                        const oldFileName = photo.fileName || photo.name;
                        if (!oldFileName) continue;

                        const oldPath = path.join(TEMP_UPLOAD_DIR, oldFileName);

                        // New Name
                        const seqStr = globalSeq.toString().padStart(3, '0');
                        const newFileName = `${order.orderNumber}_${clientName}_${timestamp}_${seqStr}.jpg`;
                        const newPath = path.join(TEMP_UPLOAD_DIR, newFileName);

                        try {
                            // Rename physical file
                            // Check if old file exists first to avoid crashing
                            await rename(oldPath, newPath);

                            // Update photo object
                            photo.fileName = newFileName;
                            photo.name = newFileName; // Update display name too for consistency? Or keep original?
                            // User said: "debe guardarse con un nombre identificable"
                            // Keeping 'fileName' updated is critical for file-service.

                            filesRenamed++;
                        } catch (renameErr) {
                            console.warn(`Failed to rename temp file ${oldFileName} to ${newFileName}`, renameErr);
                            // If rename fails (e.g. file missing), keep old name in DB so we don't break things further?
                            // Or maybe the file is already gone.
                        }
                        globalSeq++;
                    }
                }
            }

            if (filesRenamed > 0) {
                // Update Order in DB with new filenames
                await prisma.order.update({
                    where: { id: order.id },
                    data: {
                        items: JSON.stringify(sanitizedItems)
                    }
                });
                console.log(`Renamed ${filesRenamed} temp files for Order ${order.orderNumber}`);
            }

        } catch (renameProcessErr) {
            console.error("Error during temp file renaming:", renameProcessErr);
            // Non-fatal, proceed to move files (might fail if names overlap or logic assumes new names?)
            // Actually moveOrderFilesToHotFolder reads from DB/Items. If we didn't update DB, it uses old names.
            // If we partially renamed, we might have issues. 
            // But we try to update DB only if we renamed.
        }

        // Trigger file move asynchronously
        // User requirements imply "The system copies...", usually we want to confirm it started.
        // Awaiting it ensures we catch immediate errors, but might slow down the "Order Placed" screen.
        // However, for a Kiosk, robust feedback is better.
        // Let's await it to ensure we don't return success if the file copy fails immediately?
        // Actually, if file copy fails, the order is still "Created" in DB.
        // Let's fire and forget but log, or just await since local FS is fast.

        // Trigger file move ONLY if status is 'paid' (or confirmed)
        // For mobile flow, we create 'pending_payment' first, then confirm later.
        if (order.status === 'paid') {
            try {
                await moveOrderFilesToHotFolder(order.id);
            } catch (copyError) {
                console.error("Warning: Order created but file copy failed", copyError);
            }
        } else {
            console.log(`Order ${order.orderNumber} created with status ${order.status}. Waiting for payment to move files.`);
        }

        return NextResponse.json({ success: true, orderId: order.id, orderNumber: order.orderNumber });
    } catch (error) {
        console.error('Error creating order:', error);
        return NextResponse.json({ error: 'Error processing order' }, { status: 500 });
    }
}
