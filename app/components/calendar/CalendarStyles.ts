
export interface CalendarStyle {
    id: string;
    name: string;
    background: string;
    text: string;
    accent: string;
}

export const CALENDAR_STYLES: CalendarStyle[] = [
    {
        id: 'lujo',
        name: 'Lujo (Oscuro)',
        background: '#121212',
        text: '#F5F5F5',
        accent: '#D4AF37' // Dorado
    },
    {
        id: 'tech',
        name: 'Tech (Oscuro)',
        background: '#0F172A',
        text: '#FFFFFF',
        accent: '#00FF41' // Neón
    },
    {
        id: 'pastel',
        name: 'Pastel (Oscuro)',
        background: '#262626',
        text: '#E5E5E5',
        accent: '#FDA4AF' // Rosa
    },
    {
        id: 'industrial',
        name: 'Industrial (Oscuro)',
        background: '#000000',
        text: '#FFFFFF',
        accent: '#FACC15' // Amarillo
    },
    {
        id: 'midnight',
        name: 'Midnight (Oscuro)',
        background: '#020617',
        text: '#E2E8F0',
        accent: '#FF6B6B' // Coral
    },
    {
        id: 'nordico',
        name: 'Nórdico (Claro)',
        background: '#FAFAF9',
        text: '#333333',
        accent: '#E07A5F' // Terracota
    },
    {
        id: 'kraft',
        name: 'Kraft (Claro)',
        background: '#F5F5DC',
        text: '#4A3728',
        accent: '#B91C1C' // Ladrillo
    },
    {
        id: 'corp',
        name: 'Corp. (Claro)',
        background: '#FFFFFF',
        text: '#1E3A8A',
        accent: '#3B82F6' // Celeste
    },
    {
        id: 'botanico',
        name: 'Botánico (Claro)',
        background: '#FFFFFF',
        text: '#14532D',
        accent: '#84CC16' // Oliva
    },
    {
        id: 'suizo',
        name: 'Suizo (Claro)',
        background: '#FFFFFF',
        text: '#000000',
        accent: '#D32F2F' // Rojo
    }
];
