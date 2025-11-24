import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import { fileURLToPath } from 'url';

dotenv.config();

import authRoutes from './routes/auth.js';
import productsRoutes from './routes/products.js';
import suppliersRoutes from './routes/suppliers.js';
import inventoryRoutes from './routes/inventory.js';
import ordersRoutes from './routes/orders.js';
import purchaseOrdersRoutes from './routes/purchaseOrders.js';
import shipmentsRoutes from './routes/shipments.js';
import profitsRoutes from './routes/profit.js';
import alertsRoutes from './routes/alerts.js';
import advisorRoutes from './routes/advisor.js';
import interviewRoutes from './routes/interview.js';
import settingsRoutes from './routes/settings.js';
import syncRoutes from './routes/sync.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: process.env.CLIENT_URL || 'http://localhost:5173',
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));

app.use((req, res, next) => {
  console.log(`${new Date().toISOString()} | ${req.method} ${req.path}`);
  next();
});

app.use('/api/auth', authRoutes);
app.use('/api/products', productsRoutes);
app.use('/api/suppliers', suppliersRoutes);
app.use('/api/inventory', inventoryRoutes);
app.use('/api/orders', ordersRoutes);
app.use('/api/purchase-orders', purchaseOrdersRoutes);
app.use('/api/shipments', shipmentsRoutes);
app.use('/api/profits', profitsRoutes);
app.use('/api/alerts', alertsRoutes);
app.use('/api/advisor', advisorRoutes);
app.use('/api/interview', interviewRoutes);
app.use('/api/settings', settingsRoutes);
app.use('/api/sync', syncRoutes);

app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString(), version: '2.0.0' });
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.join(__dirname, '../client/dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, '../client/dist/index.html'));
  });
}

app.use((err, req, res, next) => {
  console.error('Server Error:', err);
  res.status(500).json({ error: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`🚀 Inventory Advisor running on port ${PORT}`);
});

export default app;
