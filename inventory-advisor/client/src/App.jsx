import { useState, useEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import Layout from './components/Layout';
import Interview from './pages/Interview';
import Dashboard from './pages/Dashboard';
import Products from './pages/Products';
import Inventory from './pages/Inventory';
import Suppliers from './pages/Suppliers';
import PurchaseOrders from './pages/PurchaseOrders';
import Shipments from './pages/Shipments';
import Profit from './pages/Profit';
import Settings from './pages/Settings';
import FloatingAdvisor from './components/FloatingAdvisor';
import api from './utils/api';

function App() {
  const [interviewCompleted, setInterviewCompleted] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    checkInterviewStatus();
  }, []);

  const checkInterviewStatus = async () => {
    try {
      const response = await api.get('/interview/status');
      setInterviewCompleted(response.data.completed);
    } catch (error) {
      console.error('Error checking interview status:', error);
      setInterviewCompleted(false);
    } finally {
      setLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50">
        <div className="text-center">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-blue-600 mx-auto"></div>
          <p className="mt-4 text-gray-600">Loading...</p>
        </div>
      </div>
    );
  }

  return (
    <BrowserRouter>
      {!interviewCompleted ? (
        <Routes>
          <Route path="/interview" element={<Interview onComplete={() => setInterviewCompleted(true)} />} />
          <Route path="*" element={<Navigate to="/interview" replace />} />
        </Routes>
      ) : (
        <>
          <Routes>
            <Route path="/" element={<Layout />}>
              <Route index element={<Dashboard />} />
              <Route path="products" element={<Products />} />
              <Route path="inventory" element={<Inventory />} />
              <Route path="suppliers" element={<Suppliers />} />
              <Route path="purchase-orders" element={<PurchaseOrders />} />
              <Route path="shipments" element={<Shipments />} />
              <Route path="profit" element={<Profit />} />
              <Route path="settings" element={<Settings />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
          <FloatingAdvisor />
        </>
      )}
    </BrowserRouter>
  );
}

export default App;
