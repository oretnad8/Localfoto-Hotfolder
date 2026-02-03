
import { PrismaClient } from '@prisma/client';

async function main() {
    const prisma = new PrismaClient({
        datasources: {
            db: {
                url: "file:./prisma/kiosk.db"
            }
        }
    });

    try {
        console.log("Connecting to DB at file:./prisma/kiosk.db ...");
        const count = await prisma.product.count();
        console.log(`Product Count: ${count}`);

        if (count === 0) {
            console.log("Database is empty.");
        } else {
            const all = await prisma.product.findMany({});
            console.log("Products in DB:");
            all.forEach((p: any) => {
                const isCollageStr = String(p.isCollage)
                console.log(`- [${p.sku}] ${p.name} (Collage: ${isCollageStr}, Active: ${p.active}, Category: ${p.category})`);
            });
        }

    } catch (e) {
        console.error("Error connecting to DB:", e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
