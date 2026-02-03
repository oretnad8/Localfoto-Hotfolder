"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import ActivationWizard from "./ActivationWizard";
import { saveValidationSettings } from "@/app/actions/settings";

export default function ActivationGuard({
    children,
}: {
    children: React.ReactNode;
}) {
    // Default to 'active' (fail-open) to prevent blocking browser/tunnel users.
    // If we are in Electron, useEffect will flip it to loading/inactive if needed.
    const [status, setStatus] = useState<"loading" | "active" | "inactive">("active");

    const router = useRouter();

    useEffect(() => {
        // Check if running in Electron
        if (typeof window !== "undefined" && window.electron) {
            console.log("[ActivationGuard] Electron detected. Verifying activation...");

            // Only show loading screen if we are actually in Electron
            setStatus("loading");

            // Create a timeout promise
            const timeoutPromise = new Promise((resolve, reject) => {
                setTimeout(() => reject(new Error("Timeout waiting for electron")), 3000);
            });

            // Race between actual check and timeout
            Promise.race([
                window.electron.getActivationStatus(),
                timeoutPromise
            ])
                .then(async (res: any) => {
                    if (res && res.active) {
                        console.log(">>>>>>>> [ActivationGuard] App is active. Syncing settings. Data from Electron:", res);

                        // EVITAR LOOP: Verificar si ya sincronizamos en esta sesión
                        const alreadySynced = sessionStorage.getItem('settings_synced');

                        if (!alreadySynced) {
                            try {
                                await saveValidationSettings({
                                    clientLogoUrl: res.clientLogoUrl,
                                    welcomeText: res.welcomeText,
                                    validatorPassword: res.validatorPassword,
                                    brandingThemeColor: res.themeColor,
                                    subdomain: res.subdomain,
                                    mpAccessToken: res.mpAccessToken,
                                });
                                console.log("[ActivationGuard] Settings synced. Refreshing...");
                                sessionStorage.setItem('settings_synced', 'true');
                                router.refresh();
                            } catch (err) {
                                console.error("[ActivationGuard] Error syncing settings:", err);
                            }
                        }
                        setStatus("active");
                    } else {
                        // Check explicitly for inactive result vs timeout
                        if (res && res.active === false) {
                            setStatus("inactive");
                        } else {
                            // Should not happen if res is valid
                            setStatus("active");
                        }
                    }
                })
                .catch((err: any) => {
                    console.warn("Activation check failed or timed out (falling back to active for browser/tunnel access):", err);
                    // Fallback to active to ensure remote access via tunnel works
                    setStatus("active");
                });
        } else {
            // Browser environment (dev)
            // Already active by default.
            console.log("Not in Electron environment, remaining active.");
        }
    }, [router]);

    if (status === "loading") {
        // Splash screen while checking
        return (
            <div className="fixed inset-0 bg-white z-[9999] flex flex-col items-center justify-center">
                <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mb-4"></div>
                <p className="text-gray-500 font-medium">Iniciando sistema...</p>
            </div>
        );
    }

    if (status === "inactive") {
        return <ActivationWizard />;
    }

    return <>{children}</>;
}
