const fs = require('fs');
const path = require('path');
const { spawn } = require('child_process');
const os = require('os');
const https = require('https');

// Self-signed certs handling
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';

const APP_NAME = 'localfoto-hotfolder'; // From package.json
const USER_DATA_PATH = path.join(process.env.APPDATA || (process.platform === 'darwin' ? path.join(os.homedir(), 'Library', 'Application Support') : path.join(os.homedir(), '.config')), APP_NAME);
const CONFIG_PATH = path.join(USER_DATA_PATH, 'config.json');
const BIN_PATH = path.join(__dirname, 'resources', 'bin', 'cloudflared.exe');

console.log('--- Diagnóstico de Túnel Localfoto ---');
console.log(`[Init] Buscando config en: ${CONFIG_PATH}`);

if (!fs.existsSync(CONFIG_PATH)) {
    console.error('❌ Error: Archivo config.json no encontrado via electron-store.');
    console.error(' Asegúrate de haber ejecutado y activado la app al menos una vez.');
    process.exit(1);
}

let config;
try {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf-8'));
} catch (e) {
    console.error('❌ Error: config.json corrupto o ilegible.');
    process.exit(1);
}

const token = process.argv[2] || config.cfTunnelToken;
const subdomain = config.subdomain;

if (!token) {
    console.error('❌ Error: No se encontró "cfTunnelToken" en la configuración.');
    console.log('  -> Puedes pasarlo como argumento: node debug-tunnel-status.js <TOKEN>');
    process.exit(1);
}

if (!subdomain) {
    console.warn('⚠️ Advertencia: No se encontró "subdomain". El test de URL podría fallar.');
}

console.log('✅ Token cargado.');
console.log(`ℹ️ Subdominio esperado: ${subdomain || 'Desconocido'}`);

if (!fs.existsSync(BIN_PATH)) {
    console.error(`❌ Error: Binario cloudflared no encontrado en: ${BIN_PATH}`);
    process.exit(1);
}
console.log('✅ Binario cloudflared encontrado.');

// Start Tunnel
console.log('[Tunnel] Iniciando proceso de prueba...');
const tunnelProcess = spawn(BIN_PATH, ['tunnel', 'run', '--token', token]);

let registered = false;
const timeout = setTimeout(() => {
    if (!registered) {
        console.error('❌ Timeout: El túnel no se registró después de 30 segundos.');
        tunnelProcess.kill();
        process.exit(1);
    }
}, 30000);

tunnelProcess.stderr.on('data', (data) => {
    const msg = data.toString();
    // console.log(`[Log] ${msg.trim()}`); // Uncomment for verbose

    if (msg.includes('Registered tunnel connection')) {
        console.log('✅ Conexión con Cloudflare establecida ("Registered tunnel connection").');
        registered = true;
        clearTimeout(timeout);

        // Start Loopback Test
        if (subdomain) {
            checkLoopback(`https://${subdomain}.localfoto.cl`);
        } else {
            console.log('⚠️ Saltando prueba de loopback (sin subdominio).');
            cleanup();
        }
    } else if (msg.includes('Invalid token')) {
        console.error('❌ Error: Token inválido rechazado por Cloudflare.');
        cleanup();
    } else if (msg.includes('Failed to create new transport')) {
        console.error('❌ Error: Fallo de transporte (Red/Firewall).');
    }
});

function checkLoopback(url) {
    console.log(`[Test] Probando acceso a: ${url}`);

    // Simple GET request using native https to avoid axios dependency issue if not installed globally or in path
    // Although project has axios, this is safer for a standalone script if using node directly
    const req = https.get(url, (res) => {
        console.log(`[Test] Respuesta HTTP: ${res.statusCode}`);
        if (res.statusCode >= 200 && res.statusCode < 500) {
            console.log('✅ Resolución DNS y respuesta válida del servidor local.');
            console.log('--- Diagnóstico Exitoso ---');
        } else if (res.statusCode === 502 || res.statusCode === 503) {
            console.error('⚠️ Warning: Cloudflare responde (502/503), pero no alcanza tu servidor local (localhost:443).');
            console.error('  -> Verifica que "npm run dev" o el servidor interno esté corriendo.');
        } else {
            console.log(`⚠️ Respuesta inesperada: ${res.statusCode}`);
        }
        cleanup();
    });

    req.on('error', (e) => {
        console.error(`❌ Error al conectar con la URL pública: ${e.message}`);
        if (e.message.includes('ENOTFOUND')) {
            console.error('  -> Problema de DNS (el subdominio no existe o no ha propagado).');
        }
        cleanup();
    });
}

function cleanup() {
    console.log('[Info] Cerrando túnel de prueba...');
    tunnelProcess.kill();
    process.exit(0);
}
