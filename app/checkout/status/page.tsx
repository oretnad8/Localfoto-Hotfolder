'use client';

import { useSearchParams, useRouter } from 'next/navigation';
import { Suspense, useState, useEffect } from 'react';
import FinalCode from '../../components/FinalCode';
import Link from 'next/link';

function StatusContent() {
    const searchParams = useSearchParams();
    const router = useRouter();
    const status = searchParams.get('status');
    const paymentId = searchParams.get('payment_id');
    const orderId = searchParams.get('external_reference');

    const isApproved = status === 'approved';
    const isPending = status === 'pending' || status === 'in_process';
    const isFailure = status === 'failure' || status === 'rejected' || status === 'null';

    // State to hold the fetched order data
    const [finalizedOrder, setFinalizedOrder] = useState<any>(null);
    const [isFinalizing, setIsFinalizing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Redirect on failure
    // Redirect on failure
    useEffect(() => {
        if (isFailure) {
            const timer = setTimeout(() => {
                window.location.href = '/?screen=2';
            }, 3000);
            return () => clearTimeout(timer);
        }
    }, [isFailure]);

    useEffect(() => {
        // Function to fetch the full order details
        const finalizeOrder = async () => {
            if (orderId && !finalizedOrder && !isFinalizing) {
                setIsFinalizing(true);
                setError(null);

                try {
                    // We call the finalize API which returns the order details
                    // This is safe to call multiple times as the backend handles idempotency
                    const response = await fetch('/api/orders/finalize', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({ orderId }),
                    });

                    if (response.ok) {
                        const data = await response.json();
                        setFinalizedOrder(data.order);
                    } else {
                        console.error('Failed to retrieve order details');
                        setError('No se pudo recuperar la información del pedido.');
                    }
                } catch (error) {
                    console.error('Error fetching order:', error);
                    setError('Hubo un error al conectar con el servidor.');
                } finally {
                    setIsFinalizing(false);
                }
            }
        };

        // Only attempt to finalize/fetch if we have an order ID and it's not a failure status
        if (orderId && !isFailure) {
            finalizeOrder();
        }
    }, [orderId, finalizedOrder, isFailure]); // Removed isFinalizing to prevent loop

    // OPTION 1: Data Loaded Successfully -> Show FinalCode
    if (finalizedOrder) {
        return (
            <FinalCode
                orderData={finalizedOrder}
                onNewOrder={() => window.location.href = '/'}
            />
        );
    }

    // OPTION 2: Loading State
    if (isFinalizing || (isApproved && !finalizedOrder && !error)) {
        return (
            <div className="min-h-screen bg-white flex flex-col items-center justify-center p-4">
                <div className="w-16 h-16 border-4 border-brand-200 border-t-brand-600 rounded-full animate-spin mb-4"></div>
                <h2 className="text-xl font-bold text-[#2D3A52]">Finalizando tu pedido...</h2>
                <p className="text-[#2D3A52]/70 mt-2">Por favor espera un momento.</p>
            </div>
        );
    }

    // OPTION 3: Error or Non-Approved Status
    // If we have an explicit error fetching the order, OR if the payment status is not approved
    return (
        <div className="min-h-screen bg-white px-8 py-12 flex items-center justify-center">
            <div className="max-w-md w-full text-center">
                <div className={`w-24 h-24 rounded-full flex items-center justify-center mx-auto mb-8 ${isApproved ? 'bg-green-100' : isPending ? 'bg-yellow-100' : 'bg-red-100'
                    }`}>
                    <i className={`text-4xl ${isApproved
                        ? 'ri-checkbox-circle-line text-green-600'
                        : isPending
                            ? 'ri-time-line text-yellow-600'
                            : 'ri-close-circle-line text-red-600'
                        }`}></i>
                </div>

                <h1 className="text-3xl font-bold text-[#2D3A52] mb-4">
                    {isApproved ? '¡Pago Exitoso!' : isPending ? 'Pago Pendiente' : 'Pago Fallido'}
                </h1>

                <p className="text-lg text-[#2D3A52]/70 mb-8">
                    {/* If we are here with isApproved=true, it means we failed to fetch the order details */}
                    {isApproved
                        ? (error || `Tu pago (ID: ${paymentId}) fue exitoso, pero no pudimos cargar los detalles del pedido.`)
                        : isPending
                            ? 'Estamos procesando tu pago. Te notificaremos cuando se complete.'
                            : 'Hubo un problema al procesar tu pago. Por favor intenta nuevamente.'
                    }
                </p>

                <div className="space-y-4">
                    {/* If approved but failed to load, allow retry fetching or go home */}
                    {isApproved ? (
                        <button
                            onClick={() => window.location.reload()}
                            className="block w-full bg-brand-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-700 transition-all"
                        >
                            Reintentar Cargar Pedido
                        </button>
                    ) : (
                        <button
                            onClick={() => window.location.href = '/?screen=2'}
                            className="block w-full bg-brand-600 text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-700 transition-all"
                        >
                            Intentar Nuevamente
                        </button>
                    )}

                    <Link
                        href="/?screen=1"
                        className="block w-full bg-white text-[#2D3A52] border-2 border-[#2D3A52]/10 py-4 rounded-xl font-bold text-lg hover:bg-gray-50 transition-all"
                    >
                        Volver al Inicio
                    </Link>
                </div>
            </div>
        </div>
    );
}

export default function StatusPage() {
    return (
        <Suspense fallback={
            <div className="min-h-screen flex items-center justify-center">
                <div className="w-16 h-16 border-4 border-gray-200 border-t-gray-600 rounded-full animate-spin"></div>
            </div>
        }>
            <StatusContent />
        </Suspense>
    );
}
