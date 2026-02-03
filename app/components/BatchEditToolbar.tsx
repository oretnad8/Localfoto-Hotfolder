'use client';

import { useState, useRef, useEffect } from 'react';

type FilterType = 'original' | 'bw' | 'sepia';
type BackgroundType = 'white' | 'black' | 'blur';
type MarginType = 0 | 5 | 10;

interface BatchEditToolbarProps {
    onFilterChange: (val: FilterType) => void;
    onBackgroundChange: (val: BackgroundType) => void;
    onMarginChange: (val: MarginType) => void;
    theme?: 'light' | 'dark';
}

const BatchEditToolbar = ({
    onFilterChange,
    onBackgroundChange,
    onMarginChange,
    theme = 'dark'
}: BatchEditToolbarProps) => {
    const [activeDropdown, setActiveDropdown] = useState<'filter' | 'background' | 'margin' | null>(null);
    const containerRef = useRef<HTMLDivElement>(null);

    // Close on click outside
    useEffect(() => {
        const handleClickOutside = (event: MouseEvent) => {
            if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
                setActiveDropdown(null);
            }
        };
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    const toggleDropdown = (key: 'filter' | 'background' | 'margin') => {
        setActiveDropdown(activeDropdown === key ? null : key);
    };

    const handleSelect = (type: 'filter' | 'background' | 'margin', value: any) => {
        console.log('Seleccionado:', value); // As requested
        if (type === 'filter') onFilterChange(value);
        if (type === 'background') onBackgroundChange(value);
        if (type === 'margin') onMarginChange(value);
        setActiveDropdown(null);
    };

    // Styling constants
    const buttonBaseClass = "w-10 h-10 sm:w-12 sm:h-12 flex items-center justify-center rounded-xl transition-all relative";
    const buttonActive = "bg-brand-500 text-white shadow-lg scale-105 z-10";
    const buttonInactive = theme === 'dark'
        ? "bg-white/10 hover:bg-white/20 text-white"
        : "bg-white border border-gray-200 text-gray-600 hover:bg-gray-50 hover:text-brand-600 hover:border-brand-500 shadow-sm";

    const dropdownClass = "absolute top-full mt-2 left-1/2 -translate-x-1/2 bg-white rounded-xl shadow-xl w-32 py-2 overflow-hidden z-[60] text-gray-800 animate-in fade-in zoom-in-95 duration-200 border border-gray-100";

    return (
        <div ref={containerRef} className="flex items-center gap-2 relative">
            {/* Filter Button */}
            <div className="relative">
                <button
                    type="button"
                    onClick={() => toggleDropdown('filter')}
                    className={`${buttonBaseClass} ${activeDropdown === 'filter' ? buttonActive : buttonInactive}`}
                    title="Filtros"
                >
                    <i className="ri-magic-line text-xl"></i>
                </button>
                {activeDropdown === 'filter' && (
                    <div className={dropdownClass}>
                        <button type="button" onClick={() => handleSelect('filter', 'original')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Original</button>
                        <button type="button" onClick={() => handleSelect('filter', 'bw')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">B&N</button>
                        <button type="button" onClick={() => handleSelect('filter', 'sepia')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Sepia</button>
                    </div>
                )}
            </div>

            {/* Background Button */}
            <div className="relative">
                <button
                    type="button"
                    onClick={() => toggleDropdown('background')}
                    className={`${buttonBaseClass} ${activeDropdown === 'background' ? buttonActive : buttonInactive}`}
                    title="Fondo"
                >
                    <i className="ri-layout-line text-xl"></i>
                </button>
                {activeDropdown === 'background' && (
                    <div className={dropdownClass}>
                        <button type="button" onClick={() => handleSelect('background', 'white')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Blanco</button>
                        <button type="button" onClick={() => handleSelect('background', 'black')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Negro</button>
                        <button type="button" onClick={() => handleSelect('background', 'blur')} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Blur</button>
                    </div>
                )}
            </div>

            {/* Margin Button */}
            <div className="relative">
                <button
                    type="button"
                    onClick={() => toggleDropdown('margin')}
                    className={`${buttonBaseClass} ${activeDropdown === 'margin' ? buttonActive : buttonInactive}`}
                    title="Márgenes"
                >
                    <i className="ri-artboard-line text-xl"></i>
                </button>
                {activeDropdown === 'margin' && (
                    <div className={dropdownClass}>
                        <button type="button" onClick={() => handleSelect('margin', 0)} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">Sin Margen</button>
                        <button type="button" onClick={() => handleSelect('margin', 5)} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">0.5 cm</button>
                        <button type="button" onClick={() => handleSelect('margin', 10)} className="w-full text-left px-4 py-2 hover:bg-gray-50 text-sm font-medium transition-colors">1 cm</button>
                    </div>
                )}
            </div>
        </div>
    );
};

export default BatchEditToolbar;
