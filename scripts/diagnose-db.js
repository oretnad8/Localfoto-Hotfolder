const { PrismaClient } = require('../lib/prisma-client');

async function main() {
    const prisma = new PrismaClient({
        datasources: {
            db: {
                url: process.env.DATABASE_URL || "file:./prisma/kiosk.db"
            }
        }
    });

    try {
        console.log("Connecting to DB...");
        const count = await prisma.product.count();
        console.log(`Product Count: ${count}`);

        if (count === 0) {
            console.log("Database is empty.");
        } else {
            const all = await prisma.product.findMany({});
            console.log("Products in DB:");
            all.forEach(p => {
                console.log(`- [${p.sku}] ${p.name} (Collage: ${p.isCollage}, Active: ${p.active}, Category: ${p.category})`);
            });
        }

    } catch (e) {
        console.error("Error connecting to DB:", e);
    } finally {
        await prisma.$disconnect();
    }
}

main();
