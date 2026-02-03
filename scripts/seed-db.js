const { PrismaClient } = require('../lib/prisma-client');

const prisma = new PrismaClient({
    datasources: {
        db: {
            url: "file:c:/Users/Dante Ro/workspace/localfoto_hotfolder/prisma/kiosk.db"
        }
    }
});

const INITIAL_PRODUCTS = [
    {
        sku: 'kiosco',
        name: 'Foto Kiosco',
        description: '10x15 cm (4x6 pulgadas)',
        price: 10,
        width: 15,
        height: 10,
        category: 'instant'
    },
    {
        sku: 'medium',
        name: 'Foto Kiosco',
        description: '13x18 cm (5x7 pulgadas)',
        price: 15,
        width: 18,
        height: 13,
        category: 'instant'
    },
    {
        sku: 'large',
        name: 'Foto Kiosco',
        description: '15x20 cm (6x8 pulgadas)',
        price: 20,
        width: 20,
        height: 15,
        category: 'instant'
    },
    {
        sku: 'square-small',
        name: 'Foto Kiosco',
        description: '13x13 cm (5x5 pulgadas)',
        price: 12,
        width: 13,
        height: 13,
        category: 'instant'
    },
    {
        sku: 'square-large',
        name: 'Foto Kiosco',
        description: '15x15 cm (6x6 pulgadas)',
        price: 18,
        width: 15,
        height: 15,
        category: 'instant'
    },
    {
        sku: 'panoramic',
        name: 'Foto Kiosco',
        description: '15 x 35 (6x14 pulgadas)',
        price: 30,
        width: 35,
        height: 15,
        category: 'instant'
    }
];

const LAB_PRODUCTS = [
    {
        sku: 'PIC1015L',
        name: 'Foto Laboratorio',
        description: '10x15 cm',
        price: 10,
        width: 15,
        height: 10,
        category: 'lab'
    },
    {
        sku: 'PIC1318L',
        name: 'Foto Laboratorio',
        description: '13x18 cm',
        price: 15,
        width: 18,
        height: 13,
        category: 'lab'
    },
    {
        sku: 'PIC1521L',
        name: 'Foto Laboratorio',
        description: '15x21 cm',
        price: 20,
        width: 21,
        height: 15,
        category: 'lab'
    },
    {
        sku: 'PIC2020L',
        name: 'Foto Laboratorio',
        description: '20x20 cm',
        price: 25,
        width: 20,
        height: 20,
        category: 'lab'
    },
    {
        sku: 'PIC2025L',
        name: 'Foto Laboratorio',
        description: '20x25 cm',
        price: 30,
        width: 25,
        height: 20,
        category: 'lab'
    },
    {
        sku: 'PIC2030L',
        name: 'Foto Laboratorio',
        description: '20x30 cm',
        price: 35,
        width: 30,
        height: 20,
        category: 'lab'
    }
];

const COLLAGE_PRODUCTS = [
    {
        sku: 'kiosco_collage',
        name: 'Collage 10x15',
        description: '10x15 cm (4x6 pulgadas)',
        price: 15,
        width: 15,
        height: 10,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'medium_collage',
        name: 'Collage 13x18',
        description: '13x18 cm (5x7 pulgadas)',
        price: 20,
        width: 18,
        height: 13,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'large_collage',
        name: 'Collage 15x20',
        description: '15x20 cm (6x8 pulgadas)',
        price: 25,
        width: 20,
        height: 15,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'square_small_collage',
        name: 'Collage 13x13',
        description: '13x13 cm (5x5 pulgadas)',
        price: 18,
        width: 13,
        height: 13,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'square_large_collage',
        name: 'Collage 15x15',
        description: '15x15 cm (6x6 pulgadas)',
        price: 22,
        width: 15,
        height: 15,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'panoramic_collage',
        name: 'Collage 15x35',
        description: '15x35 cm (6x14 pulgadas)',
        price: 35,
        width: 35,
        height: 15,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    }
];

const OVERLAY_PRODUCTS = [
    {
        sku: 'overlay_10x15',
        name: 'Foto Overlay 10x15',
        description: '10x15 cm (4x6 pulgadas)',
        price: 15,
        width: 15,
        height: 10,
        category: 'instant',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'overlay_13x18',
        name: 'Foto Overlay 13x18',
        description: '13x18 cm (5x7 pulgadas)',
        price: 20,
        width: 18,
        height: 13,
        category: 'instant',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'overlay_15x20',
        name: 'Foto Overlay 15x20',
        description: '15x20 cm (6x8 pulgadas)',
        price: 25,
        width: 20,
        height: 15,
        category: 'instant',
        isCollage: false,
        isOverlay: true
    }
];

