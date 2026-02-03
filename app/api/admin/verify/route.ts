import { NextResponse } from 'next/server';
import path from 'path';
import fs from 'fs/promises';
import os from 'os';
import { prisma } from '@/lib/db';

export async function POST(request: Request) {
    try {
        const body = await request.json();
        const { password } = body;

        if (!password) {
            return NextResponse.json({ success: false, error: 'Password required' }, { status: 400 });
        }

        // Determine path to config.json
        // On Windows: %APPDATA%\mifoto-hotfolder\config.json
        // We assume the app name is 'localfoto-hotfolder' based on package.json
        const appName = 'localfoto-hotfolder';
        let configPath = '';

        if (process.platform === 'win32') {
            configPath = path.join(process.env.APPDATA || path.join(os.homedir(), 'AppData', 'Roaming'), appName, 'config.json');
        } else {
            // Fallback for Linux/Mac (though user is on Windows)
            configPath = path.join(os.homedir(), '.config', appName, 'config.json');
        }

        console.log('[API] Checking config at:', configPath);

        try {
            let role = null;

            // Attempt to read config.json for admin password with timeout
            try {
                const readConfigFile = async () => {
                    const data = await fs.readFile(configPath, 'utf-8');
                    return JSON.parse(data);
                };

                const timeout = new Promise((_, reject) => setTimeout(() => reject(new Error('Timeout')), 1000));

                const config: any = await Promise.race([readConfigFile(), timeout]);
                const savedPassword = config.adminPassword;
                console.log('[API] Saved Password found:', !!savedPassword);

                // Check Admin Password (from config.json)
                if (savedPassword && String(savedPassword).trim() === String(password).trim()) {
                    role = 'admin';
                }
            } catch (fsError) {
                console.warn('[API] Could not read config.json (skipping admin check):', fsError);
                // Continue to check DB for validator password
            }

            if (!role) {
                const kioskConfig = await (prisma as any).kioskConfig.findFirst({
                    where: { id: 1 }
                });

                if (kioskConfig && kioskConfig.validatorPassword) {
                    if (String(kioskConfig.validatorPassword).trim() === String(password).trim()) {
                        role = 'validator';
                    }
                }
            }

            if (role) {
                return NextResponse.json({ success: true, role });
            } else {
                return NextResponse.json({ success: false, error: 'Invalid password' }, { status: 401 });
            }

        } catch (err: any) {
            console.error('[API] Error in auth logic:', err);
            return NextResponse.json({ success: false, error: 'Authentication failed' }, { status: 500 });
        }

    } catch (error: any) {
        console.error('[API] Error in verify route:', error);
        return NextResponse.json({ success: false, error: 'Server fatal error' }, { status: 500 });
    }
}
