import React, { useState, useEffect } from 'react';
import { AlertTriangle, TrendingUp, TrendingDown, Minus } from 'lucide-react';

export default function Inventory() {
  const [inventory, setInventory] = useState([]);
  const [replenishment, setReplenishment] = useState([]);
  const [loading, setLoading] = useState(true);
  const [tab, setTab] = useState('all');

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [invRes, repRes] = await Promise.all([
        fetch('/api/inventory'),
        fetch('/api/inventory/replenishment')
      ]);
      const invData = await invRes.json();
      const repData = await repRes.json();
      if (invData.success) setInventory(invData.inventory || []);
      if (repData.success) setReplenishment(repData.items || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const TrendIcon = ({ trend }) => {
    if (trend === 'rising') return <TrendingUp className="w-4 h-4 text-green-500" />;
    if (trend === 'declining') return <TrendingDown className="w-4 h-4 text-red-500" />;
    return <Minus className="w-4 h-4 text-gray-400" />;
  };

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Inventory</h1>

      <div className="flex gap-2 mb-4">
        <button onClick={() => setTab('all')} className={`px-4 py-2 rounded-lg ${tab === 'all' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}>All Inventory</button>
        <button onClick={() => setTab('replenish')} className={`px-4 py-2 rounded-lg ${tab === 'replenish' ? 'bg-blue-600 text-white' : 'bg-gray-100'}`}>
          Needs Replenishment {replenishment.length > 0 && <span className="ml-1 bg-red-500 text-white text-xs px-2 py-0.5 rounded-full">{replenishment.length}</span>}
        </button>
      </div>

      <div className="bg-white rounded-lg shadow overflow-hidden">
        {loading ? (
          <div className="p-8 text-center text-gray-500">Loading...</div>
        ) : tab === 'all' ? (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Warehouse</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">FBA</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Inbound</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Velocity</th>
                <th className="px-4 py-3 text-center text-xs font-medium text-gray-500 uppercase">Trend</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {inventory.map(item => (
                <tr key={item.id} className="hover:bg-gray-50">
                  <td className="px-4 py-3 font-mono text-sm">{item.sku}</td>
                  <td className="px-4 py-3">{item.title}</td>
                  <td className="px-4 py-3 text-right">{item.warehouse_qty || 0}</td>
                  <td className="px-4 py-3 text-right">{item.total_fba || 0}</td>
                  <td className="px-4 py-3 text-right">{item.total_inbound || 0}</td>
                  <td className="px-4 py-3 text-right">{item.velocity_30d?.toFixed(1) || '0'}/day</td>
                  <td className="px-4 py-3 text-center"><TrendIcon trend={item.trend} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <table className="w-full">
            <thead className="bg-gray-50">
              <tr>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Channel</th>
                <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">FBA Stock</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Days Left</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Recommended</th>
                <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Warehouse</th>
              </tr>
            </thead>
            <tbody className="divide-y">
              {replenishment.map((item, i) => (
                <tr key={i} className="hover:bg-gray-50">
                  <td className="px-4 py-3">{item.channel}</td>
                  <td className="px-4 py-3 font-mono text-sm">{item.master_sku}</td>
                  <td className="px-4 py-3 text-right">{item.fba_available}</td>
                  <td className="px-4 py-3 text-right">
                    <span className={`px-2 py-1 rounded text-xs ${item.days_of_stock < 7 ? 'bg-red-100 text-red-700' : item.days_of_stock < 14 ? 'bg-amber-100 text-amber-700' : 'bg-gray-100'}`}>
                      {Math.round(item.days_of_stock || 0)} days
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-blue-600">{item.recommended_qty}</td>
                  <td className="px-4 py-3 text-right">{item.warehouse_available}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
