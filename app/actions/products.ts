"use server";

import { prisma } from "@/lib/db";

// Hardcoded initial data for seeding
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
        price: 30, // Default price, adjustable in admin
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
    },

];

const COLLAGE_PRODUCTS = [
    {
        sku: 'kiosco_collage',
        name: 'Collage 10x15',
        description: '10x15 cm (Hasta 8 fotos)',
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
        description: '13x18 cm (Hasta 8 fotos)',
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
        description: '15x20 cm (Hasta 8 fotos)',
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
        description: '13x13 cm (Hasta 8 fotos)',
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
        description: '15x15 cm (Hasta 8 fotos)',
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
        description: '15x35 cm (Hasta 8 fotos)',
        price: 35,
        width: 35,
        height: 15,
        category: 'instant',
        isCollage: true,
        maxPhotos: 8
    }
];

const SPECIAL_PRODUCTS = [
    {
        sku: 'photostrip_6x8_pack4',
        name: 'Photo Strip - Marca Páginas (4 unidades)',
        description: '4 tiras de 2x6" en una hoja de 6x8"',
        price: 25,
        width: 20,
        height: 15,
        category: 'instant',
        isCollage: true,
        isPhotoStrip: true,
        maxPhotos: 20
    }
];

export async function getProducts() {
    try {
        // Cast to any because TS doesn't know about Product model yet due to generate failure
        const productModel = (prisma as any).product;

        const count = await productModel.count();
        // console.log(`[Products] Total count in DB: ${count}`);

        if (count === 0) {
            console.log("[Products] DB empty. Seeding...");
            await seedProducts();
        } else {
            // Check if Lab products exist, if not seed them
            const labCount = await productModel.count({ where: { category: 'lab' } });
            if (labCount === 0) {
                console.log("[Products] Lab products missing. Seeding lab products...");
                await seedLabProducts();
            }

            // Check if Panoramic exists (New addition)
            const panoramicCount = await productModel.count({ where: { sku: 'panoramic' } });
            if (panoramicCount === 0) {
                console.log("[Products] Panoramic product missing. Seeding...");
                await seedProducts();
            }

            // Check if Collage products exist
            const collageCount = await productModel.count({ where: { isCollage: true } });
            if (collageCount === 0) {
                console.log("[Products] Collage products missing. Seeding...");
                await seedCollageProducts();
            }

            // Check if Calendar products exist
            const calendarCount = await productModel.count({ where: { sku: { contains: 'calendar' } } });
            if (calendarCount === 0) {
                console.log("[Products] Calendar products missing. Seeding...");
                await seedCalendarProducts();
            }

            // Check if Overlay products exist
            const overlayCount = await productModel.count({ where: { isOverlay: true } });
            if (overlayCount === 0) {
                console.log("[Products] Overlay products missing. Seeding...");
                await seedOverlayProducts();
            }

            // Check if Photo Strip products exist
            const photoStripCount = await productModel.count({ where: { isPhotoStrip: true } });
            if (photoStripCount === 0) {
                console.log("[Products] Photo Strip products missing. Seeding...");
                await seedSpecialProducts();
            }
        }

        const products = await productModel.findMany({
            where: { active: true }
        });

        // Initialize promotion packs for lab formats if missing
        for (const p of products) {
            if (['PIC1015L', 'PIC1318L'].includes(p.sku) && !p.albumConfig) {
                const quantities = p.sku === 'PIC1015L' ? [50, 100, 300, 500] : [50, 100];
                const packs = quantities.map(q => ({ qty: q, price: p.price * q }));
                const config = { packs };
                await productModel.update({
                    where: { id: p.id },
                    data: { albumConfig: JSON.stringify(config) }
                });
                p.albumConfig = JSON.stringify(config); // Update local object for immediate return
            }
        }

        // Ensure consistent order, e.g., by price or specific logic if needed
        return products.sort((a: any, b: any) => a.price - b.price);
    } catch (error) {
        console.error("Failed to fetch products:", error);
        return [];
    }
}

async function seedProducts() {
    console.log("Seeding all products...");
    const productModel = (prisma as any).product;
    const allProducts = [...INITIAL_PRODUCTS, ...LAB_PRODUCTS];
    for (const p of allProducts) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: { category: p.category }, // Update category for existing
            create: p
        });
    }
}

async function seedLabProducts() {
    const productModel = (prisma as any).product;
    for (const p of LAB_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: { category: p.category },
            create: p
        });
    }
}

