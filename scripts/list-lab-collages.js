const { PrismaClient } = require('../lib/prisma-client');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: "file:c:/Users/Dante Ro/workspace/localfoto_hotfolder/prisma/kiosk.db"
        }
    }
});

async function listProducts() {
    const products = await prisma.product.findMany({
        where: {
            category: 'lab',
            isCollage: true
        }
    });

    console.log("--- LAB COLLAGE PRODUCTS ---");
    products.forEach(p => {
        console.log(`SKU: ${p.sku} | Name: ${p.name} | Size: ${p.width}x${p.height}`);
    });
    console.log("----------------------------");
}

listProducts()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
