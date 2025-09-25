import { useState, useEffect } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "../../convex/_generated/api";
import { Id } from "../../convex/_generated/dataModel";
import QRCodeManager, { QRCodeDisplay } from "./QRCodeManager";

interface CartItem {
  productId: Id<"products">;
  name: string;
  price: number;
  quantity: number;
  stock: number;
}

export default function POSSystem() {
  const isAdmin = useQuery(api.auth.isAdmin);
  const products = useQuery(api.products.list, {}) || [];
  const lowStockProducts = useQuery(api.inventory.getLowStockProducts, {}) || [];
  const inventoryHistory = useQuery(api.inventory.getInventoryHistory, { limit: 10 }) || [];
  
  const processSale = useMutation(api.inventory.processPOSSale);
  const updateInventory = useMutation(api.inventory.updateInventory);
  const generateQR = useMutation(api.inventory.generateQRCode);
  
  const [cart, setCart] = useState<CartItem[]>([]);
  const [searchTerm, setSearchTerm] = useState("");
  const [paymentMethod, setPaymentMethod] = useState<"cash" | "card" | "digital">("cash");
  const [showInventoryPanel, setShowInventoryPanel] = useState(false);
  const [selectedProduct, setSelectedProduct] = useState<any>(null);
  const [adjustmentQuantity, setAdjustmentQuantity] = useState(0);
  const [adjustmentType, setAdjustmentType] = useState<"restock" | "adjustment">("restock");
  const [qrCodeData, setQrCodeData] = useState<string>("");
  const [showQRScanner, setShowQRScanner] = useState(false);
  const [showQRManager, setShowQRManager] = useState(false);
  const [selectedProductForQR, setSelectedProductForQR] = useState<any>(null);

  // Filter products based on search
  const filteredProducts = products.filter(product =>
    product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
    product.category.toLowerCase().includes(searchTerm.toLowerCase()) ||
    (product.sku && product.sku.toLowerCase().includes(searchTerm.toLowerCase()))
  );

  // Add product to cart
  const addToCart = (product: any) => {
    if (product.quantity <= 0) {
      alert("Product is out of stock!");
      return;
    }

    const existingItem = cart.find(item => item.productId === product._id);
    
    if (existingItem) {
      if (existingItem.quantity >= product.quantity) {
        alert("Cannot add more items than available in stock!");
        return;
      }
      setCart(cart.map(item =>
        item.productId === product._id
          ? { ...item, quantity: item.quantity + 1 }
          : item
      ));
    } else {
      setCart([...cart, {
        productId: product._id,
        name: product.name,
        price: product.price,
        quantity: 1,
        stock: product.quantity
      }]);
    }
  };

  // Remove from cart
  const removeFromCart = (productId: Id<"products">) => {
    setCart(cart.filter(item => item.productId !== productId));
  };

  // Update cart quantity
  const updateCartQuantity = (productId: Id<"products">, newQuantity: number) => {
    if (newQuantity <= 0) {
      removeFromCart(productId);
      return;
    }

    const item = cart.find(item => item.productId === productId);
    if (item && newQuantity > item.stock) {
      alert("Cannot exceed available stock!");
      return;
    }

    setCart(cart.map(item =>
      item.productId === productId
        ? { ...item, quantity: newQuantity }
        : item
    ));
  };

  // Calculate total
  const total = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);

  // Process sale
  const handleSale = async () => {
    if (cart.length === 0) {
      alert("Cart is empty!");
      return;
    }

    try {
      const saleItems = cart.map(item => ({
        productId: item.productId,
        quantity: item.quantity,
        price: item.price
      }));

      await processSale({
        items: saleItems,
        paymentMethod
      });

      alert("Sale completed successfully!");
      setCart([]);
    } catch (error) {
      console.error("Sale failed:", error);
      alert("Sale failed: " + (error as Error).message);
    }
  };

  // Handle inventory adjustment
  const handleInventoryAdjustment = async () => {
    if (!selectedProduct || adjustmentQuantity <= 0) {
      alert("Please select a product and enter a valid quantity.");
      return;
    }

    try {
      await updateInventory({
        productId: selectedProduct._id,
        quantity: adjustmentQuantity,
        type: adjustmentType,
        source: "pos",
        notes: `POS ${adjustmentType} - ${adjustmentQuantity} units`
      });

      alert("Inventory updated successfully!");
      setSelectedProduct(null);
      setAdjustmentQuantity(0);
    } catch (error) {
      console.error("Inventory update failed:", error);
      alert("Inventory update failed: " + (error as Error).message);
    }
  };

  // Generate QR code for product
  const handleGenerateQR = async (product: any) => {
    setSelectedProductForQR({
      productId: product._id,
      name: product.name,
      price: product.price,
      sku: product.sku
    });
    setShowQRManager(true);
    
    try {
      await generateQR({ productId: product._id });
    } catch (error) {
      console.error("QR generation failed:", error);
    }
  };

  // Handle QR code scan
  const handleQRScan = (qrData: string) => {
    try {
      const productData = JSON.parse(qrData);
      if (productData.type === "product" && productData.productId) {
        const product = products.find(p => p._id === productData.productId);
        if (product) {
          addToCart(product);
          alert(`Added ${product.name} to cart via QR scan!`);
        } else {
          alert("Product not found in inventory");
        }
      } else {
        alert("Invalid product QR code");
      }
    } catch (error) {
      alert("Invalid QR code format");
    }
    setShowQRManager(false);
  };

  if (isAdmin === false) {
    return (
      <div className="flex flex-col items-center justify-center min-h-screen bg-gray-50">
        <div className="p-8 bg-white rounded-lg shadow-md">
          <h1 className="text-2xl font-bold text-red-600">Access Denied</h1>
          <p className="mt-4 text-gray-700">
            You do not have permission to access the POS system.
          </p>
        </div>
      </div>
    );
  }

  if (isAdmin === undefined) {
    return (
      <div className="flex justify-center items-center min-h-screen">
        <div className="animate-spin rounded-full h-12 w-12 border-t-2 border-b-2 border-gray-900"></div>
      </div>
    );
  }

  return (
    <div className="container mx-auto px-4 py-8">
      <div className="flex justify-between items-center mb-8">
        <h1 className="text-3xl font-bold">POS System</h1>
        <div className="flex gap-4">
          <button
            onClick={() => setShowInventoryPanel(!showInventoryPanel)}
            className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
          >
            {showInventoryPanel ? "Hide" : "Show"} Inventory Panel
          </button>
          <button
            onClick={() => setShowQRManager(true)}
            className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
          >
            QR Code Manager
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Product Selection */}
        <div className="lg:col-span-2">
          <div className="bg-white p-6 rounded-lg shadow-md">
            <h2 className="text-xl font-semibold mb-4">Products</h2>
            
            {/* Search */}
            <div className="mb-4">
              <input
                type="text"
                placeholder="Search products by name, category, or SKU..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
              />
            </div>

            {/* Products Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 max-h-96 overflow-y-auto">
              {filteredProducts.map((product) => (
                <div key={product._id} className="border border-gray-200 rounded-lg p-4 hover:shadow-md transition-shadow">
                  <div className="flex justify-between items-start mb-2">
                    <h3 className="font-semibold text-sm">{product.name}</h3>
                    <button
                      onClick={() => handleGenerateQR(product)}
                      className="text-xs bg-gray-100 px-2 py-1 rounded hover:bg-gray-200"
                      title="Generate QR Code"
                    >
                      QR
                    </button>
                  </div>
                  <p className="text-gray-600 text-xs mb-2">{product.category}</p>
                  <p className="text-lg font-bold text-green-600">${product.price}</p>
                  <div className="flex justify-between items-center mt-2">
                    <span className={`text-sm ${
                      product.quantity > 0 ? 'text-green-600' : 'text-red-600'
                    }`}>
                      Stock: {product.quantity}
                    </span>
                    <button
                      onClick={() => addToCart(product)}
                      disabled={product.quantity <= 0}
                      className="px-3 py-1 bg-blue-600 text-white text-sm rounded hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed"
                    >
                      Add to Cart
                    </button>
                  </div>
                  {product.sku && (
                    <p className="text-xs text-gray-500 mt-1">SKU: {product.sku}</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Cart and Checkout */}
        <div className="lg:col-span-1">
          <div className="bg-white p-6 rounded-lg shadow-md">
            <h2 className="text-xl font-semibold mb-4">Cart</h2>
            
            {cart.length === 0 ? (
              <p className="text-gray-500 text-center py-8">Cart is empty</p>
            ) : (
              <>
                <div className="space-y-3 mb-4 max-h-64 overflow-y-auto">
                  {cart.map((item) => (
                    <div key={item.productId} className="flex justify-between items-center p-3 border border-gray-200 rounded">
                      <div className="flex-1">
                        <h4 className="font-medium text-sm">{item.name}</h4>
                        <p className="text-gray-600 text-xs">${item.price} each</p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => updateCartQuantity(item.productId, item.quantity - 1)}
                          className="w-6 h-6 bg-gray-200 rounded text-sm hover:bg-gray-300"
                        >
                          -
                        </button>
                        <span className="w-8 text-center text-sm">{item.quantity}</span>
                        <button
                          onClick={() => updateCartQuantity(item.productId, item.quantity + 1)}
                          className="w-6 h-6 bg-gray-200 rounded text-sm hover:bg-gray-300"
                        >
                          +
                        </button>
                        <button
                          onClick={() => removeFromCart(item.productId)}
                          className="ml-2 text-red-600 hover:text-red-800 text-sm"
                        >
                          ×
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
                
                <div className="border-t pt-4">
                  <div className="flex justify-between items-center mb-4">
                    <span className="text-lg font-semibold">Total:</span>
                    <span className="text-xl font-bold text-green-600">${total.toFixed(2)}</span>
                  </div>
                  
                  <div className="mb-4">
                    <label className="block text-sm font-medium mb-2">Payment Method:</label>
                    <select
                      value={paymentMethod}
                      onChange={(e) => setPaymentMethod(e.target.value as "cash" | "card" | "digital")}
                      className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                    >
                      <option value="cash">Cash</option>
                      <option value="card">Card</option>
                      <option value="digital">Digital</option>
                    </select>
                  </div>
                  
                  <button
                    onClick={handleSale}
                    className="w-full px-4 py-3 bg-green-600 text-white font-semibold rounded-lg hover:bg-green-700"
                  >
                    Complete Sale
                  </button>
                </div>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Inventory Management Panel */}
      {showInventoryPanel && (
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-8">
          {/* Inventory Adjustments */}
          <div className="bg-white p-6 rounded-lg shadow-md">
            <h3 className="text-lg font-semibold mb-4">Inventory Adjustments</h3>
            
            <div className="space-y-4">
              <div>
                <label className="block text-sm font-medium mb-2">Select Product:</label>
                <select
                  value={selectedProduct?._id || ""}
                  onChange={(e) => {
                    const product = products.find(p => p._id === e.target.value);
                    setSelectedProduct(product || null);
                  }}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="">Select a product...</option>
                  {products.map((product) => (
                    <option key={product._id} value={product._id}>
                      {product.name} (Stock: {product.quantity})
                    </option>
                  ))}
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">Adjustment Type:</label>
                <select
                  value={adjustmentType}
                  onChange={(e) => setAdjustmentType(e.target.value as "restock" | "adjustment")}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                >
                  <option value="restock">Restock (Add Inventory)</option>
                  <option value="adjustment">Set Exact Quantity</option>
                </select>
              </div>
              
              <div>
                <label className="block text-sm font-medium mb-2">Quantity:</label>
                <input
                  type="number"
                  min="0"
                  value={adjustmentQuantity}
                  onChange={(e) => setAdjustmentQuantity(parseInt(e.target.value) || 0)}
                  className="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500"
                />
              </div>
              
              <button
                onClick={handleInventoryAdjustment}
                className="w-full px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700"
              >
                Update Inventory
              </button>
            </div>
          </div>

          {/* Low Stock Alert & Recent Transactions */}
          <div className="space-y-6">
            {/* Low Stock Products */}
            {lowStockProducts.length > 0 && (
              <div className="bg-yellow-50 border border-yellow-200 p-4 rounded-lg">
                <h4 className="text-lg font-semibold text-yellow-800 mb-3">Low Stock Alert</h4>
                <div className="space-y-2">
                  {lowStockProducts.map((product) => (
                    <div key={product._id} className="flex justify-between items-center text-sm">
                      <span className="text-yellow-800">{product.name}</span>
                      <span className="text-yellow-600">Stock: {product.quantity}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Transactions */}
            <div className="bg-white p-4 rounded-lg shadow-md">
              <h4 className="text-lg font-semibold mb-3">Recent Transactions</h4>
              <div className="space-y-2 max-h-64 overflow-y-auto">
                {inventoryHistory.map((transaction) => (
                  <div key={transaction._id} className="text-sm border-b border-gray-100 pb-2">
                    <div className="flex justify-between items-center">
                      <span className="font-medium">{transaction.productName}</span>
                      <span className={`px-2 py-1 rounded text-xs ${
                        transaction.type === 'sale' ? 'bg-red-100 text-red-800' :
                        transaction.type === 'restock' ? 'bg-green-100 text-green-800' :
                        'bg-blue-100 text-blue-800'
                      }`}>
                        {transaction.type}
                      </span>
                    </div>
                    <div className="text-gray-600">
                      Qty: {transaction.quantity} | {transaction.previousQuantity} → {transaction.newQuantity}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* QR Code Manager Modal */}
      {showQRManager && (
        <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-lg shadow-lg max-w-2xl w-full max-h-[90vh] overflow-y-auto">
            <div className="p-6">
              <div className="flex justify-between items-center mb-4">
                <h3 className="text-lg font-semibold">QR Code Manager</h3>
                <button
                  onClick={() => {
                    setShowQRManager(false);
                    setSelectedProductForQR(null);
                  }}
                  className="text-gray-500 hover:text-gray-700 text-xl"
                >
                  ×
                </button>
              </div>
              <QRCodeManager
                productData={selectedProductForQR}
                onQRScanned={handleQRScan}
              />
            </div>
          </div>
        </div>
      )}


    </div>
  );
}