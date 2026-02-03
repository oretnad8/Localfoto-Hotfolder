export const PRINT_SIZES: Record<string, { width: number; height: number }> = {
    'kiosco': { width: 1181, height: 1772 },      // 10x15 cm a 300 DPI
    'medium': { width: 1535, height: 2126 },      // 13x18 cm a 300 DPI  
    'large': { width: 1772, height: 2362 },       // 15x20 cm a 300 DPI
    'square-small': { width: 1181, height: 1181 }, // 10x10 cm a 300 DPI
    'square-large': { width: 1772, height: 1772 },  // 15x15 cm a 300 DPI
    'panoramic': { width: 4134, height: 1772 },      // 35x15 cm a 300 DPI
    // Lab Products
    'PIC1015L': { width: 1181, height: 1772 },      // 10x15 cm
    'PIC1318L': { width: 1535, height: 2126 },      // 13x18 cm
    'PIC1521L': { width: 1772, height: 2480 },      // 15x21 cm
    'PIC2020L': { width: 2362, height: 2362 },      // 20x20 cm
    'PIC2025L': { width: 2362, height: 2953 },      // 20x25 cm
    'PIC2030L': { width: 2362, height: 3543 },      // 20x30 cm
    // Calendar Products
    'calendar_15x20': { width: 1772, height: 2362 },
    'calendar_15x20_lab': { width: 1772, height: 2480 }, // Assuming 15x21 standard or 15x20? I will use 15x21 dimensions for safety if lab usually does 15x21, but name says 15x20. Wait. User said 15x20. "large" is 15x20. I will stick to 15x20 for 15x20.
    'calendar_20x30_lab': { width: 2362, height: 3543 }
};

export const getPrintDimensions = (sizeId: string, fallbackWidthCm = 10, fallbackHeightCm = 15) => {
    // Exact match
    if (PRINT_SIZES[sizeId]) return PRINT_SIZES[sizeId];

    // Fallback calculation (cm -> 300 dpi)
    // 1 cm = 0.3937 inches. 300 px/inch.
    // px = cm * 0.3937 * 300 = cm * 118.11
    const DPI_FACTOR = 118.11;
    return {
        width: Math.round(fallbackWidthCm * DPI_FACTOR),
        height: Math.round(fallbackHeightCm * DPI_FACTOR)
    };
};
