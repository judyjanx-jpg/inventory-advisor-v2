import React, { useState, useEffect } from 'react';
import { Plus, Edit, Trash2 } from 'lucide-react';

export default function Suppliers() {
  const [suppliers, setSuppliers] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchSuppliers();
  }, []);

  const fetchSuppliers = async () => {
    try {
      const res = await fetch('/api/suppliers');
      const data = await res.json();
      if (data.success) setSuppliers(data.suppliers || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Suppliers</h1>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700">
          <Plus className="w-5 h-5" /> Add Supplier
        </button>
      </div>

      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
        {loading ? (
          <div className="col-span-full p-8 text-center text-gray-500">Loading...</div>
        ) : suppliers.length === 0 ? (
          <div className="col-span-full p-8 text-center text-gray-500">No suppliers yet</div>
        ) : suppliers.map(supplier => (
          <div key={supplier.id} className="bg-white rounded-lg shadow p-4">
            <div className="flex justify-between items-start">
              <div>
                <h3 className="font-semibold text-gray-900">{supplier.name}</h3>
                <p className="text-sm text-gray-500">{supplier.email}</p>
              </div>
              <div className="flex gap-1">
                <button className="p-1 hover:bg-gray-100 rounded"><Edit className="w-4 h-4" /></button>
                <button className="p-1 hover:bg-gray-100 rounded text-red-500"><Trash2 className="w-4 h-4" /></button>
              </div>
            </div>
            <div className="mt-4 space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-gray-500">Lead Time:</span>
                <span className="font-medium">{supplier.lead_time_days} days</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Min Order:</span>
                <span className="font-medium">${supplier.minimum_order_value || 0}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Terms:</span>
                <span className="font-medium">{supplier.payment_terms || '-'}</span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
