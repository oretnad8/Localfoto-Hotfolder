const { PrismaClient } = require('./lib/prisma-client');
const prisma = new PrismaClient({
    datasources: {
        db: {
            url: "file:c:/Users/Dante Ro/workspace/localfoto_hotfolder/prisma/kiosk.db"
        }
    }
});
async function main() {
    await prisma.product.upsert({
        where: { sku: 'photostrip_6x8_pack4' },
        update: { isPhotoStrip: true },
        create: {
            sku: 'photostrip_6x8_pack4',
            name: 'Photo Strip - Marca Páginas (4 unidades)',
            description: '4 tiras de 2x6" en una hoja de 6x8"',
            price: 25,
            width: 15,
            height: 20,
            category: 'Recuerdos Especiales',
            isCollage: true,
            isPhotoStrip: true,
            maxPhotos: 20
        }
    });
    console.log('Success: Photo Strip product seeded.');
}
main()
    .catch(err => {
        console.error('Error during seeding:');
        console.error(err);
        process.exit(1);
    })
    .finally(async () => {
        await prisma.$disconnect();
    });
