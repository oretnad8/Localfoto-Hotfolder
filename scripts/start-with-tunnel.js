const { spawn } = require('child_process');
const fs = require('fs');
const path = require('path');
const http = require('http');

// Configuration
const TUNNEL_PORT = 443;
const CLOUDFLARED_BIN = 'cloudflared'; // Assuming it's in PATH or verify logic below
const LOCAL_BIN_PATH = path.join(__dirname, '..', 'bin', 'cloudflared.exe'); // Adjust for OS if needed, mainly Windows here

async function checkCloudflared() {
    // 1. Check if configured in PATH
    return new Promise((resolve) => {
        const check = spawn(CLOUDFLARED_BIN, ['--version']);
        check.on('error', () => {
            // 2. Check local bin
            if (fs.existsSync(LOCAL_BIN_PATH)) {
                resolve(LOCAL_BIN_PATH);
            } else {
                resolve(null);
            }
        });
        check.on('close', (code) => {
            if (code === 0) resolve(CLOUDFLARED_BIN);
            else resolve(null);
        });
    });
}

async function startTunnel(binPath) {
    console.log('Starting Cloudflare Tunnel...');
    // Force IPv4 (127.0.0.1) and HTTPS with no verification for local self-signed certs
    const tunnel = spawn(binPath, ['tunnel', '--url', `https://127.0.0.1:${TUNNEL_PORT}`, '--no-tls-verify']);

    return new Promise((resolve, reject) => {
        let buffer = '';
        const urlRegex = /https:\/\/[a-zA-Z0-9-]+\.trycloudflare\.com/;

        // Cloudflare outputs to stderr usually
        tunnel.stderr.on('data', (data) => {
            const output = data.toString();
            console.log(`[Cloudflared] ${output.trim()}`);
            buffer += output;

            const match = output.match(urlRegex);
            if (match) {
                resolve({ url: match[0], process: tunnel });
            }
        });

        tunnel.on('error', (err) => {
            reject(err);
        });
    });
}

async function startApp(tunnelUrl) {
    console.log(`\n-----------------------------------------`);
    console.log(`Tunnel Established: ${tunnelUrl}`);
    console.log(`-----------------------------------------\n`);

    // Set Environment Variable
    process.env.NEXT_PUBLIC_APP_URL = tunnelUrl;

    console.log('Starting Next.js / Electron...');

    // Determine command based on platform
    const npmCmd = process.platform === 'win32' ? 'npm.cmd' : 'npm';

    // Inherit stdio to show app output
    const app = spawn(npmCmd, ['run', 'app:windows'], {
        env: { ...process.env, NEXT_PUBLIC_APP_URL: tunnelUrl },
        stdio: 'inherit',
        shell: true
    });

    app.on('close', (code) => {
        console.log(`App exited with code ${code}`);
        process.exit(code);
    });
}

async function main() {
    const binPath = await checkCloudflared();

    if (!binPath) {
        console.error('Error: "cloudflared" not found in PATH or bin/ directory.');
        console.error('Please install cloudflared: https://developers.cloudflare.com/cloudflare-one/connections/connect-apps/install-and-setup/installation/');
        process.exit(1);
    }

    try {
        // Strict Random / Quick Tunnel Mode (User Request)
        console.log("Starting Random TryCloudflare Tunnel (Quick Tunnel)...");

        const { url, process: tunnelProc } = await startTunnel(binPath);

        // Cleanup tunnel on exit
        process.on('SIGINT', () => {
            console.log('Stopping tunnel...');
            tunnelProc.kill();
            process.exit();
        });

        await startApp(url);

    } catch (error) {
        console.error('Failed to start tunnel:', error);
        process.exit(1);
    }
}

main();
