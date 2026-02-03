import React from 'react';

export default function PhotoStripThumbnail() {
    const colors = ['#D75F1E', '#3B82F6', '#10B981', '#F59E0B'];

    return (
        <div className="w-full h-full flex gap-1.5 p-1 bg-transparent rounded-sm overflow-hidden">
            {colors.map((color, i) => (
                <div key={i}
                    className="flex-1 rounded-[1px] flex flex-col items-center justify-between py-1 shadow-[0_1px_2px_rgba(0,0,0,0.1)] border-[0.5px] border-black/5"
                    style={{ backgroundColor: color }}
                >
                    <div className="w-[75%] aspect-square bg-white/30 rounded-xs flex items-center justify-center">
                    </div>
                    <div className="w-[75%] aspect-square bg-white/30 rounded-xs flex items-center justify-center">
                    </div>
                    <div className="w-[75%] aspect-square bg-white/30 rounded-xs flex items-center justify-center">
                    </div>
                    <div className="w-[75%] aspect-square bg-white/30 rounded-xs flex items-center justify-center">
                    </div>
                </div>
            ))}
        </div>
    );
}
