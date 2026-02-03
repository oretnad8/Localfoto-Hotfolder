export type LayoutSlot = {
    id: string;
    x: number; // percentage 0-1
    y: number; // percentage 0-1
    w: number; // percentage 0-1
    h: number; // percentage 0-1
};

export type CollageLayout = {
    id: string;
    name: string;
    type: 'grid' | 'film' | 'artistic';
    slots: LayoutSlot[];
    baseWidth?: number; // Optional aspect ratio hint
    baseHeight?: number;
};

export const COLLAGE_LAYOUTS: CollageLayout[] = [
    // --- 2 Photos ---
    {
        id: '2-horizontal',
        name: 'Horizontal 50/50',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.5 },
            { id: '2', x: 0, y: 0.5, w: 1, h: 0.5 },
        ]
    },
    {
        id: '2-vertical',
        name: 'Vertical 50/50',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 1 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 1 },
        ]
    },
    // --- 3 Photos ---
    {
        id: '3-top-split',
        name: '1 Grande + 2 Abajo',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.6 },
            { id: '2', x: 0, y: 0.6, w: 0.5, h: 0.4 },
            { id: '3', x: 0.5, y: 0.6, w: 0.5, h: 0.4 },
        ]
    },
    {
        id: '3-cols',
        name: '3 Columnas',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.333, h: 1 },
            { id: '2', x: 0.333, y: 0, w: 0.333, h: 1 },
            { id: '3', x: 0.666, y: 0, w: 0.334, h: 1 },
        ]
    },
    // --- 4 Photos ---
    {
        id: '4-grid',
        name: 'Cuadrícula 2x2',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.5 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.5 },
            { id: '3', x: 0, y: 0.5, w: 0.5, h: 0.5 },
            { id: '4', x: 0.5, y: 0.5, w: 0.5, h: 0.5 },
        ]
    },
    {
        id: '4-strips',
        name: 'Tiras Horizontales',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.25 },
            { id: '2', x: 0, y: 0.25, w: 1, h: 0.25 },
            { id: '3', x: 0, y: 0.5, w: 1, h: 0.25 },
            { id: '4', x: 0, y: 0.75, w: 1, h: 0.25 },
        ]
    },
    // --- 6 Photos ---
    {
        id: '6-grid',
        name: 'Cuadrícula 2x3',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.333 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.333 },
            { id: '3', x: 0, y: 0.333, w: 0.5, h: 0.333 },
            { id: '4', x: 0.5, y: 0.333, w: 0.5, h: 0.333 },
            { id: '5', x: 0, y: 0.666, w: 0.5, h: 0.334 },
            { id: '6', x: 0.5, y: 0.666, w: 0.5, h: 0.334 },
        ]
    },
    // --- 8 Photos ---
    {
        id: '8-grid',
        name: 'Cuadrícula 2x4',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.25 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.25 },
            { id: '3', x: 0, y: 0.25, w: 0.5, h: 0.25 },
            { id: '4', x: 0.5, y: 0.25, w: 0.5, h: 0.25 },
            { id: '5', x: 0, y: 0.5, w: 0.5, h: 0.25 },
            { id: '6', x: 0.5, y: 0.5, w: 0.5, h: 0.25 },
            { id: '7', x: 0, y: 0.75, w: 0.5, h: 0.25 },
            { id: '8', x: 0.5, y: 0.75, w: 0.5, h: 0.25 },
        ]
    },
    // --- Additional Layouts ---
    {
        id: '3-vertical-strip',
        name: 'Tira Vertical 3',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.333 },
            { id: '2', x: 0, y: 0.333, w: 1, h: 0.333 },
            { id: '3', x: 0, y: 0.666, w: 1, h: 0.334 },
        ]
    },
    {
        id: '4-asym',
        name: 'Asimétrico 1+3',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.6, h: 1 },
            { id: '2', x: 0.6, y: 0, w: 0.4, h: 0.333 },
            { id: '3', x: 0.6, y: 0.333, w: 0.4, h: 0.333 },
            { id: '4', x: 0.6, y: 0.666, w: 0.4, h: 0.334 },
        ]
    },
    {
        id: '5-grid',
        name: 'Mosaico 5',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.5 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.5 },
            { id: '3', x: 0, y: 0.5, w: 0.333, h: 0.5 },
            { id: '4', x: 0.333, y: 0.5, w: 0.333, h: 0.5 },
            { id: '5', x: 0.666, y: 0.5, w: 0.334, h: 0.5 },
        ]
    },
    {
        id: '1-big-3-side',
        name: '1 Grande + 3 Lat.',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.66, h: 1 },
            { id: '2', x: 0.66, y: 0, w: 0.34, h: 0.333 },
            { id: '3', x: 0.66, y: 0.333, w: 0.34, h: 0.333 },
            { id: '4', x: 0.66, y: 0.666, w: 0.34, h: 0.334 },
        ]
    },
    {
        id: '4-photobooth',
        name: 'Photobooth 4',
        type: 'film',
        slots: [
            { id: '1', x: 0.1, y: 0.05, w: 0.8, h: 0.2 },
            { id: '2', x: 0.1, y: 0.275, w: 0.8, h: 0.2 },
            { id: '3', x: 0.1, y: 0.5, w: 0.8, h: 0.2 },
            { id: '4', x: 0.1, y: 0.725, w: 0.8, h: 0.2 },
        ]
    },
    {
        id: '7-mix',
        name: 'Mix 7',
        type: 'grid',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.4 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.4 },
            { id: '3', x: 0, y: 0.4, w: 0.2, h: 0.3 },
            { id: '4', x: 0.2, y: 0.4, w: 0.2, h: 0.3 },
            { id: '5', x: 0.4, y: 0.4, w: 0.2, h: 0.3 },
            { id: '6', x: 0.6, y: 0.4, w: 0.2, h: 0.3 },
            { id: '7', x: 0.8, y: 0.4, w: 0.2, h: 0.3 },
        ]
    },
    {
        id: '3-cinematic',
        name: 'Cine 3',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.333 },
            { id: '2', x: 0, y: 0.333, w: 1, h: 0.333 },
            { id: '3', x: 0, y: 0.666, w: 1, h: 0.334 },
        ]
    },
    {
        id: '5-mosaic-irregular',
        name: 'Irregular 5',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.5, h: 0.6 },
            { id: '2', x: 0.5, y: 0, w: 0.5, h: 0.4 },
            { id: '3', x: 0, y: 0.6, w: 0.3, h: 0.4 },
            { id: '4', x: 0.3, y: 0.6, w: 0.3, h: 0.4 },
            { id: '5', x: 0.5, y: 0.4, w: 0.5, h: 0.64 }, // adjusted to fill
        ]
    },
    {
        id: '4-crossed',
        name: 'Cruzado 4',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.6, h: 0.6 },
            { id: '2', x: 0.6, y: 0.6, w: 0.4, h: 0.4 },
            { id: '3', x: 0.6, y: 0, w: 0.4, h: 0.6 },
            { id: '4', x: 0, y: 0.6, w: 0.6, h: 0.4 },
        ]
    },
    {
        id: '1-focus-right',
        name: 'Foco Derecho',
        type: 'grid',
        slots: [
            { id: '1', x: 0.4, y: 0, w: 0.6, h: 1 },
            { id: '2', x: 0, y: 0, w: 0.4, h: 0.333 },
            { id: '3', x: 0, y: 0.333, w: 0.4, h: 0.333 },
            { id: '4', x: 0, y: 0.666, w: 0.4, h: 0.334 },
        ]
    },
    {
        id: '5-mosaic-center',
        name: 'Centro + 4 Esquinas',
        type: 'artistic',
        slots: [
            { id: '1', x: 0.25, y: 0.25, w: 0.5, h: 0.5 },
            { id: '2', x: 0, y: 0, w: 0.25, h: 0.25 },
            { id: '3', x: 0.75, y: 0, w: 0.25, h: 0.25 },
            { id: '4', x: 0, y: 0.75, w: 0.25, h: 0.25 },
            { id: '5', x: 0.75, y: 0.75, w: 0.25, h: 0.25 },
        ]
    },
    {
        id: '6-asym-2x3',
        name: 'Asimétrico 6',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 0.66, h: 0.5 },
            { id: '2', x: 0.66, y: 0, w: 0.34, h: 0.25 },
            { id: '3', x: 0.66, y: 0.25, w: 0.34, h: 0.25 },
            { id: '4', x: 0, y: 0.5, w: 0.33, h: 0.5 },
            { id: '5', x: 0.33, y: 0.5, w: 0.33, h: 0.5 },
            { id: '6', x: 0.66, y: 0.5, w: 0.34, h: 0.5 },
        ]
    },
    {
        id: '7-mosaic-strip',
        name: 'Mosaico 7 Tiras',
        type: 'artistic',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.4 },
            { id: '2', x: 0, y: 0.4, w: 0.166, h: 0.6 },
            { id: '3', x: 0.166, y: 0.4, w: 0.166, h: 0.6 },
            { id: '4', x: 0.332, y: 0.4, w: 0.166, h: 0.6 },
            { id: '5', x: 0.498, y: 0.4, w: 0.166, h: 0.6 },
            { id: '6', x: 0.664, y: 0.4, w: 0.166, h: 0.6 },
            { id: '7', x: 0.83, y: 0.4, w: 0.17, h: 0.6 },
        ]
    },
    {
        id: '8-birds-eye',
        name: 'Vista Pájaro 8',
        type: 'artistic',
        slots: [
            { id: '1', x: 0.1, y: 0.1, w: 0.8, h: 0.8 },
            { id: '2', x: 0, y: 0, w: 0.5, h: 0.1 },
            { id: '3', x: 0.5, y: 0, w: 0.5, h: 0.1 },
            { id: '4', x: 0, y: 0.9, w: 0.5, h: 0.1 },
            { id: '5', x: 0.5, y: 0.9, w: 0.5, h: 0.1 },
            { id: '6', x: 0, y: 0.1, w: 0.1, h: 0.8 },
            { id: '7', x: 0.9, y: 0.1, w: 0.1, h: 0.8 },
            { id: '8', x: 0.4, y: 0.4, w: 0.2, h: 0.2 }, // tiny center overlap or just 8th
        ]
    }
];
