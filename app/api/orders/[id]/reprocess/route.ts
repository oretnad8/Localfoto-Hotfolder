
import { NextRequest, NextResponse } from 'next/server';
import { prisma } from '@/lib/db';
import { moveOrderFilesToHotFolder } from '@/lib/file-service';

export async function POST(
    request: NextRequest,
    { params }: { params: Promise<{ id: string }> }
) {
    try {
        const { id: orderId } = await params;

        const order = await prisma.order.findUnique({
            where: { id: orderId }
        });

        if (!order) {
            return NextResponse.json({ error: 'Order not found' }, { status: 404 });
        }

        // Reset filesCopied to allow reprocessing
        // This is necessary because moveOrderFilesToHotFolder checks this flag
        await prisma.order.update({
            where: { id: orderId },
            data: { filesCopied: false }
        });

        console.log(`[Reprocess] Triggering reprocessing for Order ${order.orderNumber}`);
        await moveOrderFilesToHotFolder(orderId);

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error('Reprocess error:', error);
        return NextResponse.json({ error: 'Error reprocessing order' }, { status: 500 });
    }
}
