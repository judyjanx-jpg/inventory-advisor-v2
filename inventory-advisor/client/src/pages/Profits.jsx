import React, { useState, useEffect } from 'react';
import { DollarSign, TrendingUp, Package, Percent } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function Profits() {
  const [summary, setSummary] = useState(null);
  const [dailyData, setDailyData] = useState([]);
  const [productProfits, setProductProfits] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    try {
      const [sumRes, dailyRes, prodRes] = await Promise.all([
        fetch('/api/profits/summary?days=30'),
        fetch('/api/profits/daily?days=30'),
        fetch('/api/profits/by-product?days=30')
      ]);
      const sumData = await sumRes.json();
      const dailyDataRes = await dailyRes.json();
      const prodData = await prodRes.json();
      
      if (sumData.success) setSummary(sumData.summary);
      if (dailyDataRes.success) setDailyData(dailyDataRes.data || []);
      if (prodData.success) setProductProfits(prodData.products || []);
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon: Icon, label, value, subValue, color }) => (
    <div className="bg-white rounded-lg shadow p-4">
      <div className="flex items-center gap-3">
        <div className={`w-10 h-10 rounded-lg ${color} flex items-center justify-center`}>
          <Icon className="w-5 h-5 text-white" />
        </div>
        <div>
          <p className="text-sm text-gray-500">{label}</p>
          <p className="text-xl font-bold">{value}</p>
          {subValue && <p className="text-xs text-gray-400">{subValue}</p>}
        </div>
      </div>
    </div>
  );

  if (loading) return <div className="p-8 text-center text-gray-500">Loading...</div>;

  return (
    <div>
      <h1 className="text-2xl font-bold text-gray-900 mb-6">Profit Dashboard</h1>

      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard icon={DollarSign} label="Revenue (30d)" value={`$${(summary?.total_revenue || 0).toLocaleString()}`} color="bg-blue-500" />
        <StatCard icon={TrendingUp} label="Net Profit (30d)" value={`$${(summary?.total_profit || 0).toLocaleString()}`} color="bg-green-500" />
        <StatCard icon={Percent} label="Avg Margin" value={`${(summary?.avg_margin || 0).toFixed(1)}%`} color="bg-purple-500" />
        <StatCard icon={Package} label="Units Sold" value={(summary?.total_units || 0).toLocaleString()} color="bg-amber-500" />
      </div>

      <div className="bg-white rounded-lg shadow p-4 mb-6">
        <h2 className="text-lg font-semibold mb-4">Daily Profit Trend</h2>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={dailyData}>
              <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString()} />
              <YAxis />
              <Tooltip formatter={(v) => `$${v.toFixed(2)}`} />
              <Line type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div className="bg-white rounded-lg shadow">
        <div className="px-4 py-3 border-b"><h2 className="text-lg font-semibold">Profit by Product</h2></div>
        <table className="w-full">
          <thead className="bg-gray-50">
            <tr>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">SKU</th>
              <th className="px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase">Title</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Revenue</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Profit</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">Margin</th>
              <th className="px-4 py-3 text-right text-xs font-medium text-gray-500 uppercase">ROI</th>
            </tr>
          </thead>
          <tbody className="divide-y">
            {productProfits.map(p => (
              <tr key={p.sku} className="hover:bg-gray-50">
                <td className="px-4 py-3 font-mono text-sm">{p.sku}</td>
                <td className="px-4 py-3">{p.title}</td>
                <td className="px-4 py-3 text-right">${parseFloat(p.revenue || 0).toFixed(2)}</td>
                <td className={`px-4 py-3 text-right font-medium ${p.profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                  ${parseFloat(p.profit || 0).toFixed(2)}
                </td>
                <td className="px-4 py-3 text-right">{parseFloat(p.margin || 0).toFixed(1)}%</td>
                <td className="px-4 py-3 text-right">{parseFloat(p.roi || 0).toFixed(0)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
