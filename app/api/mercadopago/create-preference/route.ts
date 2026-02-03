import { networkInterfaces } from 'os';
import { MercadoPagoConfig, Preference } from 'mercadopago';
import { NextRequest, NextResponse } from 'next/server';
import { getMpAccessToken } from '@/lib/mp-config';

function getLocalIp() {
    const interfaces = networkInterfaces();
    const sortedInterfaceNames = Object.keys(interfaces).sort((a, b) => {
        // Prioritize "Wi-Fi" or "Ethernet" names
        const aPriority = (a.toLowerCase().includes('wi-fi') || a.toLowerCase().includes('ethernet')) ? -1 : 1;
        const bPriority = (b.toLowerCase().includes('wi-fi') || b.toLowerCase().includes('ethernet')) ? -1 : 1;
        return aPriority - bPriority;
    });

    for (const name of sortedInterfaceNames) {
        // Skip obvious virtual adapters
        if (name.toLowerCase().includes('vmware') || name.toLowerCase().includes('virtual') || name.toLowerCase().includes('wsl')) continue;

        for (const iface of interfaces[name]!) {
            if (iface.family === 'IPv4' && !iface.internal) {
                return iface.address;
            }
        }
    }
    return '127.0.0.1';
}

export async function POST(req: NextRequest) {
    try {
        const body = await req.json();
        const { items, metadata, external_reference } = body;

        let accessToken = '';
        let sanitizedBaseUrl = '';

        // --- Step 1: Header Detection (Highest Priority) ---
        // Extract host and protocol from headers to detect Cloudflare Tunnels or Public URLs
        const headersList = req.headers;
        const forwardedHost = headersList.get('x-forwarded-host');
        const host = headersList.get('host');
        const protocol = headersList.get('x-forwarded-proto') || 'https';

        // Prefer x-forwarded-host if available (standard for proxies/tunnels)
        const detectedHost = forwardedHost || host;
        let detectedUrl = '';

        if (detectedHost) {
            detectedUrl = `${protocol}://${detectedHost}`;
        }

        const isCloudflareTunnel = detectedUrl.includes('trycloudflare.com');
        // A URL is considered "public" if it's defined and NOT localhost/127.0.0.1
        const isPublicUrl = detectedUrl && !detectedUrl.includes('localhost') && !detectedUrl.includes('127.0.0.1');

        if (isCloudflareTunnel || isPublicUrl) {
            sanitizedBaseUrl = detectedUrl;
            console.log(`[MP] Using Detected Request URL (Tunnel/Public): ${sanitizedBaseUrl}`);
        }

        // --- Step 2: Database Fallback (Fixed Subdomain) ---
        // Check DB for Config (Token & Subdomain)
        // We ALWAYS check the DB for the token, but only use the Subdomain URL if Step 1 didn't find a public URL.
        try {
            const { prisma } = await import('@/lib/db');
            const kioskConfig = await prisma.kioskConfig.findFirst();

            console.log('[MP] Database Config:', kioskConfig ? `Found (ID: ${kioskConfig.id})` : 'Not Found');

            if (kioskConfig) {
                // Always try to load token from DB
                if (kioskConfig.mpAccessToken) {
                    accessToken = kioskConfig.mpAccessToken;
                    console.log('[MP] Using Access Token from DB');
                }

                // FORCE Override: If we have a subdomain configured, we MUST use it.
                // This ensures back_urls point to the Tunnel URL (e.g. https://foo.localfoto.cl)
                // which Electron is now configured to resolve locally via host-resolver-rules.
                if (kioskConfig.subdomain) {
                    console.log('[MP] Found subdomain in DB:', kioskConfig.subdomain);
                    sanitizedBaseUrl = `https://${kioskConfig.subdomain}.localfoto.cl`;
                    console.log(`[MP] Enforcing configured subdomain: ${sanitizedBaseUrl}`);
                }
            }
        } catch (e) {
            console.error('[MP] Failed to check DB config:', e);
        }

        // --- Step 3: Localhost Fallback ---
        // If neither Step 1 (Tunnel) nor Step 2 (DB Subdomain) provides a URL
        if (!sanitizedBaseUrl) {
            // Default to detected localhost URL or explicit fallback
            sanitizedBaseUrl = detectedUrl || 'http://localhost:3000';

            // Replace localhost/127.0.0.1 with Network IP for mobile testing on same LAN
            if (sanitizedBaseUrl.includes('localhost') || sanitizedBaseUrl.includes('127.0.0.1')) {
                const localIp = getLocalIp();
                sanitizedBaseUrl = sanitizedBaseUrl.replace('localhost', localIp).replace('127.0.0.1', localIp);
                console.log(`Environment: LOCAL DEV (Replacing localhost with ${localIp})`);
            }
        }

        // Log final decision if not already logged as local dev
        if (sanitizedBaseUrl && !sanitizedBaseUrl.includes(getLocalIp()) && !sanitizedBaseUrl.includes('localhost')) {
            // For clarity in logs
            // console.log(`Environment: PRODUCTION/TUNNEL (URL: ${sanitizedBaseUrl})`);
        }

        // 2. Fallback Token (Keep existing logic)
        if (!accessToken) {
            accessToken = await getMpAccessToken();
            console.log('[MP] Using Access Token from Fallback (File/Env)');
        }

        const client = new MercadoPagoConfig({ accessToken: accessToken });

        if (!sanitizedBaseUrl) {
            console.error("Unable to determine Base URL");
            return NextResponse.json({ error: "Server configuration error: Base URL missing" }, { status: 500 });
        }

        console.log(`Dynamic Base URL configured: ${sanitizedBaseUrl}`);

        const successUrl = `${sanitizedBaseUrl}/checkout/status`;
        const failureUrl = `${sanitizedBaseUrl}/checkout/status`;
        const pendingUrl = `${sanitizedBaseUrl}/checkout/status`;

        console.log("Using Back URLs:", { success: successUrl, failure: failureUrl, pending: pendingUrl });
        console.log("MP_ACCESS_TOKEN source:", accessToken === process.env.MP_ACCESS_TOKEN ? "ENV" : "Dynamic Config");
        console.log("Using Access Token (Partial):", accessToken ? `${accessToken.substring(0, 15)}...${accessToken.slice(-4)}` : 'NONE');

        const preference = new Preference(client);

        // @ts-ignore
        const preferenceData: any = {
            items: items,
            payer: {
                name: metadata?.customerName || 'Cliente'
            },
            external_reference: external_reference, // Add Order ID here
            back_urls: {
                success: successUrl,
                failure: failureUrl,
                pending: pendingUrl,
            },
            auto_return: 'all',
            payment_methods: {
                excluded_payment_types: [
                    { id: 'ticket' },          // Exclude cash payment
                    { id: 'atm' },             // Exclude ATM
                    { id: 'bank_transfer' }    // Exclude slow transfers
                ],
                installments: 1
            },
            // binary_mode: true, // REMOVED: Likely causing 403 PA_UNAUTHORIZED_RESULT_FROM_POLICIES
            metadata: metadata,
        };

        console.log("Preference Payload:", JSON.stringify(preferenceData, null, 2));

        const result = await preference.create({
            body: preferenceData,
        });

        console.log("Mercado Pago Response:", JSON.stringify(result, null, 2));

        if (!result.init_point) {
            console.error("Error: init_point is missing in response");
            return NextResponse.json({ error: "No init_point in MP response", raw: result }, { status: 500 });
        }

        return NextResponse.json({
            init_point: result.init_point,
            sandbox_init_point: result.sandbox_init_point, // Expose sandbox URL
            preferenceId: result.id,
        });
    } catch (error: any) {
        console.error('Error creating preference:', error);
        if (error.cause) console.error('Error Cause:', JSON.stringify(error.cause, null, 2));
        if (error.response) {
            console.error('MP Error Response Status:', error.response.status);
            console.error('MP Error Response Data:', JSON.stringify(error.response.data, null, 2));
        }
        return NextResponse.json({
            error: 'Error creating preference',
            details: error.message,
            mp_error: error.response?.data || error.cause
        }, { status: 500 });
    }
}
