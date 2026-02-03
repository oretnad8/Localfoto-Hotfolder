
'use client';

import { useState, useEffect } from 'react';
import { QRCodeSVG } from 'qrcode.react';

interface CategoryScreenProps {
  onCategorySelect: (category: string) => void;
}

import { getBrandingSettings, getLabSettings } from '../actions/settings';

const CategoryScreen = ({ onCategorySelect }: CategoryScreenProps) => {
  const [hoveredCard, setHoveredCard] = useState<string | null>(null);
  const [qrUrl, setQrUrl] = useState<string | null>(null);
  const [branding, setBranding] = useState<{ logo?: string, welcome?: string }>({});
  const [enableLocalLab, setEnableLocalLab] = useState(false);

  useEffect(() => {
    const loadSettings = async () => {
      const settings = await getBrandingSettings();
      if (settings) {
        setBranding({
          logo: settings.brandingLogoPath || undefined,
          welcome: settings.brandingWelcomeText || undefined
        });
      }
      const lab = await getLabSettings();
      setEnableLocalLab(lab.enableLocalLab);
    };
    loadSettings();

    const setDynamicUrl = async () => {
      // @ts-ignore
      const isElectron = typeof window !== 'undefined' && window.electron;

      if (!isElectron) return;

      // @ts-ignore
      if (window.electron.onTunnelUrl) {
        // @ts-ignore
        const cleanup = window.electron.onTunnelUrl((url) => {
          setQrUrl(url);
        });

        // @ts-ignore
        if (window.electron.getTunnelUrl) {
          const checkTunnel = async () => {
            // @ts-ignore
            const current = await window.electron.getTunnelUrl();
            if (current) setQrUrl(current);
          };
          checkTunnel();
          setInterval(checkTunnel, 3000);
        }
      }

      if (process.env.NEXT_PUBLIC_APP_URL) {
        setQrUrl(process.env.NEXT_PUBLIC_APP_URL);
        return;
      }

      try {
        // @ts-ignore
        const status = await window.electron.getActivationStatus() as any;
        if (status && status.subdomain) {
          setQrUrl(`https://${status.subdomain}.localfoto.cl`);
          return;
        }

        if (typeof window !== 'undefined' && window.location.hostname !== 'localhost' && window.location.hostname !== '127.0.0.1') {
          setQrUrl(window.location.origin);
          return;
        }

        // @ts-ignore
        const ip = await window.electron.getLocalIp();
        if (ip) setQrUrl(`https://${ip}`);
      } catch (error) {
        console.error("Failed to set QR URL", error);
      }
    };
    setDynamicUrl();
  }, []);

  return (
    <div className="min-h-screen bg-white px-4 sm:px-8 py-6 sm:py-8">
      <div className="max-w-7xl mx-auto text-center h-full flex flex-col justify-between">
        {/* Header con logo */}
        <div className="mb-6 sm:mb-8 flex flex-col sm:flex-row items-center justify-start">
          <div className="mb-4 sm:mb-0 sm:mr-20">
            <img
              src={branding.logo || "/icon.ico"}
              alt="MiFoto Logo"
              className="h-20 sm:h-32 w-auto mx-auto sm:mx-0 animate-pulse"
              style={{ animation: 'float 3s ease-in-out infinite' }}
              onError={(e) => {
                const target = e.target as HTMLImageElement;
                if (target.src.indexOf('/icon.ico') === -1) target.src = '/icon.ico';
              }}
            />
          </div>

          <div className="text-center sm:text-left">
            <p className="text-lg sm:text-3xl text-[#2D3A52] font-bold mb-2 sm:mb-4 leading-tight">
              {branding.welcome || "Bienvenido a la experiencia LocalFoto Hotfolder"}
            </p>
            <p className="text-sm sm:text-lg text-[#2D3A52]/70">¿Qué deseas imprimir hoy?</p>
          </div>
        </div>

        <div className="flex justify-center flex-1 items-center py-8 w-full">
          <div className={`grid grid-cols-1 ${enableLocalLab ? 'md:grid-cols-2' : 'flex justify-center'} gap-6 sm:gap-10 w-full max-w-4xl mx-auto px-4`}>

            {/* Instant Button */}
            <div
              className={`relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-300 transform bg-gradient-to-br from-[#CEDFE7] to-[#FCF4F3] ${hoveredCard === 'instant' ? 'scale-105 shadow-2xl ring-4 ring-[#CEDFE7]/50' : 'shadow-xl hover:shadow-2xl hover:scale-105'}`}
              onMouseEnter={() => setHoveredCard('instant')}
              onMouseLeave={() => setHoveredCard(null)}
              onClick={() => onCategorySelect('instant')}
              style={{ minHeight: '280px' }}
            >
              <div className="p-6 sm:p-8 h-full flex flex-col items-center justify-center text-center relative">
                <div className={`w-16 sm:w-20 h-16 sm:h-20 rounded-full flex items-center justify-center mb-4 sm:mb-6 transition-all duration-300 bg-brand-500 text-white ${hoveredCard === 'instant' ? 'scale-110 shadow-xl' : ''}`}>
                  <i className="ri-camera-fill text-2xl sm:text-4xl"></i>
                </div>
                <h3 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4 text-[#2D3A52]">Fotografía Instantánea</h3>
                <p className="text-sm sm:text-base text-[#2D3A52]/70 mb-4 sm:mb-6 flex-grow">Imprime tus fotos favoritas al instante con la mejor calidad</p>
                <div className={`bg-white/80 rounded-2xl px-4 sm:px-6 py-2 sm:py-3 transition-all duration-300 ${hoveredCard === 'instant' ? 'bg-white shadow-lg' : ''}`}>
                  <p className="text-brand-600 font-bold text-base sm:text-lg">Toca para comenzar</p>
                </div>
                {hoveredCard === 'instant' && (
                  <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent transform -skew-x-12 animate-pulse"></div>
                )}
              </div>
            </div>

            {/* Laboratorio Local Button */}
            {enableLocalLab && (
              <div
                className={`relative overflow-hidden rounded-3xl cursor-pointer transition-all duration-300 transform bg-gradient-to-br from-[#CEDFE7] to-[#FCF4F3] ${hoveredCard === 'lab' ? 'scale-105 shadow-2xl ring-4 ring-[#CEDFE7]/50' : 'shadow-xl hover:shadow-2xl hover:scale-105'}`}
                onMouseEnter={() => setHoveredCard('lab')}
                onMouseLeave={() => setHoveredCard(null)}
                onClick={() => onCategorySelect('lab')}
                style={{ minHeight: '280px' }}
              >
                <div className="p-6 sm:p-8 h-full flex flex-col items-center justify-center text-center relative">
                  <div className={`w-16 sm:w-20 h-16 sm:h-20 rounded-full flex items-center justify-center mb-4 sm:mb-6 transition-all duration-300 bg-brand-500 text-white ${hoveredCard === 'lab' ? 'scale-110 shadow-xl' : ''}`}>
                    <i className="ri-printer-cloud-fill text-2xl sm:text-4xl"></i>
                  </div>
                  <h3 className="text-xl sm:text-2xl font-bold mb-3 sm:mb-4 text-[#2D3A52]">Laboratorio Local</h3>
                  <p className="text-sm sm:text-base text-[#2D3A52]/70 mb-4 sm:mb-6 flex-grow">Entrega en 1 hora con precios más convenientes.</p>
                  <div className={`bg-white/80 rounded-2xl px-4 sm:px-6 py-2 sm:py-3 transition-all duration-300 ${hoveredCard === 'lab' ? 'bg-white shadow-lg' : ''}`}>
                    <p className="text-brand-600 font-bold text-base sm:text-lg">Toca para comenzar</p>
                  </div>
                  {hoveredCard === 'lab' && (
                    <div className="absolute inset-0 bg-gradient-to-r from-transparent via-white/20 to-transparent transform -skew-x-12 animate-pulse"></div>
                  )}
                </div>
              </div>
            )}

          </div>
        </div>

        {/* QR Code Section */}
        {qrUrl && (
          <div className="mt-8 mb-8 animate-fade-in">
            <div className="bg-white/50 backdrop-blur-sm border border-[#CEDFE7] rounded-3xl p-6 inline-flex flex-col items-center shadow-lg transform transition-all hover:scale-105">
              <p className="text-[#2D3A52] font-semibold mb-4 text-sm sm:text-base max-w-xs mx-auto">Escanea el QR para imprimir desde tu teléfono</p>
              <div className="bg-white p-3 rounded-xl shadow-inner">
                <QRCodeSVG value={qrUrl} size={150} level="H" />
              </div>
            </div>
          </div>
        )}

        {/* Info Footer */}
        {!qrUrl && (
          <div className="mt-6">
            <div className="bg-gradient-to-r from-[#CEDFE7] to-[#FCF4F3] rounded-2xl p-4 max-w-3xl mx-auto">
              <div className="grid grid-cols-3 gap-4 text-center">
                <div>
                  <div className="w-10 h-10 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-2"><i className="ri-time-line text-white"></i></div>
                  <h4 className="font-semibold text-[#2D3A52] text-xs">Rápido</h4>
                </div>
                <div>
                  <div className="w-10 h-10 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-2"><i className="ri-star-line text-white"></i></div>
                  <h4 className="font-semibold text-[#2D3A52] text-xs">Calidad</h4>
                </div>
                <div>
                  <div className="w-10 h-10 bg-brand-500 rounded-full flex items-center justify-center mx-auto mb-2"><i className="ri-hand-coin-line text-white"></i></div>
                  <h4 className="font-semibold text-[#2D3A52] text-xs">Precio</h4>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>

      <style jsx>{`
        @keyframes float {
          0%, 100% { transform: translateY(0px); }
          50% { transform: translateY(-10px); }
        }
      `}</style>
    </div>
  );
};

export default CategoryScreen;