const LAB_COLLAGE_PRODUCTS = [
    {
        sku: 'collage_10x15_lab',
        name: 'Collage 10x15 Lab',
        description: '10x15 cm (Laboratorio)',
        price: 18,
        width: 15,
        height: 10,
        category: 'lab',
        isCollage: true,
        maxPhotos: 4
    },
    {
        sku: 'collage_13x18_lab',
        name: 'Collage 13x18 Lab',
        description: '13x18 cm (Laboratorio)',
        price: 25,
        width: 18,
        height: 13,
        category: 'lab',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'collage_15x21_lab',
        name: 'Collage 15x21 Lab',
        description: '15x21 cm (Laboratorio)',
        price: 30,
        width: 21,
        height: 15,
        category: 'lab',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'collage_20x20_lab',
        name: 'Collage 20x20 Lab',
        description: '20x20 cm (Laboratorio)',
        price: 35,
        width: 20,
        height: 20,
        category: 'lab',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'collage_20x25_lab',
        name: 'Collage 20x25 Lab',
        description: '20x25 cm (Laboratorio)',
        price: 40,
        width: 25,
        height: 20,
        category: 'lab',
        isCollage: true,
        maxPhotos: 8
    },
    {
        sku: 'collage_20x30_lab',
        name: 'Collage 20x30 Lab',
        description: '20x30 cm (Laboratorio)',
        price: 45,
        width: 30,
        height: 20,
        category: 'lab',
        isCollage: true,
        maxPhotos: 8
    }
];

const CALENDAR_PRODUCTS = [
    {
        sku: 'calendar_10x15',
        name: 'Calendario 10x15',
        description: '10x15 cm (4x6 pulgadas)',
        price: 20,
        width: 15,
        height: 10,
        category: 'instant',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'calendar_15x20',
        name: 'Calendario 15x20',
        description: '15x20 cm (6x8 pulgadas)',
        price: 30,
        width: 20,
        height: 15,
        category: 'instant',
        isCollage: false,
        isOverlay: true
    }
];

const LAB_CALENDAR_PRODUCTS = [
    {
        sku: 'calendar_10x15_lab',
        name: 'Calendario 10x15',
        description: '10x15 cm (Laboratorio)',
        price: 25,
        width: 15,
        height: 10,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'calendar_15x20_lab',
        name: 'Calendario 15x20',
        description: '15x20 cm (Laboratorio)',
        price: 35,
        width: 20,
        height: 15,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'calendar_20x30_lab',
        name: 'Calendario 20x30',
        description: '20x30 cm (Laboratorio)',
        price: 50,
        width: 30,
        height: 20,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    }
];

const LAB_OVERLAY_PRODUCTS = [
    {
        sku: 'overlay_10x15_lab',
        name: 'Foto Overlay 10x15',
        description: '10x15 cm (Laboratorio)',
        price: 20,
        width: 15,
        height: 10,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'overlay_15x21_lab',
        name: 'Foto Overlay 15x21',
        description: '15x21 cm (Laboratorio)',
        price: 30,
        width: 21,
        height: 15,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    },
    {
        sku: 'overlay_20x30_lab',
        name: 'Foto Overlay 20x30',
        description: '20x30 cm (Laboratorio)',
        price: 45,
        width: 30,
        height: 20,
        category: 'lab',
        isCollage: false,
        isOverlay: true
    }
];

const ALBUM_INSTANT_PRODUCTS = [
    {
        sku: 'album_10x15_instant',
        name: 'Álbum 10x15',
        description: 'Fotolibro Instantáneo',
        price: 45,
        width: 15,
        height: 10,
        category: 'album_instant',
        isAlbum: true,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Easy Album mini', pages: 10, price: 45, visible: true },
                { id: 'v2', name: 'Colores', pages: 12, price: 50, visible: true },
                { id: 'v3', name: 'Adhesivo', pages: 12, price: 55, visible: true },
                { id: 'v4', name: 'Gamuza', pages: 12, price: 60, visible: true },
                { id: 'v5', name: 'Colores', pages: 13, price: 55, visible: true },
                { id: 'v6', name: 'Negro con portada', pages: 21, price: 75, visible: true }
            ]
        }
    },
    {
        sku: 'album_15x15_instant',
        name: 'Álbum 15x15',
        description: 'Fotolibro Instantáneo',
        price: 55,
        width: 15,
        height: 15,
        category: 'album_instant',
        isAlbum: true,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Easy Album 15x15', pages: 20, price: 55, visible: true }
            ]
        }
    },
    {
        sku: 'album_15x20_instant',
        name: 'Álbum 15x20',
        description: 'Fotolibro Instantáneo',
        price: 65,
        width: 20,
        height: 15,
        category: 'album_instant',
        isAlbum: true,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Unibind', pages: 12, price: 65, visible: true },
                { id: 'v2', name: 'Gamuza', pages: 12, price: 70, visible: true },
                { id: 'v3', name: 'Colores', pages: 13, price: 70, visible: true },
                { id: 'v4', name: 'Negro', pages: 21, price: 85, visible: true }
            ]
        }
    }
];

