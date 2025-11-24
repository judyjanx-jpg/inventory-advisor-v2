import express from 'express';
import amazonService from '../services/amazonService.js';
import linnworksService from '../services/linnworksService.js';
import pool from '../utils/db.js';

const router = express.Router();

router.post('/amazon/inventory', async (req, res) => {
  try {
    const result = await amazonService.syncInventory();
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/amazon/orders', async (req, res) => {
  try {
    const { days = 30 } = req.body;
    const result = await amazonService.syncOrders(days);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/linnworks/inventory', async (req, res) => {
  try {
    const result = await linnworksService.syncInventoryToDatabase();
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/status', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM api_connections');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
