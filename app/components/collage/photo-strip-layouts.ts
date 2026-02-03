import { LayoutSlot, CollageLayout } from './layouts';

export const PHOTO_STRIP_LAYOUTS: CollageLayout[] = [
    {
        id: 'strip-1',
        name: '1 Foto',
        type: 'film',
        slots: [{ id: '1', x: 0, y: 0, w: 1, h: 1 }]
    },
    {
        id: 'strip-2',
        name: '2 Fotos',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.5 },
            { id: '2', x: 0, y: 0.5, w: 1, h: 0.5 }
        ]
    },
    {
        id: 'strip-3',
        name: '3 Fotos',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.333 },
            { id: '2', x: 0, y: 0.333, w: 1, h: 0.333 },
            { id: '3', x: 0, y: 0.666, w: 1, h: 0.334 }
        ]
    },
    {
        id: 'strip-4',
        name: '4 Fotos',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.25 },
            { id: '2', x: 0, y: 0.25, w: 1, h: 0.25 },
            { id: '3', x: 0, y: 0.5, w: 1, h: 0.25 },
            { id: '4', x: 0, y: 0.75, w: 1, h: 0.25 }
        ]
    },
    {
        id: 'strip-5',
        name: '5 Fotos',
        type: 'film',
        slots: [
            { id: '1', x: 0, y: 0, w: 1, h: 0.2 },
            { id: '2', x: 0, y: 0.2, w: 1, h: 0.2 },
            { id: '3', x: 0, y: 0.4, w: 1, h: 0.2 },
            { id: '4', x: 0, y: 0.6, w: 1, h: 0.2 },
            { id: '5', x: 0, y: 0.8, w: 1, h: 0.2 }
        ]
    }
];
