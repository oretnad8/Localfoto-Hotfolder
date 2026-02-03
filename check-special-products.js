const { PrismaClient } = require('./lib/prisma-client');
const prisma = new PrismaClient();

async function main() {
    console.log("Checking 'Recuerdos Especiales' products in DB...");
    const products = await prisma.product.findMany({
        where: {
            OR: [
                { isOverlay: true },
                { isPhotoStrip: true }
            ]
        }
    });

    console.log("Found", products.length, "special products:");
    products.forEach(p => {
        console.log(`- SKU: ${p.sku}, Name: ${p.name}, Dims: ${p.width}x${p.height}, Desc: ${p.description}, isPhotoStrip: ${p.isPhotoStrip}, isOverlay: ${p.isOverlay}, isCollage: ${p.isCollage}, category: ${p.category}`);
    });
}

main()
    .catch(console.error)
    .finally(() => prisma.$disconnect());
