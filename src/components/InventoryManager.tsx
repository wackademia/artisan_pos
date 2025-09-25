import React, { useState } from 'react';
import { useMutation, useQuery } from 'convex/react';
import { api } from '../../convex/_generated/api';
import { Id } from '../../convex/_generated/dataModel';

interface InventoryManagerProps {
  onClose: () => void;
}

interface AdjustmentForm {
  productId: Id<'products'> | '';
  quantity: number;
  type: 'restock' | 'adjustment';
  notes: string;
}

export const InventoryManager: React.FC<InventoryManagerProps> = ({ onClose }) => {
  const [adjustmentForm, setAdjustmentForm] = useState<AdjustmentForm>({
    productId: '',
    quantity: 0,
    type: 'restock',
    notes: ''
  });
  const [selectedTab, setSelectedTab] = useState<'adjust' | 'history' | 'low-stock'>('adjust');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const products = useQuery(api.products.list, {});
  const inventoryHistory = useQuery(api.inventory.getInventoryHistory, { limit: 50 });
  const lowStockProducts = useQuery(api.inventory.getLowStockProducts, {});
  const updateInventory = useMutation(api.inventory.updateInventory);

  const handleAdjustment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adjustmentForm.productId || adjustmentForm.quantity === 0) return;

    setIsSubmitting(true);
    try {
      await updateInventory({
        productId: adjustmentForm.productId as Id<'products'>,
        quantity: adjustmentForm.quantity,
        type: adjustmentForm.type,
        source: 'manual',
        notes: adjustmentForm.notes || undefined
      });
      
      setAdjustmentForm({
        productId: '',
        quantity: 0,
        type: 'restock',
        notes: ''
      });
      
      alert('Inventory updated successfully!');
    } catch (error) {
      console.error('Error updating inventory:', error);
      alert('Failed to update inventory. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatDate = (timestamp: number) => {
    return new Date(timestamp).toLocaleString();
  };

  const getTypeColor = (type: string) => {
    switch (type) {
      case 'sale': return 'text-red-600';
      case 'restock': return 'text-green-600';
      case 'adjustment': return 'text-blue-600';
      case 'return': return 'text-purple-600';
      default: return 'text-gray-600';
    }
  };

  return (
    <div className="fixed inset-0 bg-black bg-opacity-50 flex items-center justify-center z-50">
      <div className="bg-white rounded-lg p-6 w-full max-w-4xl max-h-[90vh] overflow-y-auto">
        <div className="flex justify-between items-center mb-6">
          <h2 className="text-2xl font-bold text-gray-800">Inventory Management</h2>
          <button
            onClick={onClose}
            className="text-gray-500 hover:text-gray-700 text-2xl font-bold"
          >
            ×
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex space-x-4 mb-6 border-b">
          <button
            onClick={() => setSelectedTab('adjust')}
            className={`pb-2 px-1 ${selectedTab === 'adjust' 
              ? 'border-b-2 border-blue-500 text-blue-600' 
              : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Stock Adjustment
          </button>
          <button
            onClick={() => setSelectedTab('history')}
            className={`pb-2 px-1 ${selectedTab === 'history' 
              ? 'border-b-2 border-blue-500 text-blue-600' 
              : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Transaction History
          </button>
          <button
            onClick={() => setSelectedTab('low-stock')}
            className={`pb-2 px-1 ${selectedTab === 'low-stock' 
              ? 'border-b-2 border-blue-500 text-blue-600' 
              : 'text-gray-600 hover:text-gray-800'
            }`}
          >
            Low Stock Alerts
          </button>
        </div>

        {/* Stock Adjustment Tab */}
        {selectedTab === 'adjust' && (
          <div className="space-y-6">
            <form onSubmit={handleAdjustment} className="space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Product
                </label>
                <select
                  value={adjustmentForm.productId}
                  onChange={(e) => setAdjustmentForm(prev => ({ ...prev, productId: e.target.value as Id<'products'> | '' }))}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  required
                >
                  <option value="">Select a product</option>
                  {products?.map((product) => (
                    <option key={product._id} value={product._id}>
                      {product.name} (Current: {product.quantity})
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    Adjustment Type
                  </label>
                  <select
                    value={adjustmentForm.type}
                    onChange={(e) => setAdjustmentForm(prev => ({ ...prev, type: e.target.value as 'restock' | 'adjustment' }))}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  >
                    <option value="restock">Restock (Add inventory)</option>
                    <option value="adjustment">Adjustment (Set exact quantity)</option>
                  </select>
                </div>

                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-2">
                    {adjustmentForm.type === 'restock' ? 'Quantity to Add' : 'New Total Quantity'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={adjustmentForm.quantity}
                    onChange={(e) => setAdjustmentForm(prev => ({ ...prev, quantity: parseInt(e.target.value) || 0 }))}
                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-sm font-medium text-gray-700 mb-2">
                  Notes (Optional)
                </label>
                <textarea
                  value={adjustmentForm.notes}
                  onChange={(e) => setAdjustmentForm(prev => ({ ...prev, notes: e.target.value }))}
                  className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent"
                  rows={3}
                  placeholder="Add notes about this inventory adjustment..."
                />
              </div>

              <button
                type="submit"
                disabled={isSubmitting || !adjustmentForm.productId || adjustmentForm.quantity === 0}
                className="w-full bg-blue-600 text-white py-3 px-4 rounded-lg hover:bg-blue-700 disabled:bg-gray-400 disabled:cursor-not-allowed transition-colors"
              >
                {isSubmitting ? 'Updating...' : 'Update Inventory'}
              </button>
            </form>
          </div>
        )}

        {/* Transaction History Tab */}
        {selectedTab === 'history' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">Recent Inventory Transactions</h3>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse border border-gray-300">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="border border-gray-300 px-4 py-2 text-left">Date</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Product</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Type</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Quantity</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Previous</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">New</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Source</th>
                    <th className="border border-gray-300 px-4 py-2 text-left">Notes</th>
                  </tr>
                </thead>
                <tbody>
                  {inventoryHistory?.map((transaction) => {
                    const product = products?.find(p => p._id === transaction.productId);
                    return (
                      <tr key={transaction._id} className="hover:bg-gray-50">
                        <td className="border border-gray-300 px-4 py-2 text-sm">
                          {formatDate(transaction.timestamp)}
                        </td>
                        <td className="border border-gray-300 px-4 py-2">
                          {product?.name || 'Unknown Product'}
                        </td>
                        <td className={`border border-gray-300 px-4 py-2 font-medium ${getTypeColor(transaction.type)}`}>
                          {transaction.type.charAt(0).toUpperCase() + transaction.type.slice(1)}
                        </td>
                        <td className="border border-gray-300 px-4 py-2">
                          {transaction.type === 'sale' ? `-${transaction.quantity}` : `+${transaction.quantity}`}
                        </td>
                        <td className="border border-gray-300 px-4 py-2">
                          {transaction.previousQuantity}
                        </td>
                        <td className="border border-gray-300 px-4 py-2">
                          {transaction.newQuantity}
                        </td>
                        <td className="border border-gray-300 px-4 py-2 capitalize">
                          {transaction.source}
                        </td>
                        <td className="border border-gray-300 px-4 py-2 text-sm">
                          {transaction.notes || '-'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              {!inventoryHistory?.length && (
                <p className="text-gray-500 text-center py-8">No inventory transactions found.</p>
              )}
            </div>
          </div>
        )}

        {/* Low Stock Alerts Tab */}
        {selectedTab === 'low-stock' && (
          <div className="space-y-4">
            <h3 className="text-lg font-semibold text-gray-800">Low Stock Alerts</h3>
            <div className="grid gap-4">
              {lowStockProducts?.map((product) => (
                <div key={product._id} className="border border-red-200 bg-red-50 rounded-lg p-4">
                  <div className="flex justify-between items-center">
                    <div>
                      <h4 className="font-semibold text-gray-800">{product.name}</h4>
                      <p className="text-sm text-gray-600">
                        Current Stock: <span className="font-medium text-red-600">{product.quantity}</span>
                        {product.minStockLevel && (
                          <span className="ml-2">
                            (Min: {product.minStockLevel})
                          </span>
                        )}
                      </p>
                      {product.sku && (
                        <p className="text-sm text-gray-500">SKU: {product.sku}</p>
                      )}
                    </div>
                    <button
                      onClick={() => {
                        setAdjustmentForm({
                          productId: product._id,
                          quantity: 0,
                          type: 'restock',
                          notes: `Restocking low inventory item: ${product.name}`
                        });
                        setSelectedTab('adjust');
                      }}
                      className="bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition-colors"
                    >
                      Restock
                    </button>
                  </div>
                </div>
              ))}
              {!lowStockProducts?.length && (
                <p className="text-gray-500 text-center py-8">No low stock items found.</p>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};

export default InventoryManager;