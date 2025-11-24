import { NavLink, Outlet } from 'react-router-dom';
import { 
  LayoutDashboard, Package, Warehouse, Users, 
  ShoppingCart, Truck, DollarSign, Settings, Bell
} from 'lucide-react';
import { useState, useEffect } from 'react';
import api from '../utils/api';

const navItems = [
  { path: '/', icon: LayoutDashboard, label: 'Dashboard' },
  { path: '/products', icon: Package, label: 'Products' },
  { path: '/inventory', icon: Warehouse, label: 'Inventory' },
  { path: '/suppliers', icon: Users, label: 'Suppliers' },
  { path: '/purchase-orders', icon: ShoppingCart, label: 'Purchase Orders' },
  { path: '/shipments', icon: Truck, label: 'FBA Shipments' },
  { path: '/profit', icon: DollarSign, label: 'Profit' },
  { path: '/settings', icon: Settings, label: 'Settings' },
];

export default function Layout() {
  const [alerts, setAlerts] = useState([]);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    loadData();
  }, []);

  const loadData = async () => {
    try {
      const [alertsRes, profileRes] = await Promise.all([
        api.get('/alerts?unread_only=true'),
        api.get('/settings/profile')
      ]);
      setAlerts(alertsRes.data);
      setProfile(profileRes.data);
    } catch (error) {
      console.error('Error loading layout data:', error);
    }
  };

  return (
    <div className="flex min-h-screen bg-gray-50">
      {/* Sidebar */}
      <aside className="fixed left-0 top-0 bottom-0 w-64 bg-white border-r border-gray-200 z-40">
        <div className="p-6 border-b border-gray-200">
          <h1 className="text-xl font-bold text-gray-800">
            📦 {profile?.business_name || 'Inventory Advisor'}
          </h1>
        </div>
        
        <nav className="p-4 space-y-1">
          {navItems.map((item) => (
            <NavLink
              key={item.path}
              to={item.path}
              end={item.path === '/'}
              className={({ isActive }) =>
                `flex items-center gap-3 px-4 py-3 rounded-lg transition-colors ${
                  isActive 
                    ? 'bg-blue-50 text-blue-700' 
                    : 'text-gray-600 hover:bg-gray-100'
                }`
              }
            >
              <item.icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          ))}
        </nav>
      </aside>

      {/* Main content */}
      <main className="ml-64 flex-1">
        {/* Header */}
        <header className="sticky top-0 bg-white border-b border-gray-200 px-8 py-4 z-30">
          <div className="flex items-center justify-between">
            <div></div>
            <div className="flex items-center gap-4">
              <button className="relative p-2 text-gray-500 hover:text-gray-700">
                <Bell size={20} />
                {alerts.length > 0 && (
                  <span className="absolute top-0 right-0 w-5 h-5 bg-red-500 text-white text-xs rounded-full flex items-center justify-center">
                    {alerts.length}
                  </span>
                )}
              </button>
            </div>
          </div>
        </header>

        {/* Page content */}
        <div className="p-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
