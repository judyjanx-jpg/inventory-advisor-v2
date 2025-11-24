import React, { useState, useEffect } from 'react';
import { Plus, Truck } from 'lucide-react';

export default function Shipments() {
  const [shipments, setShipments] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchShipments();
  }, []);

  const fetchShipments = async () => {
    try {
      const res = await fetch('/api/shipments');
      const data = await res.json();
      if (data.success) setShipments(data.shipments || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const statusColors = {
    draft: 'bg-gray-100 text-gray-700',
    working: 'bg-blue-100 text-blue-700',
    shipped: 'bg-amber-100 text-amber-700',
    in_transit: 'bg-purple-100 text-purple-700',
    delivered: 'bg-green-100 text-green-700',
    closed: 'bg-green-100 text-green-700'
  };

  return (
    <div>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-2xl font-bold text-gray-900">FBA Shipments</h1>
        <button className="bg-blue-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 hover:bg-blue-700">
          <Plus className="w-5 h-5" /> Create Shipment
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Reference</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Channel</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Items</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Units</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Status</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Created</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {shipments.map(ship => (
                <tr key={ship.id} className="hover:bg-gray-50 cursor-pointer">
                  <td className="px-4 py-3 font-mono text-sm text-blue-600">{ship.internal_reference || ship.shipment_id}</td>
                  <td className="px-4 py-3">{ship.channel}</td>
                  <td className="px-4 py-3 text-center">{ship.item_count}</td>
                  <td className="px-4 py-3 text-right">{ship.total_units}</td>
                  <td className="px-4 py-3 text-center">
                    <span className={`px-2 py-1 rounded text-xs ${statusColors[ship.status] || 'bg-gray-100'}`}>
                      {ship.status}
                    </span>
                  </td>
                  <td className="px-4 py-3">{ship.created_date}</td>
                </tr>
              ))}
              {shipments.length === 0 && (
                <tr><td colSpan="6" className="px-4 py-8 text-center text-gray-500">No shipments yet</td></tr>
              )}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
