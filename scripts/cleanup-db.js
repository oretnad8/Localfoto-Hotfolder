const { PrismaClient } = require('../lib/prisma-client');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: "file:c:/Users/Dante Ro/workspace/localfoto_hotfolder/prisma/kiosk.db"
        }
    }
});

async function cleanup() {
    const obseleteSkus = [
        'kiosco_collage_lab', // Replaced by collage_10x15_lab
        'collage_1520_lab',   // Replaced by collage_15x21_lab (Standard is 15x21)
        'overlay_15x20_lab',   // Replaced by overlay_15x21_lab
        'overlay_15x20'        // If this was an instant one? User complained about Lab.
    ];

    console.log("Cleaning up obsolete SKUs...");
    for (const sku of obseleteSkus) {
        try {
            await prisma.product.delete({
                where: { sku: sku }
            });
            console.log(`Deleted ${sku}`);
        } catch (e) {
            console.log(`Could not delete ${sku} (maybe already gone):`, e.message);
        }
    }
    console.log("Cleanup complete.");
}

cleanup()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