const ALBUM_LAB_PRODUCTS = [
    {
        sku: 'album_20x20_lab',
        name: 'Álbum Pro 20x20',
        description: 'Fotolibro Laboratorio',
        price: 85,
        width: 20,
        height: 20,
        category: 'album_lab',
        isAlbum: true,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Colores', pages: 12, price: 85, visible: true }
            ]
        }
    },
    {
        sku: 'album_20x30_lab',
        name: 'Álbum Pro 20x30',
        description: 'Fotolibro Laboratorio',
        price: 110,
        width: 30,
        height: 20,
        category: 'album_lab',
        isAlbum: true,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Colores', pages: 12, price: 110, visible: true }
            ]
        }
    }
];

const OLD_ALBUM_SKUS = [
    'album_10x15_mini_10', 'album_10x15_colores_12', 'album_10x15_adhesivo_12', 'album_10x15_gamuza_12', 'album_10x15_colores_13', 'album_10x15_negro_21',
    'album_15x15_easy_20',
    'album_15x20_unibind_12', 'album_15x20_gamuza_12', 'album_15x20_colores_13', 'album_15x20_negro_21',
    'album_lab_20x20_colores_12', 'album_lab_20x30_colores_12',
    'album_10x15', 'album_15x15', 'album_15x20', 'album_lab_20x20', 'album_lab_20x30'
];

const SPECIAL_PRODUCTS = [
    {
        sku: 'photostrip_6x8_pack4',
        name: 'Photo Strip (4 unidades)',
        description: '4 Marca Páginas de 5x15 cm',
        price: 25,
        width: 20,
        height: 15,
        category: 'instant',
        isCollage: true,
        isPhotoStrip: true,
        maxPhotos: 20 // 4 strips * up to 5 photos
    }
];

async function seed() {
    try {
        console.log("Seeding Database...");

        // Remove deprecated overlays
        console.log("Removing deprecated overlays and old album variants...");
        await prisma.product.deleteMany({
            where: {
                sku: {
                    in: [
                        'overlay_13x18_lab', 'overlay_20x20_lab', 'overlay_20x25_lab', 'calendar_15x21_lab',
                        ...OLD_ALBUM_SKUS
                    ]
                }
            }
        });

        const allProducts = [
            ...CALENDAR_PRODUCTS,
            ...LAB_CALENDAR_PRODUCTS,
            ...SPECIAL_PRODUCTS,
            ...ALBUM_INSTANT_PRODUCTS,
            ...ALBUM_LAB_PRODUCTS
        ];

        for (const p of allProducts) {
            console.log(`Upserting ${p.sku}...`);
            await prisma.product.upsert({
                where: { sku: p.sku },
                update: {
                    name: p.name,
                    description: p.description,
                    price: p.price,
                    width: p.width,
                    height: p.height,
                    category: p.category,
                    isCollage: !!p.isCollage,
                    isOverlay: !!p.isOverlay,
                    isPhotoStrip: !!p.isPhotoStrip,
                    isAlbum: !!p.isAlbum,
                    albumConfig: p.albumConfig ? JSON.stringify(p.albumConfig) : null,
                    maxPhotos: p.maxPhotos || 1
                },
                create: {
                    ...p,
                    isCollage: !!p.isCollage,
                    isOverlay: !!p.isOverlay,
                    isPhotoStrip: !!p.isPhotoStrip,
                    isAlbum: !!p.isAlbum,
                    albumConfig: p.albumConfig ? JSON.stringify(p.albumConfig) : null,
                    maxPhotos: p.maxPhotos || 1
                }
            });
        }
        console.log("Seeding complete!");
    } catch (e) {
        console.error("Seeding Error:", e);
    } finally {
        await prisma.$disconnect();
    }
}

seed();
