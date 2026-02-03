"use client";

import React, { useState, useEffect } from "react";
import AdminLogin from "../components/AdminLogin";
import ValidateButton from "./ValidateButton";
import AutoRefresh from "../components/AutoRefresh";
import PrinterStatusWidget from "./PrinterStatusWidget";
import { Order } from "@/lib/prisma-client";
import { updateProductPrice, updateProductConfig, getProducts } from "@/app/actions/products";
import { getLabSettings, saveLabSettings, saveProductVisibility } from "@/app/actions/settings"; // Import new actions

interface AdminDashboardProps {
    initialOrders: Order[];
    totalOrders: number;
    page: number;
    totalPages: number;
}

export default function AdminDashboard({
    initialOrders,
    totalOrders,
    page,
    totalPages,
}: AdminDashboardProps) {
    const [isAuthenticated, setIsAuthenticated] = useState(false);
    const [userRole, setUserRole] = useState<string | null>(null);
    const [products, setProducts] = useState<any[]>([]);
    const [isLoadingProducts, setIsLoadingProducts] = useState(false);
    const [enableLocalLab, setEnableLocalLab] = useState(false); // New State
    const [enableFujiRouting, setEnableFujiRouting] = useState(false); // New Fuji State
    const [productVisibility, setProductVisibility] = useState<Record<string, boolean>>({}); // New State

    // Function to load products
    const loadProducts = async () => {
        setIsLoadingProducts(true);
        const data = await getProducts();
        setProducts(data);
        setIsLoadingProducts(false);
    };

    // Load settings on auth
    useEffect(() => {
        if (isAuthenticated) {
            loadProducts();
            getLabSettings().then(settings => {
                setEnableLocalLab(settings.enableLocalLab);
                setEnableFujiRouting(settings.enableFujiRouting || false);
                setProductVisibility(settings.productVisibility || {});
            });
        }
    }, [isAuthenticated]);

    const handleToggleLab = async (checked: boolean) => {
        setEnableLocalLab(checked);
        await saveLabSettings({ enableLocalLab: checked });
    };

    const handleToggleFuji = async (checked: boolean) => {
        setEnableFujiRouting(checked);
        await saveLabSettings({ enableFujiRouting: checked });
    };

    const handleReprocess = async (orderId: string) => {
        if (!confirm('¿Reprocesar orden? Esto enviará los archivos nuevamente al laboratorio/hotfolder.')) return;
        try {
            const res = await fetch(`/api/orders/${orderId}/reprocess`, { method: 'POST' });
            if (res.ok) {
                alert('Orden enviada a reproceso correctamente.');
            } else {
                alert('Error al reprocesar.');
            }
        } catch (e) {
            console.error(e);
            alert('Error de conexión.');
        }
    };

    const [activeTab, setActiveTab] = useState<'dashboard' | 'catalog'>('dashboard');

    if (!isAuthenticated) {
        return (
            <div className="min-h-screen bg-gray-50 flex flex-col">
                <header className="bg-white shadow-sm p-4">
                    <h1 className="text-xl font-bold text-[#2D3A52] text-center">Panel de Acceso</h1>
                </header>
                <div className="flex-1 flex items-center justify-center">
                    <AdminLogin onLogin={(role) => {
                        if (role === 'validator') {
                            // Redirect to validator page
                            window.location.href = '/validador';
                            return;
                        }
                        setIsAuthenticated(true);
                        setUserRole(role);
                        // loadProducts called in useEffect
                    }} />
                </div>
            </div>
        );
    }

    // Helper to render a product row
    const ProductRow = ({ p, colorClass = "bg-gray-50", textClass = "text-gray-400" }: { p: any, colorClass?: string, textClass?: string }) => (
        <div key={p.id} className={`flex items-center justify-between p-3 rounded-xl transition-colors ${colorClass}`}>
            <div className="flex items-center gap-3">
                <button
                    onClick={async () => {
                        const newVisible = !(productVisibility[p.sku] !== false);
                        setProductVisibility(prev => ({ ...prev, [p.sku]: newVisible }));
                        await saveProductVisibility(p.sku, newVisible);
                    }}
                    className={`w-8 h-8 rounded-full flex items-center justify-center transition-colors ${productVisibility[p.sku] !== false
                        ? 'bg-emerald-100 text-emerald-600 hover:bg-emerald-200'
                        : 'bg-gray-200 text-gray-400 hover:bg-gray-300'
                        }`}
                    title={productVisibility[p.sku] !== false ? "Visible" : "Oculto"}
                >
                    <i className={`ri-eye-${productVisibility[p.sku] !== false ? 'line' : 'off-line'} text-lg`}></i>
                </button>
                <div>
                    <div className={`font-medium text-sm text-[#2D3A52] ${productVisibility[p.sku] === false ? 'opacity-50 line-through' : ''}`}>
                        {p.description}
                    </div>
                    <div className={`text-xs ${textClass}`}>{p.sku}</div>
                </div>
            </div>
            <div className="flex items-center gap-2">
                {p.isCollage && (
                    <div className="flex flex-col items-end mr-2">
                        <label className="text-[10px] text-gray-400 uppercase font-bold">Max Fotos</label>
                        <input
                            type="number"
                            className="w-16 p-1 text-right text-xs border border-gray-200 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                            defaultValue={p.maxPhotos || 8}
                            min={2}
                            max={8}
                            onBlur={async (e) => {
                                const val = parseInt(e.target.value);
                                if (val !== p.maxPhotos) {
                                    await updateProductConfig(p.id, { maxPhotos: val });
                                }
                            }}
                        />
                    </div>
                )}
                <span className="text-sm font-bold text-[#2D3A52]">$</span>
                <input
                    type="number"
                    className="w-20 p-1.5 text-right text-sm border border-gray-200 rounded-lg focus:ring-2 focus:ring-[#D75F1E] focus:border-[#D75F1E] outline-none transition-all"
                    defaultValue={p.price}
                    onBlur={async (e) => {
                        const newPrice = parseFloat(e.target.value);
                        if (newPrice !== p.price) {
                            await updateProductPrice(p.id, newPrice);
                        }
                    }}
                />
            </div>
        </div>
    );

    // Helper to render an album product row with variants
    const AlbumProductRow = ({ p, colorClass = "bg-orange-50", textClass = "text-orange-400" }: { p: any, colorClass?: string, textClass?: string }) => {
        const config = p.albumConfig ? (typeof p.albumConfig === 'string' ? JSON.parse(p.albumConfig) : p.albumConfig) : { variants: [] };
        const variants = config.variants || [];

        const updateVariant = async (variantId: string, updates: any) => {
            const newVariants = variants.map((v: any) => v.id === variantId ? { ...v, ...updates } : v);
            const newConfig = { ...config, variants: newVariants };
            await updateProductConfig(p.id, { albumConfig: JSON.stringify(newConfig) });
            loadProducts();
        };

        return (
            <div key={p.id} className={`p-4 rounded-xl border border-gray-100 space-y-4 ${colorClass}`}>
                <div className="flex items-center justify-between border-b border-gray-200/50 pb-2">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-white flex items-center justify-center text-[#D75F1E]">
                            <i className="ri-book-line text-lg"></i>
                        </div>
                        <div>
                            <div className="font-bold text-sm text-[#2D3A52]">{p.name}</div>
                            <div className={`text-[10px] font-bold uppercase tracking-widest ${textClass}`}>{p.sku}</div>
                        </div>
                    </div>
                </div>

                <div className="space-y-2">
                    {variants.map((v: any) => (
                        <div key={v.id} className="bg-white/60 p-2 rounded-lg flex items-center gap-3 text-xs">
                            <button
                                onClick={() => updateVariant(v.id, { visible: v.visible === false })}
                                className={`w-6 h-6 rounded-full flex items-center justify-center transition-colors ${v.visible !== false ? 'bg-emerald-100 text-emerald-600' : 'bg-gray-200 text-gray-400'}`}
                            >
                                <i className={`ri-eye-${v.visible !== false ? 'line' : 'off-line'}`}></i>
                            </button>
                            <input
                                type="text"
                                className="flex-1 bg-transparent border-b border-transparent focus:border-[#D75F1E] outline-none font-bold"
                                defaultValue={v.name}
                                onBlur={(e) => v.name !== e.target.value && updateVariant(v.id, { name: e.target.value })}
                            />
                            <div className="flex items-center gap-1">
                                <i className="ri-pages-line text-gray-400"></i>
                                <input
                                    type="number"
                                    className="w-10 bg-transparent text-center outline-none focus:text-[#D75F1E]"
                                    defaultValue={v.pages}
                                    onBlur={(e) => v.pages !== parseInt(e.target.value) && updateVariant(v.id, { pages: parseInt(e.target.value) })}
                                />
                            </div>
                            <div className="flex items-center gap-1 bg-white px-2 py-1 rounded border border-gray-100">
                                <span className="text-gray-400">$</span>
                                <input
                                    type="number"
                                    className="w-16 text-right outline-none font-black text-[#D75F1E]"
                                    defaultValue={v.price}
                                    onBlur={(e) => v.price !== parseFloat(e.target.value) && updateVariant(v.id, { price: parseFloat(e.target.value) })}
                                />
                            </div>
                        </div>
                    ))}
                </div>
            </div>
        );
    };

    // Helper to render a promotion pack product row
    const PackProductRow = ({ p, quantities }: { p: any, quantities: number[] }) => {
        const config = p.albumConfig ? (typeof p.albumConfig === 'string' ? JSON.parse(p.albumConfig) : p.albumConfig) : { packs: [] };
        const packs = config.packs || [];

        // Initialize missing packs if needed
        useEffect(() => {
            const hasAll = quantities.every(q => packs.some((pkg: any) => pkg.qty === q));
            if (!hasAll && products.length > 0) {
                const newPacks = quantities.map(q => {
                    const existing = packs.find((pkg: any) => pkg.qty === q);
                    return existing || { qty: q, price: p.price * q };
                });
                const newConfig = { ...config, packs: newPacks };
                updateProductConfig(p.id, { albumConfig: JSON.stringify(newConfig) }).then(() => loadProducts());
            }
        }, []);

        const updatePackPrice = async (qty: number, newPrice: number) => {
            const newPacks = packs.map((pkg: any) => pkg.qty === qty ? { ...pkg, price: newPrice } : pkg);
            const newConfig = { ...config, packs: newPacks };
            await updateProductConfig(p.id, { albumConfig: JSON.stringify(newConfig) });
            loadProducts();
        };

        return (
            <div key={p.id} className="p-4 rounded-xl border border-brand-100 bg-brand-50/30 space-y-4">
                <div className="flex items-center justify-between border-b border-brand-100 pb-2">
                    <div className="flex items-center gap-3">
                        <div className="w-8 h-8 rounded-full bg-brand-500 flex items-center justify-center text-white">
                            <i className="ri-price-tag-3-line text-lg"></i>
                        </div>
                        <div>
                            <div className="font-bold text-sm text-[#2D3A52]">{p.description}</div>
                            <div className="text-[10px] font-bold uppercase tracking-widest text-brand-400">{p.sku}</div>
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    {quantities.map(q => {
                        const pack = packs.find((pkg: any) => pkg.qty === q);
                        return (
                            <div key={q} className="bg-white p-3 rounded-lg border border-brand-100 flex items-center justify-between">
                                <span className="text-xs font-bold text-brand-600">Pack {q}</span>
                                <div className="flex items-center gap-1">
                                    <span className="text-[10px] text-gray-400 font-bold">$</span>
                                    <input
                                        type="number"
                                        className="w-16 text-right text-sm font-black text-brand-500 outline-none"
                                        defaultValue={pack?.price || p.price * q}
                                        onBlur={(e) => {
                                            const val = parseFloat(e.target.value);
                                            if (pack?.price !== val) updatePackPrice(q, val);
                                        }}
                                    />
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <div className="min-h-screen bg-white text-[#2D3A52] p-8">
            <AutoRefresh intervalMs={15000} />
            <div className="max-w-7xl mx-auto">
                <header className="flex flex-col gap-6 mb-8">
                    <div className="flex justify-between items-center">
                        <div>
                            <h1 className="text-4xl font-bold text-[#2D3A52]">
                                Panel de Administración
                            </h1>
                            <p className="text-[#2D3A52]/70 mt-2 text-lg">
                                Gestión de órdenes, precios y configuración global
                            </p>
                        </div>
                        <div className="flex items-center gap-4">
                            <a href="/validador" className="bg-[#2D3A52]/10 text-[#2D3A52] px-4 py-2 rounded-lg font-medium hover:bg-[#2D3A52]/20 transition-colors text-sm">
                                Ir a Validador
                            </a>
                            <button
                                onClick={() => setIsAuthenticated(false)}
                                className="bg-red-50 text-red-600 px-4 py-2 rounded-lg font-medium hover:bg-red-100 transition-colors text-sm"
                            >
                                Cerrar Sesión
                            </button>
                        </div>
                    </div>

                    {/* Tabs */}
                    <div className="flex border-b border-gray-200">
                        <button
                            onClick={() => setActiveTab('dashboard')}
                            className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'dashboard'
                                ? 'border-[#D75F1E] text-[#D75F1E]'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <i className="ri-dashboard-line mr-2"></i>
                            Tablero Principal
                        </button>
                        <button
                            onClick={() => setActiveTab('catalog')}
                            className={`px-6 py-3 font-medium text-sm transition-colors border-b-2 ${activeTab === 'catalog'
                                ? 'border-[#D75F1E] text-[#D75F1E]'
                                : 'border-transparent text-gray-500 hover:text-gray-700'
                                }`}
                        >
                            <i className="ri-shopping-bag-3-line mr-2"></i>
                            Catálogo de Productos
                        </button>
                    </div>
                </header>

                {activeTab === 'dashboard' ? (
                    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
                        {/* LEFTSIDE: Orders */}
                        <div className="lg:col-span-2 space-y-6">
                            <div className="flex items-center justify-between">
                                <h2 className="text-2xl font-bold text-[#2D3A52]">Órdenes Recientes</h2>
                                <div className="bg-gradient-to-r from-[#CEDFE7] to-[#FCF4F3] px-4 py-1.5 rounded-xl border border-white/50 text-sm shadow-sm">
                                    Total: <span className="font-bold text-[#D75F1E]">{totalOrders}</span>
                                </div>
                            </div>

                            <div className="bg-white border border-[#2D3A52]/10 rounded-2xl overflow-hidden shadow-xl">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse">
                                        <thead>
                                            <tr className="bg-[#2D3A52]/5 text-xs uppercase tracking-wider text-[#2D3A52]/70">
                                                <th className="p-4 font-semibold">ID</th>
                                                <th className="p-4 font-semibold">Productos</th>
                                                <th className="p-4 font-semibold">Estado</th>
                                                <th className="p-4 font-semibold">Total</th>
                                                <th className="p-4 font-semibold text-right">Acción</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-[#2D3A52]/10">
                                            {initialOrders.map((order) => (
                                                <tr key={order.id} className="hover:bg-[#2D3A52]/5">
                                                    <td className="p-4 text-sm font-mono">
                                                        {order.orderNumber ? `#${order.orderNumber}` : order.id.slice(0, 8)}
                                                    </td>
                                                    <td className="p-4 text-sm text-[#2D3A52]">
                                                        {(() => {
                                                            try {
                                                                const items = typeof order.items === 'string' ? JSON.parse(order.items) : order.items;
                                                                if (!Array.isArray(items)) return '-';
                                                                return (
                                                                    <div className="space-y-1">
                                                                        {items.map((item: any, idx: number) => (
                                                                            <div key={idx} className="flex flex-col">
                                                                                <span className="font-bold">{item.size?.name || 'Producto'}</span>
                                                                                <span className="text-xs text-gray-500">{item.size?.dimensions}</span>
                                                                            </div>
                                                                        ))}
                                                                    </div>
                                                                );
                                                            } catch (e) { return 'Error datos'; }
                                                        })()}
                                                    </td>
                                                    <td className="p-4"><StatusBadge status={order.status} /></td>
                                                    <td className="p-4 font-bold">${order.total}</td>
                                                    <td className="p-4 text-right">
                                                        {order.status === 'pending' ? (
                                                            <ValidateButton orderId={order.id} />
                                                        ) : (
                                                            <div className="flex items-center justify-end gap-2">
                                                                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#2D3A52]/40 bg-[#2D3A52]/5 px-3 py-1 rounded-full">
                                                                    Validado
                                                                </span>
                                                                <button
                                                                    onClick={() => handleReprocess(order.id)}
                                                                    className="p-1 text-blue-600 hover:bg-blue-50 rounded"
                                                                    title="Reprocesar (Reenviar archivos)"
                                                                >
                                                                    <i className="ri-refresh-line"></i>
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <div className="p-4 bg-gray-50 flex justify-center gap-2">
                                    {page > 1 && <a href={`/admin?page=${page - 1}`} className="px-3 py-1 bg-white border rounded text-sm">Prev</a>}
                                    {page < totalPages && <a href={`/admin?page=${page + 1}`} className="px-3 py-1 bg-white border rounded text-sm">Next</a>}
                                </div>
                            </div>
                        </div>

                        {/* RIGHTSIDE: Quick Config & Status */}
                        <div className="space-y-8">
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-lg mb-4 text-[#2D3A52]">Impresoras</h3>
                                <PrinterStatusWidget />
                            </div>

                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100 space-y-4">
                                <div className="flex justify-between items-center mb-2">
                                    <h3 className="font-bold text-lg text-[#2D3A52]">Configuración</h3>
                                </div>

                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                                    <div>
                                        <div className="font-medium text-sm">Laboratorio Local</div>
                                        <div className="text-xs text-gray-500">Habilitar categoría de laboratorio</div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={enableLocalLab}
                                            onChange={(e) => handleToggleLab(e.target.checked)}
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-[#D75F1E]"></div>
                                    </label>
                                </div>

                                <div className="flex items-center justify-between p-3 bg-gray-50 rounded-xl">
                                    <div>
                                        <div className="font-medium text-sm">Laboratorio Inkjet Fujifilm</div>
                                        <div className="text-xs text-gray-500 max-w-[200px]">Redirige órdenes al Hotfolder de Fujifilm (C:\Fuji_Hotfolder)</div>
                                    </div>
                                    <label className="relative inline-flex items-center cursor-pointer">
                                        <input
                                            type="checkbox"
                                            className="sr-only peer"
                                            checked={enableFujiRouting}
                                            onChange={(e) => handleToggleFuji(e.target.checked)}
                                        />
                                        <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-green-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-green-600"></div>
                                    </label>
                                </div>
                            </div>
                        </div>
                    </div>
                ) : (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                        {/* INSTANT PRODUCTS COLUMN */}
                        <div className="space-y-6">
                            <h2 className="text-2xl font-bold text-[#D75F1E] flex items-center gap-2">
                                <i className="ri-printer-line"></i> Instantánea
                            </h2>

                            {/* Classic */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-gray-700 mb-4 border-b pb-2">Formatos Clásicos</h3>
                                <div className="space-y-3">
                                    {products.filter(p => (!p.category || p.category === 'instant') && !p.isCollage && !p.isOverlay).map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-gray-50 hover:bg-gray-100" />
                                    ))}
                                    {products.filter(p => (!p.category || p.category === 'instant') && !p.isCollage && !p.isOverlay).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay productos instantáneos clásicos configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Collage */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-purple-600 mb-4 border-b pb-2">Composiciones Collage</h3>
                                <div className="space-y-3">
                                    {products.filter(p => (!p.category || p.category === 'instant') && p.isCollage).map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-purple-50 hover:bg-purple-100" textClass="text-purple-400" />
                                    ))}
                                    {products.filter(p => (!p.category || p.category === 'instant') && p.isCollage).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay productos instantáneos collage configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Overlay */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-pink-600 mb-4 border-b pb-2">Marcos Creativos (Overlays)</h3>
                                <div className="space-y-3">
                                    {products.filter(p => (!p.category || p.category === 'instant') && p.isOverlay).map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-pink-50 hover:bg-pink-100" textClass="text-pink-400" />
                                    ))}
                                    {products.filter(p => (!p.category || p.category === 'instant') && p.isOverlay).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay marcos creativos instantáneos configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Albums */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-[#D75F1E] mb-4 border-b pb-2">Álbumes Fotográficos</h3>
                                <div className="space-y-4">
                                    {products.filter(p => p.category === 'album_instant').map(p => (
                                        <AlbumProductRow key={p.id} p={p} colorClass="bg-orange-50" textClass="text-orange-400" />
                                    ))}
                                </div>
                            </div>
                        </div>

                        {/* LAB PRODUCTS COLUMN */}
                        <div className="space-y-6">
                            <h2 className="text-2xl font-bold text-indigo-600 flex items-center gap-2">
                                <i className="ri-flask-line"></i> Laboratorio
                            </h2>

                            {/* Classic */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-indigo-700 mb-4 border-b pb-2">Formatos Clásicos</h3>
                                <div className="space-y-4">
                                    {/* Promociones Especiales */}
                                    {products.find(p => p.sku === 'PIC1015L') && (
                                        <PackProductRow p={products.find(p => p.sku === 'PIC1015L')} quantities={[50, 100, 300, 500]} />
                                    )}
                                    {products.find(p => p.sku === 'PIC1318L') && (
                                        <PackProductRow p={products.find(p => p.sku === 'PIC1318L')} quantities={[50, 100]} />
                                    )}

                                    {products.filter(p => p.category === 'lab' && !p.isCollage && !p.isOverlay && p.sku !== 'PIC1015L' && p.sku !== 'PIC1318L').map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-indigo-50/50 hover:bg-indigo-50" textClass="text-indigo-400" />
                                    ))}
                                    {products.filter(p => p.category === 'lab' && !p.isCollage && !p.isOverlay).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay productos de laboratorio clásicos configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Collage */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-indigo-600 mb-4 border-b pb-2 border-indigo-100">Composiciones Collage</h3>
                                <div className="space-y-3">
                                    {products.filter(p => p.category === 'lab' && p.isCollage).map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-indigo-50 hover:bg-indigo-100" textClass="text-indigo-500" />
                                    ))}
                                    {products.filter(p => p.category === 'lab' && p.isCollage).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay productos de laboratorio collage configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Overlay */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-pink-700 mb-4 border-b pb-2">Marcos Creativos (Overlays)</h3>
                                <div className="space-y-3">
                                    {products.filter(p => p.category === 'lab' && p.isOverlay).map(p => (
                                        <ProductRow key={p.id} p={p} colorClass="bg-pink-50 hover:bg-pink-100" textClass="text-pink-400" />
                                    ))}
                                    {products.filter(p => p.category === 'lab' && p.isOverlay).length === 0 && (
                                        <div className="text-center py-4 text-sm text-gray-400 italic">
                                            No hay marcos creativos de laboratorio configurados
                                        </div>
                                    )}
                                </div>
                            </div>

                            {/* Albums */}
                            <div className="bg-white p-6 rounded-2xl shadow-lg border border-gray-100">
                                <h3 className="font-bold text-indigo-800 mb-4 border-b pb-2">Álbumes Laboratorio</h3>
                                <div className="space-y-4">
                                    {products.filter(p => p.category === 'album_lab').map(p => (
                                        <AlbumProductRow key={p.id} p={p} colorClass="bg-indigo-50" textClass="text-indigo-400" />
                                    ))}
                                </div>
                            </div>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
}

function StatusBadge({ status }: { status: string }) {
    const styles: Record<string, string> = {
        pending: "bg-yellow-100 text-yellow-700 border-yellow-200",
        paid: "bg-emerald-100 text-emerald-700 border-emerald-200",
        validated: "bg-[#CEDFE7] text-[#2D3A52] border-[#2D3A52]/10",
        cancelled: "bg-red-100 text-red-700 border-red-200",
    };

    const style = styles[status] || "bg-gray-100 text-gray-600 border-gray-200";
    return <span className={`px-2 py-1 rounded text-xs font-bold border ${style}`}>{status}</span>;
}
