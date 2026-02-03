import { prisma } from '@/lib/db';
import ValidatorDashboard from './ValidatorDashboard';

export const dynamic = 'force-dynamic';

export default async function ValidatorPage({
    searchParams,
}: {
    searchParams: Promise<{ page?: string }>;
}) {
    const params = await searchParams; // Await the promise for Next.js 15
    const page = parseInt(params.page || '1');
    const limit = 20;

    const totalOrders = await prisma.order.count();
    const totalPages = Math.ceil(totalOrders / limit);

    const rawOrders = await prisma.order.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
    });

    // Sanitize orders to remove heavy photo data from payload (prevent browser crash)
    const initialOrders = rawOrders.map(order => {
        let items: any[] = [];
        try {
            items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
        } catch (e) { items = []; }

        const cleanItems = items.map((item: any) => ({
            ...item,
            photos: [] // Remove photos array entirely as Validator doesn't display them, saving MBs/GBs
        }));

        return {
            ...order,
            items: JSON.stringify(cleanItems)
        };
    });

    return (
        <ValidatorDashboard
            initialOrders={initialOrders}
            totalOrders={totalOrders}
            page={page}
            totalPages={totalPages}
        />
    );
}
