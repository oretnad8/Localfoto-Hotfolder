'use client';

import { useState, useEffect } from 'react';
import { Size, Photo, CartItem } from '../types';

interface CartProps {
  items: CartItem[];
  selectedSize: Size | null;
  photos: Photo[];
  onConfirm: (items: CartItem[]) => void;
  onBack: () => void;
  onAddMore: () => void;
  onUpdateCart?: (items: CartItem[]) => void;
  onClearNewPhotos: () => void;
}

const Cart = ({ items = [], selectedSize, photos = [], onConfirm, onBack, onAddMore, onUpdateCart, onClearNewPhotos }: CartProps) => {
  const [cartItems, setCartItems] = useState<CartItem[]>(items);
  const [showModal, setShowModal] = useState(false);
  const [hasProcessedNew, setHasProcessedNew] = useState(false);

  // Helper to check if size requires even quantity (updated to include specific pair products)
  const requiresEven = (size: Size) => {
    return !!size.requiresEven || size.id === 'kiosco_collage' || size.id === 'overlay_10x15';
  };

  // Sync props to state if items are provided externally (e.g. loaded from localStorage in parent)
  useEffect(() => {
    if (items && items.length > 0) {
      setCartItems(items);
    }
  }, [items]);

  // Handle new photos incoming from upload
  useEffect(() => {
    if (photos && photos.length > 0 && selectedSize && !hasProcessedNew) {
      const totalQuantity = photos.reduce((sum, p) => sum + (p.quantity || 1), 0);
      let subtotal = 0;

      const calculateItemSubtotal = (size: Size, total: number) => {
        // Check for promotion packs
        if (['PIC1015L', 'PIC1318L'].includes(size.id)) {
          const packs = size.albumConfig?.packs || [];
          const activePack = packs.find(p => p.qty === total);
          if (activePack) return activePack.price;
        }

        if (size.isAlbum) {
          return parseFloat(size.price);
        } else if (size.isCalendar) {
          return Math.ceil(total / 12) * parseFloat(size.price);
        } else if (requiresEven(size)) {
          return Math.ceil(total / 2) * parseFloat(size.price);
        } else {
          return total * parseFloat(size.price);
        }
      };

      subtotal = calculateItemSubtotal(selectedSize, totalQuantity);

      // Check for existing item of same size to merge
      const existingItemIndex = cartItems.findIndex((item: CartItem) => item.size.id === selectedSize.id);
      let newCartItems = [...cartItems];

      if (existingItemIndex >= 0) {
        // Merge with existing item
        const existingItem = newCartItems[existingItemIndex];

        // Combine photos
        const mergedPhotos = [...existingItem.photos, ...photos];

        const newTotal = mergedPhotos.reduce((sum, p) => sum + (p.quantity || 1), 0);
        let newSubtotal = calculateItemSubtotal(selectedSize, newTotal);

        newCartItems[existingItemIndex] = {
          ...existingItem,
          photos: mergedPhotos,
          totalPhotos: newTotal,
          subtotal: newSubtotal
        };
      } else {
        // Create New Item
        const newItem: CartItem = {
          id: Date.now(),
          size: selectedSize,
          photos: photos,
          totalPhotos: totalQuantity,
          subtotal: subtotal
        };
        newCartItems.push(newItem);
      }

      setCartItems(newCartItems);
      if (onUpdateCart) {
        onUpdateCart(newCartItems);
      }
      onClearNewPhotos(); // Signal parent to clear source photos to prevent duplication
      setHasProcessedNew(true);
    }
  }, [photos, selectedSize, hasProcessedNew, cartItems, onUpdateCart, onClearNewPhotos]);

  // Reset flag if incoming photos change (e.g. re-upload triggered)
  useEffect(() => {
    if (photos.length === 0) {
      setHasProcessedNew(false);
    }
  }, [photos]);

  const removeItem = (itemId: number) => {
    const newItems = cartItems.filter((i: CartItem) => i.id !== itemId);
    setCartItems(newItems);
    if (onUpdateCart) onUpdateCart(newItems);
  };

  const removePhoto = (itemId: number, photoId: string) => {
    let newItems = [...cartItems];
    const itemIndex = newItems.findIndex((i: CartItem) => i.id === itemId);
    if (itemIndex === -1) return;

    const item = newItems[itemIndex];
    const newPhotos = item.photos.filter((p: Photo) => p.id !== photoId);

    if (newPhotos.length === 0) {
      newItems.splice(itemIndex, 1);
    } else {
      const newTotal = newPhotos.reduce((sum, p) => sum + (p.quantity || 1), 0);

      const calculateItemSubtotal = (size: Size, total: number) => {
        if (['PIC1015L', 'PIC1318L'].includes(size.id)) {
          const packs = size.albumConfig?.packs || [];
          const activePack = packs.find(p => p.qty === total);
          if (activePack) return activePack.price;
        }
        if (size.isAlbum) return parseFloat(size.price);
        if (size.isCalendar) return Math.ceil(total / 12) * parseFloat(size.price);
        if (requiresEven(size)) return Math.ceil(total / 2) * parseFloat(size.price);
        return total * parseFloat(size.price);
      };

      const newSubtotal = calculateItemSubtotal(item.size, newTotal);
      newItems[itemIndex] = { ...item, photos: newPhotos, totalPhotos: newTotal, subtotal: newSubtotal };
    }

    setCartItems(newItems);
    if (onUpdateCart) onUpdateCart(newItems);
  };

  const handleFinalize = () => {
    // Validate pairs
    const invalidItem = cartItems.find((item: CartItem) =>
      requiresEven(item.size) && item.totalPhotos % 2 !== 0
    );

    if (invalidItem) {
      alert(`El producto ${invalidItem.size.name} requiere una cantidad par de fotos.`);
      return;
    }
    setShowModal(true);
  };

  const getTotalAmount = () => cartItems.reduce((sum: number, item: CartItem) => sum + item.subtotal, 0);
  const getTotalPhotos = () => cartItems.reduce((sum: number, item: CartItem) => sum + item.totalPhotos, 0);

  if (cartItems.length === 0 && (!photos || photos.length === 0)) {
    return (
      <div className="min-h-screen bg-white px-8 py-12 flex items-center justify-center">
        <div className="text-center">
          <div className="w-24 h-24 bg-[#FCF4F3] rounded-full flex items-center justify-center mx-auto mb-6">
            <i className="ri-shopping-cart-line text-4xl text-[#2D3A52]/50"></i>
          </div>
          <h2 className="text-2xl font-bold text-[#2D3A52] mb-4">Carrito Vacío</h2>
          <p className="text-[#2D3A52]/70 mb-8">No tienes productos en tu carrito</p>
          <button
            onClick={onAddMore}
            className="bg-brand-500 text-white px-8 py-3 rounded-xl font-bold hover:bg-brand-600 transition-colors duration-200 whitespace-nowrap"
          >
            Añadir Productos
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white px-4 py-8 sm:px-8 sm:py-12">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex flex-col sm:flex-row items-center justify-between mb-8 gap-4">
          <div className="w-full sm:w-auto flex justify-start">
            <button
              onClick={onBack}
              className="flex items-center gap-2 text-[#2D3A52] hover:text-brand-600 transition-colors duration-200 px-2 py-1"
            >
              <i className="ri-arrow-left-line text-xl"></i>
              <span className="text-base sm:text-lg font-medium">Volver</span>
            </button>
          </div>

          <div className="text-center flex-1">
            <h1 className="text-2xl sm:text-3xl font-bold text-[#2D3A52] mb-2">Tu Carrito</h1>
            <p className="text-sm sm:text-lg text-[#2D3A52]/70">Revisa tu pedido</p>
          </div>

          <div className="w-auto sm:w-24"></div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
          {/* Product List */}
          <div className="lg:col-span-2 space-y-6">
            {cartItems.map((item: CartItem, index: number) => (
              <div key={item.id} className="bg-gradient-to-r from-[#CEDFE7] to-[#FCF4F3] rounded-2xl p-4 sm:p-6">
                <div className="flex flex-col sm:flex-row justify-between items-start mb-6 gap-4">
                  <div className="w-full sm:w-auto">
                    <h3 className="text-lg sm:text-xl font-bold text-[#2D3A52] break-words">
                      Producto #{index + 1} - {item.size.name}
                      {item.size.isCalendar ?
                        <span className="block sm:inline ml-0 sm:ml-2 text-sm text-[#D75F1E] font-normal">({Math.ceil(item.totalPhotos / 12)} Calendario{Math.ceil(item.totalPhotos / 12) > 1 ? 's' : ''})</span> :
                        (requiresEven(item.size) && <span className="block sm:inline ml-0 sm:ml-2 text-sm text-brand-600 font-normal">(Pack Par)</span>)
                      }
                    </h3>
                    <p className="text-[#2D3A52]/70 text-sm sm:text-base">
                      {item.size.dimensions} • ${item.size.price} {item.size.isAlbum ? '' : (item.size.isCalendar ? '(u)' : (requiresEven(item.size) ? '(par)' : '(u)'))}
                    </p>
                    {/* Promo Info in Cart */}
                    {['PIC1015L', 'PIC1318L'].includes(item.size.id) && item.size.albumConfig?.packs?.some(p => p.qty === item.totalPhotos) && (
                      <div className="mt-2 inline-flex items-center gap-1 bg-brand-500 text-white text-[10px] font-black px-2 py-0.5 rounded-full uppercase tracking-wider">
                        <i className="ri-medal-line"></i>
                        Promoción Pack {item.totalPhotos} Aplicada
                      </div>
                    )}
                  </div>
                  <div className="text-left sm:text-right w-full sm:w-auto flex flex-row sm:flex-col justify-between items-center sm:items-end">
                    <p className="text-2xl font-bold text-brand-500">${item.subtotal.toFixed(0)}</p>
                    <button
                      onClick={() => removeItem(item.id)}
                      className="text-red-500 hover:text-red-700 text-sm sm:mt-2 underline cursor-pointer"
                    >
                      Eliminar
                    </button>
                  </div>
                </div>

                {/* Photos List */}
                <div className="space-y-4">
                  {item.photos.map((photo: Photo) => (
                    <div key={photo.id} className="bg-white/80 rounded-xl p-3 sm:p-4 flex items-center justify-between gap-3">
                      <div className="flex items-center gap-3 sm:gap-4 overflow-hidden">
                        <div className="w-12 h-12 sm:w-16 sm:h-16 bg-gray-100 rounded-lg overflow-hidden flex-shrink-0">
                          <img src={photo.preview} alt={photo.name} className="w-full h-full object-cover" />
                        </div>
                        <span className="font-medium text-[#2D3A52] truncate text-sm sm:text-base max-w-[120px] sm:max-w-[200px]">{photo.name}</span>
                      </div>
                      <button
                        onClick={() => removePhoto(item.id, photo.id)}
                        className="w-8 h-8 rounded-full bg-red-100 hover:bg-red-200 flex items-center justify-center text-red-600 transition-colors flex-shrink-0"
                      >
                        <i className="ri-delete-bin-line"></i>
                      </button>
                    </div>
                  ))}
                </div>

              </div>
            ))}

            <button
              onClick={onAddMore}
              className="w-full bg-white border-2 border-brand-500 text-brand-500 py-3 sm:py-4 rounded-xl font-bold text-base sm:text-lg hover:bg-brand-500 hover:text-white transition-all duration-200 whitespace-normal"
            >
              <i className="ri-add-line mr-2"></i>
              Añadir Más Tamaños
            </button>
          </div>

          {/* Summary */}
          <div className="lg:col-span-1">
            <div className="bg-gradient-to-br from-[#CEDFE7] to-[#FCF4F3] rounded-2xl p-6 sticky top-8">
              <h3 className="text-xl font-bold text-[#2D3A52] mb-6">Resumen del Pedido</h3>

              <div className="space-y-4 mb-6">
                <div className="flex justify-between items-center py-3 border-b border-white/50">
                  <span className="text-[#2D3A52]/70">Total Fotos:</span>
                  <span className="font-bold text-[#2D3A52]">{getTotalPhotos()}</span>
                </div>
                <div className="flex justify-between items-center py-3">
                  <span className="text-lg font-semibold text-[#2D3A52]">Total:</span>
                  <span className="text-2xl font-bold text-brand-500">${getTotalAmount().toFixed(0)}</span>
                </div>
              </div>

              <button
                onClick={handleFinalize}
                disabled={cartItems.length === 0}
                className="w-full bg-brand-500 text-white py-4 rounded-xl font-bold text-lg hover:bg-brand-600 transition-all duration-200 shadow-lg disabled:opacity-50 disabled:cursor-not-allowed"
              >
                Confirmar Pedido
                <i className="ri-arrow-right-line ml-2"></i>
              </button>
            </div>
          </div>
        </div>

        {/* Modal Confirm */}
        {showModal && (
          <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
            <div className="bg-white rounded-2xl p-8 max-w-md mx-4">
              <h3 className="text-xl font-bold text-[#2D3A52] mb-4">¿Confirmar Pedido?</h3>
              <p className="text-[#2D3A52]/70 mb-6">Estás a un paso de imprimir tus recuerdos.</p>
              <div className="flex gap-4">
                <button
                  onClick={() => setShowModal(false)}
                  className="flex-1 bg-gray-100 text-[#2D3A52] py-3 rounded-xl font-medium"
                >
                  Volver
                </button>
                <button
                  onClick={() => onConfirm(cartItems)}
                  className="flex-1 bg-[#D75F1E] text-white py-3 rounded-xl font-bold"
                >
                  Confirmar
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default Cart;
