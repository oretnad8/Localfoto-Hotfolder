import { generateCalendarGrid, MONTHS, DAYS_OF_WEEK } from "../../../lib/date-utils";

interface CalendarRenderOptions {
    ctx: CanvasRenderingContext2D;
    year: number;
    monthIndex: number; // 0-11
    x: number;
    y: number;
    width: number;
    height: number;
    primaryColor?: string; // Text color
    secondaryColor?: string; // Weekend/Accent color
    isMini?: boolean; // For Annual Calendar scaling
    holidays?: Record<string, string>; // "MM-DD" -> Name
}

export function renderCalendarToCanvas({
    ctx,
    year,
    monthIndex,
    x,
    y,
    width,
    height,
    primaryColor = "#2D3A52",
    secondaryColor = "#D75F1E",
    isMini = false,
    holidays = {}
}: CalendarRenderOptions) {
    const padding = width * 0.05;
    const contentWidth = width - (padding * 2);
    const contentHeight = height - (padding * 2);
    const startX = x + padding;
    const startY = y + padding;

    // 1. Draw Month and Year Title
    const monthName = MONTHS[monthIndex];
    const title = `${monthName} ${year}`;

    const titleFontSize = Math.floor(height * (isMini ? 0.12 : 0.08)); // Larger rel title if mini (area is small)
    ctx.font = `bold ${titleFontSize}px "Inter", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillStyle = primaryColor;

    // Draw Title
    ctx.fillText(title, x + (width / 2), startY);

    // 2. Draw Days of Week Header
    const headerY = startY + titleFontSize * 1.5;
    const cellSize = contentWidth / 7;
    const headerFontSize = Math.floor(cellSize * 0.4);

    ctx.font = `bold ${headerFontSize}px "Inter", sans-serif`;

    DAYS_OF_WEEK.forEach((day, index) => {
        const dayX = startX + (index * cellSize) + (cellSize / 2);
        ctx.fillStyle = primaryColor;
        ctx.fillText(day, dayX, headerY);
    });

    // 3. Draw Grid Numbers
    const gridY = headerY + headerFontSize * 2;
    const grid = generateCalendarGrid(year, monthIndex, holidays);

    // Calculate row height to fit remaining space
    // We have 'grid.length' rows. Space available is (startY + contentHeight) - gridY.
    const availableHeight = (startY + contentHeight) - gridY;
    const cellHeight = Math.min(cellSize, availableHeight / grid.length);

    const numberFontSize = Math.floor(cellHeight * 0.5);
    ctx.font = `${numberFontSize}px "Inter", sans-serif`;
    ctx.textBaseline = "middle";

    grid.forEach((week, rowIndex) => {
        const rowY = gridY + (rowIndex * cellHeight) + (cellHeight / 2);

        week.forEach((cell, dayIndex) => {
            if (cell.day !== null) {
                const cellX = startX + (dayIndex * cellSize) + (cellSize / 2);

                // Color weekend or holiday differently
                // Priority: Holiday > Weekend
                if (cell.isHoliday) {
                    ctx.fillStyle = secondaryColor; // Red/Orange for Holiday
                    // Optional: Make it bold or distinctive?
                    ctx.font = `bold ${numberFontSize}px "Inter", sans-serif`;
                } else if (cell.isWeekend) {
                    ctx.fillStyle = secondaryColor;
                    ctx.font = `${numberFontSize}px "Inter", sans-serif`;
                } else {
                    ctx.fillStyle = primaryColor;
                    ctx.font = `${numberFontSize}px "Inter", sans-serif`;
                }

                ctx.fillText(cell.day.toString(), cellX, rowY);
            }
        });
    });
}
