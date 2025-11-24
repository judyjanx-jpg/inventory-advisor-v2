import React, { useState, useEffect } from 'react';
import { DollarSign, Package, AlertTriangle, TrendingUp, Truck, ShoppingCart } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';

export default function Dashboard() {
  const [stats, setStats] = useState({});
  const [alerts, setAlerts] = useState([]);
  const [recentOrders, setRecentOrders] = useState([]);
  const [profitData, setProfitData] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchDashboardData();
  }, []);

  const fetchDashboardData = async () => {
    try {
      const [profitRes, alertRes, invRes] = await Promise.all([
        fetch('/api/profits/summary?days=30'),
        fetch('/api/alerts'),
        fetch('/api/inventory')
      ]);
      
      const profitData = await profitRes.json();
      const alertData = await alertRes.json();
      const invData = await invRes.json();
      
      if (profitData.success) setStats(profitData.summary || {});
      if (alertData.success) setAlerts(alertData.alerts?.slice(0, 5) || []);
      
      // Fetch daily profit data for chart
      const dailyRes = await fetch('/api/profits/daily?days=14');
      const dailyData = await dailyRes.json();
      if (dailyData.success) setProfitData(dailyData.data || []);
      
    } catch (error) {
      console.error('Error:', error);
    } finally {
      setLoading(false);
    }
  };

  const StatCard = ({ icon: Icon, label, value, subValue, color, bgColor }) => (
    <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-sm font-medium text-gray-500">{label}</p>
          <p className="text-2xl font-bold text-gray-900 mt-1">{value}</p>
          {subValue && <p className="text-xs text-gray-400 mt-1">{subValue}</p>}
        </div>
        <div className={`w-12 h-12 rounded-lg ${bgColor} flex items-center justify-center`}>
          <Icon className={`w-6 h-6 ${color}`} />
        </div>
      </div>
    </div>
  );

  if (loading) {
    return (
      <div className="flex items-center justify-center h-64">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600"></div>
      </div>
    );
  }

  return (
    <div>
      <div className="mb-6">
        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
        <p className="text-gray-500 text-sm">Overview of your inventory and performance</p>
      </div>

      {/* Stats Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
        <StatCard 
          icon={DollarSign} 
          label="Revenue (30d)" 
          value={`$${(stats.total_revenue || 0).toLocaleString()}`}
          color="text-green-600"
          bgColor="bg-green-50"
        />
        <StatCard 
          icon={TrendingUp} 
          label="Profit (30d)" 
          value={`$${(stats.total_profit || 0).toLocaleString()}`}
          subValue={`${(stats.avg_margin || 0).toFixed(1)}% margin`}
          color="text-blue-600"
          bgColor="bg-blue-50"
        />
        <StatCard 
          icon={Package} 
          label="Units Sold" 
          value={(stats.total_units || 0).toLocaleString()}
          color="text-purple-600"
          bgColor="bg-purple-50"
        />
        <StatCard 
          icon={AlertTriangle} 
          label="Active Alerts" 
          value={alerts.length}
          color="text-amber-600"
          bgColor="bg-amber-50"
        />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Profit Chart */}
        <div className="lg:col-span-2 bg-white rounded-xl shadow-sm p-5 border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Profit Trend (14 days)</h2>
          <div className="h-64">
            {profitData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <LineChart data={profitData}>
                  <XAxis dataKey="date" tickFormatter={(d) => new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} />
                  <YAxis tickFormatter={(v) => `$${v}`} />
                  <Tooltip formatter={(v) => [`$${v.toFixed(2)}`, 'Profit']} />
                  <Line type="monotone" dataKey="profit" stroke="#10b981" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-gray-400">
                No profit data yet
              </div>
            )}
          </div>
        </div>

        {/* Alerts */}
        <div className="bg-white rounded-xl shadow-sm p-5 border border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900 mb-4">Recent Alerts</h2>
          {alerts.length > 0 ? (
            <div className="space-y-3">
              {alerts.map(alert => (
                <div key={alert.id} className={`p-3 rounded-lg ${
                  alert.severity === 'critical' ? 'bg-red-50 border-l-4 border-red-500' :
                  alert.severity === 'warning' ? 'bg-amber-50 border-l-4 border-amber-500' :
                  'bg-blue-50 border-l-4 border-blue-500'
                }`}>
                  <p className="font-medium text-sm text-gray-900">{alert.title}</p>
                  <p className="text-xs text-gray-500 mt-1">{alert.message}</p>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center text-gray-400 py-8">
              <AlertTriangle className="w-8 h-8 mx-auto mb-2 opacity-50" />
              <p>No alerts</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
