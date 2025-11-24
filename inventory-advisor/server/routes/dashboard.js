import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const profile = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    const products = await pool.query('SELECT COUNT(*) FROM products WHERE status = $1', ['active']);
    const alerts = await pool.query('SELECT COUNT(*) FROM alerts WHERE is_read = false');
    const inventory = await pool.query('SELECT SUM(fba_available) as fba, SUM(warehouse_available) as warehouse FROM inventory_levels');
    const todayProfit = await pool.query(`SELECT SUM(net_profit) as profit, SUM(revenue) as revenue FROM daily_profit WHERE date = CURRENT_DATE`);
    
    const lowStock = await pool.query(`
      SELECT COUNT(*) FROM inventory_levels il
      JOIN sales_velocity sv ON il.master_sku = sv.master_sku AND il.channel = sv.channel
      WHERE sv.velocity_30d > 0 AND il.fba_available / sv.velocity_30d < 14
    `);
    
    res.json({
      profile: profile.rows[0],
      stats: {
        totalProducts: parseInt(products.rows[0].count),
        unreadAlerts: parseInt(alerts.rows[0].count),
        fbaStock: parseInt(inventory.rows[0]?.fba || 0),
        warehouseStock: parseInt(inventory.rows[0]?.warehouse || 0),
        todayProfit: parseFloat(todayProfit.rows[0]?.profit || 0),
        todayRevenue: parseFloat(todayProfit.rows[0]?.revenue || 0),
        lowStockCount: parseInt(lowStock.rows[0].count)
      }
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/todo', async (req, res) => {
  try {
    const todos = [];
    
    const lowStock = await pool.query(`SELECT COUNT(*) as count FROM inventory_levels il JOIN sales_velocity sv ON il.master_sku = sv.master_sku WHERE sv.velocity_30d > 0 AND il.fba_available / sv.velocity_30d < 14`);
    if (parseInt(lowStock.rows[0].count) > 0) {
      todos.push({ type: 'low_stock', priority: 'high', message: `${lowStock.rows[0].count} items running low on stock`, action: '/inventory?filter=low' });
    }
    
    const pendingPOs = await pool.query(`SELECT COUNT(*) as count FROM purchase_orders WHERE status = 'draft'`);
    if (parseInt(pendingPOs.rows[0].count) > 0) {
      todos.push({ type: 'pending_po', priority: 'medium', message: `${pendingPOs.rows[0].count} draft purchase orders to review`, action: '/purchase-orders?status=draft' });
    }
    
    const pendingShipments = await pool.query(`SELECT COUNT(*) as count FROM fba_shipments WHERE status = 'draft'`);
    if (parseInt(pendingShipments.rows[0].count) > 0) {
      todos.push({ type: 'pending_shipment', priority: 'medium', message: `${pendingShipments.rows[0].count} shipments ready to send`, action: '/shipments?status=draft' });
    }
    
    res.json(todos);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
