export const MONTHS = [
    'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
    'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre'
];

export const DAYS_OF_WEEK = ['L', 'M', 'X', 'J', 'V', 'S', 'D'];

/**
 * Returns the number of days in a specific month/year.
 */
export function getDaysInMonth(year: number, monthIndex: number): number {
    return new Date(year, monthIndex + 1, 0).getDate();
}

/**
 * Returns the day index (0=Monday, 6=Sunday) of the first day of the month.
 * JS getDay() returns 0=Sunday, 1=Monday. We adjust to 0=Monday.
 */
export function getFirstDayOfMonth(year: number, monthIndex: number): number {
    const day = new Date(year, monthIndex, 1).getDay();
    // JS: 0(Sun), 1(Mon), 2(Tue)...
    // We want: 0(Mon)... 6(Sun)
    // If day is 0 (Sun), return 6. Else return day - 1.
    return day === 0 ? 6 : day - 1;
}

export interface CalendarCell {
    day: number | null;
    isWeekend: boolean;
    isHoliday: boolean;
    holidayName?: string;
}

/**
 * Generates the grid (array of rows) for the calendar.
 * Returns array of arrays (weeks), each containing 7 cells.
 */
export function generateCalendarGrid(year: number, monthIndex: number, holidays: Record<string, string> = {}): CalendarCell[][] {
    const daysInMonth = getDaysInMonth(year, monthIndex);
    const startDay = getFirstDayOfMonth(year, monthIndex); // 0-6

    const grid: CalendarCell[][] = [];
    let currentWeek: CalendarCell[] = [];

    // Fill initial empty days
    for (let i = 0; i < startDay; i++) {
        currentWeek.push({ day: null, isWeekend: i >= 5, isHoliday: false });
    }

    // Fill days
    for (let day = 1; day <= daysInMonth; day++) {
        if (currentWeek.length === 7) {
            grid.push(currentWeek);
            currentWeek = [];
        }
        const weekDayIndex = (startDay + day - 1) % 7;
        const isWeekend = weekDayIndex >= 5;

        // Check Holiday
        // monthIndex is 0-based (0=Jan). Key is "MM-DD" e.g "01-01"
        const mStr = (monthIndex + 1).toString().padStart(2, '0');
        const dStr = day.toString().padStart(2, '0');
        const key = `${mStr}-${dStr}`;
        const holidayName = holidays[key];

        currentWeek.push({
            day,
            isWeekend,
            isHoliday: !!holidayName,
            holidayName
        });
    }

    // Fill remaining empty days
    while (currentWeek.length < 7) {
        const weekDayIndex = currentWeek.length;
        currentWeek.push({ day: null, isWeekend: weekDayIndex >= 5, isHoliday: false });
    }
    grid.push(currentWeek);

    return grid;
}
