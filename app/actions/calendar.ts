"use server";

import fs from "fs/promises";
import path from "path";

// Interface for API response
interface HolidayAPIItem {
    date: string; // "2024-01-01"
    title: string;
    type: string;
    inalienable: boolean;
    extra: string;
}

// Interface for our internal map
export type HolidayMap = Record<string, string>; // "MM-DD" -> "Name"

export async function getChileanHolidays(year: number): Promise<HolidayMap> {
    const holidayMap: HolidayMap = {};
    const cacheDir = path.join(process.cwd(), "public", "data");
    const cacheFile = path.join(cacheDir, `holidays_${year}.json`);

    // 1. Try to Read from Cache First (Offline-First Strategy)
    try {
        const cacheStats = await fs.stat(cacheFile);
        const fileAge = Date.now() - cacheStats.mtimeMs; // ms
        const cacheMaxAge = 24 * 60 * 60 * 1000; // 24 hours

        if (fileAge < cacheMaxAge) {
            const cacheContent = await fs.readFile(cacheFile, "utf-8");
            const cachedMap = JSON.parse(cacheContent);
            // console.log(`[Calendar] Loaded holidays from cache for ${year}`);
            return cachedMap;
        }
    } catch (e) {
        // Cache miss or error
    }

    try {
        // 2. Ensure cache dir exists
        await fs.mkdir(cacheDir, { recursive: true });

        // 3. Try to fetch from API
        // console.log(`[Calendar] Fetching holidays for ${year}...`);
        const response = await fetch(`https://api.boostr.cl/feriados/en.json`, {
            next: { revalidate: 86400 }, // Cache for 24 hours
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/91.0.4472.124 Safari/537.36',
                'Accept': 'application/json'
            }
        });

        if (response.ok) {
            const data = await response.json();
            // console.log(`[Calendar] API Response for ${year}`, data?.status);

            if (data.status === "success" && Array.isArray(data.data)) {
                // Process and Cache
                const holidays: HolidayAPIItem[] = data.data;
                let count = 0;

                holidays.forEach(h => {
                    const parts = h.date.split("-").map(s => s.trim());
                    if (parts.length === 3) {
                        const [y, m, d] = parts;
                        if (parseInt(y) === year) {
                            // Ensure key is MM-DD
                            holidayMap[`${m}-${d}`] = h.title;
                            count++;
                        }
                    }
                });

                // console.log(`[Calendar] Extracted ${count} holidays.`);

                // Write to cache
                await fs.writeFile(cacheFile, JSON.stringify(holidayMap, null, 2));
                return holidayMap;
            } else {
                console.warn(`[Calendar] API response invalid:`, data);
            }
        } else {
            console.warn(`[Calendar] API Request failed: ${response.status} ${response.statusText}`);

            // Fallback for 403 Forbidden or generic errors
            if (response.status === 403 || response.status === 401 || !response.ok) {
                console.log("[Calendar] Using hardcoded fallback data for Chile (2026).");
                // Hardcoded data provided by user
                const fallbackHolidays = [
                    { "date": "2026-01-01", "title": "Año Nuevo" },
                    { "date": "2026-04-03", "title": "Viernes Santo" },
                    { "date": "2026-04-04", "title": "Sábado Santo" },
                    { "date": "2026-05-01", "title": "Día Nacional del Trabajo" },
                    { "date": "2026-05-21", "title": "Día de las Glorias Navales" },
                    { "date": "2026-06-21", "title": "Día Nacional de los Pueblos Indígenas" },
                    { "date": "2026-06-29", "title": "San Pedro y San Pablo" },
                    { "date": "2026-07-16", "title": "Día de la Virgen del Carmen" },
                    { "date": "2026-08-15", "title": "Asunción de la Virgen" },
                    { "date": "2026-09-18", "title": "Independencia Nacional" },
                    { "date": "2026-09-19", "title": "Día de las Glorias del Ejército" },
                    { "date": "2026-10-12", "title": "Encuentro de Dos Mundos" },
                    { "date": "2026-10-31", "title": "Día de las Iglesias Evangélicas y Protestantes" },
                    { "date": "2026-11-01", "title": "Día de Todos los Santos" },
                    { "date": "2026-12-08", "title": "Inmaculada Concepción" },
                    { "date": "2026-12-25", "title": "Navidad" }
                ];

                let fbCount = 0;
                fallbackHolidays.forEach(h => {
                    const [y, m, d] = h.date.split("-");
                    if (parseInt(y) === year) {
                        holidayMap[`${m}-${d}`] = h.title;
                        fbCount++;
                    }
                });

                // Only write if we found matches for the requested year
                if (fbCount > 0) {
                    await fs.writeFile(cacheFile, JSON.stringify(holidayMap, null, 2));
                    console.log(`[Calendar] Hardcoded fallback cached for ${year} (${fbCount} items).`);
                }
                return holidayMap;
            }
        }

    } catch (error) {
        console.error("[Calendar] Failed to fetch holidays:", error);
    }

    // 3. Fallback: Read from Cache
    try {
        const cacheContent = await fs.readFile(cacheFile, "utf-8");
        const cachedMap = JSON.parse(cacheContent);
        // console.log(`[Calendar] Loaded holidays from cache for ${year}`);
        return cachedMap;
    } catch (e) {
        // Silent fallback to empty
        console.warn(`[Calendar] No local cache found for ${year}`);
    }

    return holidayMap;
}