async function seedCollageProducts() {
    console.log("[Products] Seeding Collage Products...");
    const productModel = (prisma as any).product;
    for (const p of COLLAGE_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: {
                category: p.category,
                isCollage: true,
                maxPhotos: p.maxPhotos
            },
            create: p
        });
    }
}
const CALENDAR_PRODUCTS = [
    {
        sku: 'calendar_10x15_lab',
        name: 'Calendario 10x15',
        description: '10x15 cm (Laboratorio)',
        price: 25,
        width: 10,
        height: 15,
        category: 'lab',
        isCalendar: true,
        isOverlay: true,
        maxPhotos: 1
    },
    {
        sku: 'calendar_10x15',
        name: 'Calendario 10x15',
        description: '10x15 cm - Vertical',
        price: 20,
        width: 10,
        height: 15,
        category: 'instant',
        isCalendar: true,
        maxPhotos: 1
    },
    {
        sku: 'calendar_15x20',
        name: 'Calendario 15x20',
        description: '15x20 cm - Vertical',
        price: 30,
        width: 15,
        height: 20,
        category: 'instant',
        isCalendar: true,
        maxPhotos: 1
    }
];

const OVERLAY_PRODUCTS = [
    {
        sku: 'overlay_10x15',
        name: 'Recuerdo 10x15',
        description: '10x15 cm',
        price: 15,
        width: 15,
        height: 10,
        category: 'instant',
        isOverlay: true,
        maxPhotos: 1
    },
    {
        sku: 'overlay_13x18',
        name: 'Recuerdo 13x18',
        description: '13x18 cm',
        price: 20,
        width: 18,
        height: 13,
        category: 'instant',
        isOverlay: true,
        maxPhotos: 1
    },
    {
        sku: 'overlay_15x20',
        name: 'Recuerdo 15x20',
        description: '15x20 cm',
        price: 25,
        width: 20,
        height: 15,
        category: 'instant',
        isOverlay: true,
        maxPhotos: 1
    }
];

const ALBUM_PRODUCTS = [
    {
        sku: 'album_10x15_instant',
        name: 'Álbum 10x15',
        description: 'Fotolibro Instantáneo',
        price: 45,
        width: 15,
        height: 10,
        category: 'album_instant',
        isAlbum: true,
        maxPhotos: 50,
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
        maxPhotos: 40,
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
        maxPhotos: 60,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Unibind', pages: 12, price: 65, visible: true },
                { id: 'v2', name: 'Gamuza', pages: 12, price: 70, visible: true },
                { id: 'v3', name: 'Colores', pages: 13, price: 70, visible: true },
                { id: 'v4', name: 'Negro', pages: 21, price: 85, visible: true }
            ]
        }
    },
    {
        sku: 'album_20x20_lab',
        name: 'Álbum Pro 20x20',
        description: 'Fotolibro Laboratorio',
        price: 85,
        width: 20,
        height: 20,
        category: 'album_lab',
        isAlbum: true,
        maxPhotos: 40,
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
        maxPhotos: 50,
        albumConfig: {
            variants: [
                { id: 'v1', name: 'Colores', pages: 12, price: 110, visible: true }
            ]
        }
    }
];

async function seedCalendarProducts() {
    const productModel = (prisma as any).product;
    for (const p of CALENDAR_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: {
                category: p.category,
                isCalendar: p.isCalendar
            },
            create: p
        });
    }
}

async function seedOverlayProducts() {
    const productModel = (prisma as any).product;
    for (const p of OVERLAY_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: {
                category: p.category,
                isOverlay: p.isOverlay
            },
            create: p
        });
    }
}

export async function updateProductPrice(id: string, newPrice: number) {
    try {
        const productModel = (prisma as any).product;
        await productModel.update({
            where: { id },
            data: { price: newPrice }
        });
        return { success: true };
    } catch (error: any) {
        console.error("Failed to update price:", error);
        return { success: false, error: error.message };
    }
}

export async function updateProductConfig(id: string, data: { maxPhotos?: number, albumConfig?: string }) {
    try {
        const productModel = (prisma as any).product;
        await productModel.update({
            where: { id },
            data: data
        });
        return { success: true };
    } catch (error: any) {
        console.error("Failed to update product config:", error);
        return { success: false, error: error.message };
    }
}

async function seedSpecialProducts() {
    const productModel = (prisma as any).product;
    for (const p of SPECIAL_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: {
                category: p.category,
                isPhotoStrip: p.isPhotoStrip,
                isCollage: p.isCollage,
                maxPhotos: p.maxPhotos
            },
            create: p
        });
    }
}

async function seedAlbumProducts() {
    const productModel = (prisma as any).product;
    for (const p of ALBUM_PRODUCTS) {
        await productModel.upsert({
            where: { sku: p.sku },
            update: {
                category: p.category,
                isAlbum: p.isAlbum,
                albumConfig: JSON.stringify(p.albumConfig),
                maxPhotos: p.maxPhotos
            },
            create: {
                ...p,
                albumConfig: JSON.stringify(p.albumConfig)
            }
        });
    }
}
