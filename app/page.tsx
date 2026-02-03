// app/page.tsx - Versión actualizada simplificada
'use client';

import { useState, useEffect } from 'react';
import { useSearchParams } from 'next/navigation';
import CategoryScreen from './components/CategoryScreen';
import SizeSelection from './components/SizeSelection';
import PhotoUpload from './components/PhotoUpload';
import Cart from './components/Cart';
import Confirmation from './components/Confirmation';
import Payment from './components/Payment';
import FinalCode from './components/FinalCode';
import KioskUploadView from './components/KioskUploadView';
import CollageEditorModal from './components/CollageEditorModal';
import OverlayEditorModal from './components/OverlayEditorModal';
import CalendarEditorModal from './components/CalendarEditorModal';
import AnnualCalendarEditorModal from './components/AnnualCalendarEditorModal';
import PhotoStripEditorModal from './components/PhotoStripEditorModal';
import AlbumEditorModal from './components/AlbumEditorModal';
import { Size, Photo, CartItem, Order, EditParams } from './types';
import { generateCompositeImage } from './utils/image-processor';

import { Suspense } from 'react';

function HomeContent() {
  const [currentScreen, setCurrentScreen] = useState(1);
  const searchParams = useSearchParams();

  useEffect(() => {
    const screenParam = searchParams.get('screen');
    if (screenParam) {
      const screenNum = parseInt(screenParam);
      if (!isNaN(screenNum) && screenNum >= 1) {
        setCurrentScreen(screenNum);
      }
    }
  }, [searchParams]);

  const [selectedCategory, setSelectedCategory] = useState('');
  const [selectedSize, setSelectedSize] = useState<Size | null>(null);
  const [sizeSelectionMode, setSizeSelectionMode] = useState<'single' | 'collage' | 'overlay' | 'album'>('single');
  // Progress state
  const [uploadProgress, setUploadProgress] = useState({ current: 0, total: 0 });
  const [uploadedPhotos, setUploadedPhotos] = useState<Photo[]>([]);
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [selectedAlbumVariantId, setSelectedAlbumVariantId] = useState<string>('');
  const [orderData, setOrderData] = useState<Order | null>(null);
  const [showCartIcon, setShowCartIcon] = useState(false);
  const [showExitWarning, setShowExitWarning] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isElectron, setIsElectron] = useState(false);

  useEffect(() => {
    // Check for Electron
    // @ts-ignore
    if (window.electron && window.electron.isElectron) {
      setIsElectron(true);
    }
  }, []);

  useEffect(() => {
    const savedCart = localStorage.getItem('mifoto-cart');
    if (savedCart) {
      const parsedCart = JSON.parse(savedCart);
      setCartItems(parsedCart);
      setShowCartIcon(parsedCart.length > 0);
    }
  }, []);

  useEffect(() => {
    setShowCartIcon(cartItems.length > 0);

    // Serialize cart to remove heavy file/preview data before saving
    const optimizedCart = cartItems.map(item => ({
      ...item,
      photos: item.photos ? item.photos.map(p => ({
        ...p,
        file: undefined, // Remove File object
        preview: undefined // Remove Base64 preview string if present to save space
      })) : []
    }));

    try {
      localStorage.setItem('mifoto-cart', JSON.stringify(optimizedCart));
    } catch (e) {
      console.warn('Failed to save cart to localStorage (Quota Exceeded?):', e);
    }
  }, [cartItems]);

  const handleCategorySelect = (category: string) => {
    // Allow both instant and lab
    if (category === 'instant' || category === 'lab') {
      setSelectedCategory(category);
      setSelectedCategory(category);
      // Reset mode when changing category
      setSizeSelectionMode('single');
      setCurrentScreen(2);
    }
  };

  const handleSizeSelect = (size: Size) => {
    setSelectedSize(size);
    setCurrentScreen(3);
  };

  const handlePhotosUploaded = (photos: Photo[]) => {
    setUploadedPhotos(photos);
    if (selectedSize?.isPhotoStrip) {
      setCurrentScreen(12); // Photo Strip Editor
    } else if (selectedSize?.isCollage) {
      setCurrentScreen(4); // Go to Collage Editor
    } else if (selectedSize?.isCalendar) {
      // Route based on size or SKU to decide Monthly vs Annual
      // Monthly: 10x15 (calendar_10x15)
      // Annual: 15x20, 20x30 (calendar_15x20, calendar_15x20_lab, calendar_20x30_lab)
      const isAnnual = selectedSize.id.includes('15x20') || selectedSize.id.includes('20x30');

      if (isAnnual) {
        setCurrentScreen(11); // Annual Editor
      } else {
        setCurrentScreen(10); // Monthly Editor (10x15)
      }
    } else if (selectedSize?.isOverlay) {
      setCurrentScreen(9); // Go to Overlay Editor
    } else if (selectedSize?.isAlbum) {
      setCurrentScreen(13); // Album Editor
    } else {
      setCurrentScreen(5); // Skip editor for normal flow
    }
  };

  const handleCollageSave = (collageFiles: File | File[]) => {
    // Handle both single file and array of files
    const filesArray = Array.isArray(collageFiles) ? collageFiles : [collageFiles];

    const newPhotos: Photo[] = filesArray.map((file, index) => ({
      id: `${Date.now()}-${index}`,
      name: file.name,
      preview: URL.createObjectURL(file),
      file: file
    }));

    // Replace uploaded photos with the collage result(s)
    setUploadedPhotos(newPhotos);
    setCurrentScreen(5); // Go to Cart
  };

  const handleCartConfirm = (items: CartItem[]) => {
    setCartItems(items);
    setCurrentScreen(6);
  };

  const handleOrderConfirm = (order: any) => {
    setOrderData(order);
    setCurrentScreen(7);
  };

  const handlePaymentSuccess = (paidOrder: any) => {
    setOrderData(paidOrder);
    sendToPrintingSystem(paidOrder);
  };

  const sendToPrintingSystem = async (orderData: any) => {
    console.log('Starting sendToPrintingSystem with data:', orderData);
    setIsLoading(true);
    try {
      // Deep copy created items to avoid mutating state directly
      const updatedItems = JSON.parse(JSON.stringify(orderData.items));

      // 1. Upload Photos and get server filenames
      let globalSequence = 1;

      // Extract client name and sanitize
      const rawName = orderData.customerName || 'cliente';
      const clientName = rawName.replace(/[^a-z0-9]/gi, '_').toLowerCase();

      // Format: 755_01012026 (Hmm_DDMMYYYY)
      const now = new Date();
      const hours = now.getHours();
      const minutes = now.getMinutes().toString().padStart(2, '0');
      const day = now.getDate().toString().padStart(2, '0');
      const month = (now.getMonth() + 1).toString().padStart(2, '0');
      const year = now.getFullYear();
      const timestamp = `${hours}${minutes}_${day}${month}${year}`;

      // Calculate total for progress
      let totalFilesToUpload = 0;
      orderData.items.forEach((item: any) => {
        if (item.photos) totalFilesToUpload += item.photos.filter((p: any) => p.file).length;
      });
      setUploadProgress({ current: 0, total: totalFilesToUpload });

      const BATCH_SIZE = 5;
      const CONCURRENT_BATCHES = 3; // Upload 3 batches (15 photos) in parallel

      for (let i = 0; i < orderData.items.length; i++) {
        const item = orderData.items[i];
        console.log(`Processing item ${i}:`, item);
        const rawPhotos = item.photos || [];

        // Prepare all batches first
        const itemBatches: { formData: FormData, photoIndices: number[] }[] = [];

        for (let j = 0; j < rawPhotos.length; j += BATCH_SIZE) {
          const chunk = rawPhotos.slice(j, j + BATCH_SIZE);
          const formData = new FormData();
          formData.append('sizeId', item.size.id);

          let hasFiles = false;
          const photoIndices: number[] = [];

          for (let k = 0; k < chunk.length; k++) {
            const photo = chunk[k];
            const originalIndex = j + k;

            if (photo.file) {
              let fileToUpload = photo.file;

              // Burn-in Logic for Edits (Crop, Filter, Margin, etc.)
              if (photo.editParams && (photo.editParams.filter || photo.editParams.margin || photo.editParams.background || photo.editParams.rotation || photo.editParams.crop || photo.editParams.zoom)) {
                try {
                  console.log(`Applying edits for ${photo.name}...`);
                  const imageUrl = URL.createObjectURL(fileToUpload);
                  const blob = await generateCompositeImage(imageUrl, photo.editParams);
                  URL.revokeObjectURL(imageUrl);
                  if (blob) {
                    fileToUpload = new File([blob], photo.name, { type: 'image/jpeg', lastModified: Date.now() });
                  }
                } catch (err) {
                  console.error("Error applying edits", err);
                }
              }

              formData.append('photos', fileToUpload);

              // Generate Custom Name
              const seqStr = globalSequence.toString().padStart(3, '0');
              const customName = `${clientName}_${timestamp}_${seqStr}.jpg`;
              formData.append('customNames', customName);

              globalSequence++;
              hasFiles = true;
              photoIndices.push(originalIndex);
            }
          }

          if (hasFiles) {
            itemBatches.push({ formData, photoIndices });
          }
        }

        // Process batches with concurrency
        for (let b = 0; b < itemBatches.length; b += CONCURRENT_BATCHES) {
          const batchSlice = itemBatches.slice(b, b + CONCURRENT_BATCHES);

          await Promise.all(batchSlice.map(async (batchData) => {
            try {
              const response = await fetch('/api/upload-photos', {
                method: 'POST',
                body: batchData.formData,
              });

              if (response.ok) {
                // Update progress
                const uploadedCount = (batchData.formData.getAll('photos') as File[]).length;
                setUploadProgress(prev => ({
                  ...prev,
                  current: Math.min(prev.current + uploadedCount, totalFilesToUpload)
                }));

                const result = await response.json();

                // Map result files back to updatedItems
                if (result.files && result.files.length > 0) {
                  result.files.forEach((serverFile: any, idx: number) => {
                    if (idx < batchData.photoIndices.length) {
                      const originalIndex = batchData.photoIndices[idx];
                      updatedItems[i].photos[originalIndex] = {
                        ...updatedItems[i].photos[originalIndex],
                        fileName: serverFile.fileName,
                        file: undefined
                      };
                    }
                  });
                }
              } else {
                console.error('Error uploading batch for size', item.size.id, response.status);
                throw new Error(`Upload failed for size ${item.size.name}`);
              }
            } catch (err) {
              console.error('Batch upload error:', err);
              throw err;
            }
          }));
        }
      }

      console.log('All photos uploaded. Creating order in DB with items:', updatedItems);

      // 2. Create Order in Database
      const finalOrder = {
        client: {
          name: orderData.customerName,
          kiosk: orderData.kiosk,
          // email: orderData.customerEmail 
        },
        items: updatedItems,
        total: orderData.total,
        paymentMethod: orderData.paymentMethod,
        status: orderData.status
      };

      const createResponse = await fetch('/api/orders', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(finalOrder),
      });

      console.log('Order creation response status:', createResponse.status);

      if (!createResponse.ok) {
        const errText = await createResponse.text();
        console.error('Order creation failed:', errText);
        throw new Error('Failed to create order: ' + errText);
      }

      const createdOrder = await createResponse.json();
      console.log('Order created successfully:', createdOrder);

      // Merge server response (orderNumber) into local state
      setOrderData(prev => ({
        ...prev!,
        ...orderData, // ensure we keep existing fields
        orderNumber: createdOrder.orderNumber, // Add the number from server!
        id: createdOrder.orderId || prev!.id
      }));

      // Clear cart and photos after successful order
      setCartItems([]);
      setUploadedPhotos([]);
      setShowCartIcon(false);
      localStorage.removeItem('mifoto-cart');

      setCurrentScreen(8);
    } catch (error) {
      console.error('Error sending to printing system:', error);
      alert('Hubo un error al procesar el pedido. Por favor intente nuevamente. Ver consola para detalles.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleNewOrder = () => {
    setCurrentScreen(1);
    setSelectedCategory('');
    setSelectedSize(null);
    setUploadedPhotos([]);
    setCartItems([]);
    setOrderData(null);
    setShowCartIcon(false);
    localStorage.removeItem('mifoto-cart');
  };

  const handleBackToMain = () => {
    if (cartItems.length > 0 || uploadedPhotos.length > 0) {
      setShowExitWarning(true);
    } else {
      setCurrentScreen(1);
    }
  };

  const confirmExit = () => {
    setCurrentScreen(1);
    setSelectedCategory('');
    setSelectedSize(null);
    setUploadedPhotos([]);
    setCartItems([]);
    setOrderData(null);
    setShowCartIcon(false);
    setShowExitWarning(false);
    localStorage.removeItem('mifoto-cart');
  };

  const showCart = () => {
    setCurrentScreen(5);
  };

  return (
    <div className="min-h-screen bg-white relative">
      {/* Loading overlay */}
      {isLoading && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 text-center max-w-md w-full mx-4">
            <div className="w-16 h-16 bg-[#D75F1E] rounded-full flex items-center justify-center mx-auto mb-4 animate-pulse">
              <i className="ri-upload-cloud-fill text-white text-2xl"></i>
            </div>
            <h3 className="text-xl font-bold text-[#2D3A52] mb-2">Enviando Fotos</h3>
            <p className="text-[#2D3A52]/70 mb-4">Tus recuerdos se están transfiriendo...</p>

            {/* Progress Bar */}
            {uploadProgress.total > 0 ? (
              <div className="mt-4">
                <div className="flex justify-between text-xs text-[#2D3A52]/70 mb-1">
                  <span>Subiendo...</span>
                  <span>{Math.round((uploadProgress.current / uploadProgress.total) * 100)}%</span>
                </div>
                <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden">
                  <div
                    className="bg-[#D75F1E] h-2 rounded-full transition-all duration-300 ease-out"
                    style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                  ></div>
                </div>
                <p className="text-xs text-[#2D3A52]/50 mt-1">
                  {uploadProgress.current} de {uploadProgress.total} fotos
                </p>
              </div>
            ) : (
              // Indeterminate state if total is 0 or unknown
              <div className="w-full bg-gray-200 rounded-full h-2 overflow-hidden mt-4">
                <div className="bg-[#D75F1E] h-2 rounded-full animate-pulse" style={{ width: '75%' }}></div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Icono del carrito flotante */}
      {showCartIcon && currentScreen !== 5 && currentScreen !== 6 && currentScreen !== 7 && currentScreen !== 8 && (
        <div className="fixed top-8 right-8 z-50">
          <button
            onClick={showCart}
            className="bg-[#D75F1E] text-white w-16 h-16 rounded-full shadow-xl hover:shadow-2xl transition-all duration-300 transform hover:scale-110 cursor-pointer relative"
          >
            <i className="ri-shopping-cart-fill text-2xl"></i>
            <div className="absolute -top-2 -right-2 bg-white text-[#D75F1E] w-6 h-6 rounded-full flex items-center justify-center text-sm font-bold border-2 border-[#D75F1E]">
              {cartItems.length}
            </div>
          </button>
        </div>
      )}

      {currentScreen === 1 && (
        <CategoryScreen onCategorySelect={handleCategorySelect} />
      )}
      {currentScreen === 2 && (
        <SizeSelection
          category={selectedCategory}
          onSizeSelect={handleSizeSelect}
          onBack={handleBackToMain}
          initialMode={sizeSelectionMode}
          onModeChange={setSizeSelectionMode}
        />
      )}
      {currentScreen === 3 && (
        isElectron ? (
          <KioskUploadView
            selectedSize={selectedSize}
            onPhotosUploaded={handlePhotosUploaded}
            onBack={() => setCurrentScreen(2)}
          />
        ) : (
          <PhotoUpload
            selectedSize={selectedSize}
            initialPhotos={uploadedPhotos}
            onPhotosUploaded={handlePhotosUploaded}
            onBack={() => setCurrentScreen(2)}
          />
        )
      )}

      {/* Screen 4: Collage Editor or Image Editor */}
      {currentScreen === 4 && selectedSize?.isCollage && (
        <CollageEditorModal
          photos={uploadedPhotos}
          selectedSize={selectedSize}
          onSave={handleCollageSave}
          onClose={() => setCurrentScreen(3)} // Back to upload
        />
      )}

      {/* Screen 9: Overlay Editor */}
      {currentScreen === 9 && selectedSize?.isOverlay && (
        <OverlayEditorModal
          photos={uploadedPhotos} // Pass all photos (supports Pairs)
          size={selectedSize}
          onClose={() => setCurrentScreen(3)}
          onSave={handleCollageSave} // Reuse collage save logic (handling File[])
        />
      )}

      {/* Screen 10: Calendar Editor */}
      {currentScreen === 10 && selectedSize?.isCalendar && (
        <CalendarEditorModal
          photos={uploadedPhotos}
          selectedSize={selectedSize}
          onClose={() => setCurrentScreen(3)}
          onSave={(calendarFiles) => {
            // Create Photo objects for all 12 generated files
            const newPhotos: Photo[] = calendarFiles.map((file, index) => ({
              id: `${Date.now()}-${index}`,
              name: file.name,
              preview: URL.createObjectURL(file), // Create blob URL for preview
              file: file
            }));

            // Replace uploaded photos with the generated calendar pages
            setUploadedPhotos(newPhotos);
            setCurrentScreen(5); // Go to Cart
          }}
        />
      )}

      {/* Screen 11: Annual Calendar Editor */}
      {currentScreen === 11 && selectedSize && (
        <AnnualCalendarEditorModal
          photos={uploadedPhotos}
          selectedSize={selectedSize}
          onClose={() => setCurrentScreen(3)}
          onSave={(file) => {
            const newPhoto: Photo = {
              id: `${Date.now()}`,
              name: file.name,
              preview: URL.createObjectURL(file), // Create blob URL for preview
              file: file
            };
            setUploadedPhotos([newPhoto]);
            setCurrentScreen(5); // Go to Cart
          }}
        />
      )}

      {/* Screen 12: Photo Strip Editor */}
      {currentScreen === 12 && selectedSize?.isPhotoStrip && (
        <PhotoStripEditorModal
          photos={uploadedPhotos}
          selectedSize={selectedSize}
          onClose={() => setCurrentScreen(3)}
          onSave={handleCollageSave} // Reusing handleCollageSave as it handles File -> Photo
        />
      )}

      {/* Screen 13: Album Editor */}
      {currentScreen === 13 && selectedSize?.isAlbum && (
        <AlbumEditorModal
          photos={uploadedPhotos}
          selectedSize={selectedSize}
          selectedVariantId={selectedAlbumVariantId}
          onVariantChange={setSelectedAlbumVariantId}
          onClose={() => setCurrentScreen(3)}
          onAddMorePhotos={(variantId: string | undefined) => {
            if (variantId) setSelectedAlbumVariantId(variantId);
            setCurrentScreen(3);
          }}
          onSave={(albumFiles) => {
            // Create Photo objects for all album pages
            const newPhotos: Photo[] = albumFiles.map((file, index) => ({
              id: `${Date.now()}-${index}`,
              name: file.name,
              preview: URL.createObjectURL(file), // Create blob URL for preview
              file: file
            }));

            // Replace uploaded photos with the generated album pages
            setUploadedPhotos(newPhotos);
            setCurrentScreen(5); // Go to Cart
          }}
        />
      )}

      {currentScreen === 5 && (
        <Cart
          items={cartItems}
          selectedSize={selectedSize}
          photos={uploadedPhotos}
          onConfirm={handleCartConfirm}
          onBack={() => setCurrentScreen(3)}
          onAddMore={() => setCurrentScreen(2)} // Volver a selección de tamaño
          onUpdateCart={setCartItems}
          onClearNewPhotos={() => setUploadedPhotos([])}
        />
      )}
      {currentScreen === 6 && (
        <Confirmation
          cartItems={cartItems}
          onConfirm={handleOrderConfirm}
          onBack={() => setCurrentScreen(5)}
        />
      )}
      {currentScreen === 7 && orderData && (
        <Payment
          orderData={orderData}
          onPaymentSuccess={handlePaymentSuccess}
          onBack={() => setCurrentScreen(6)}
        />
      )}
      {currentScreen === 8 && orderData && (
        <FinalCode
          orderData={orderData}
          onNewOrder={handleNewOrder}
        />
      )}

      {/* Modal de advertencia de salida */}
      {showExitWarning && (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
          <div className="bg-white rounded-2xl p-8 max-w-md mx-4">
            <div className="text-center mb-6">
              <div className="w-16 h-16 bg-yellow-100 rounded-full flex items-center justify-center mx-auto mb-4">
                <i className="ri-alert-line text-yellow-600 text-2xl"></i>
              </div>
              <h3 className="text-xl font-bold text-[#2D3A52] mb-2">¿Salir sin guardar?</h3>
              <p className="text-[#2D3A52]/70">
                Perderás el pedido actual. ¿Deseas continuar?
              </p>
            </div>

            <div className="flex gap-4">
              <button
                onClick={() => setShowExitWarning(false)}
                className="flex-1 bg-gray-100 text-[#2D3A52] py-3 px-4 rounded-xl font-medium hover:bg-gray-200 transition-colors duration-200 whitespace-nowrap"
              >
                Continuar
              </button>
              <button
                onClick={confirmExit}
                className="flex-1 bg-[#D75F1E] text-white py-3 px-4 rounded-xl font-medium hover:bg-[#D75F1E]/90 transition-colors duration-200 whitespace-nowrap"
              >
                Salir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default function Home() {
  return (
    <Suspense fallback={
      <div className="min-h-screen bg-white flex items-center justify-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#D75F1E]"></div>
      </div>
    }>
      <HomeContent />
    </Suspense>
  );
}