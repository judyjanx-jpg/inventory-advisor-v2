import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { status, channel } = req.query;
    let query = `SELECT * FROM fba_shipments WHERE 1=1`;
    if (status) query += ` AND status = '${status}'`;
    if (channel) query += ` AND channel = '${channel}'`;
    query += ` ORDER BY created_date DESC`;
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const shipment = await pool.query('SELECT * FROM fba_shipments WHERE id = $1', [req.params.id]);
    const items = await pool.query(`SELECT si.*, p.title FROM fba_shipment_items si LEFT JOIN products p ON si.master_sku = p.sku WHERE si.shipment_id = $1`, [req.params.id]);
    const boxes = await pool.query('SELECT * FROM fba_shipment_boxes WHERE shipment_id = $1 ORDER BY box_number', [req.params.id]);
    res.json({ ...shipment.rows[0], items: items.rows, boxes: boxes.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { channel, items, notes } = req.body;
    const reference = `SHP-${Date.now()}`;
    const totalUnits = items.reduce((sum, i) => sum + i.quantity, 0);
    
    const shipment = await pool.query(
      `INSERT INTO fba_shipments (internal_reference, channel, total_units, units_shipped, notes) VALUES ($1, $2, $3, $3, $4) RETURNING *`,
      [reference, channel, totalUnits, notes]
    );
    
    for (const item of items) {
      const mapping = await pool.query(`SELECT channel_sku, fnsku FROM sku_mappings WHERE master_sku = $1 AND channel = $2`, [item.sku, channel]);
      
      await pool.query(
        `INSERT INTO fba_shipment_items (shipment_id, master_sku, channel_sku, fnsku, quantity_shipped) VALUES ($1, $2, $3, $4, $5)`,
        [shipment.rows[0].id, item.sku, mapping.rows[0]?.channel_sku || item.sku, mapping.rows[0]?.fnsku, item.quantity]
      );
      
      await pool.query(
        `UPDATE inventory_levels SET warehouse_available = warehouse_available - $1, warehouse_reserved = warehouse_reserved + $1 WHERE master_sku = $2 AND channel = 'warehouse'`,
        [item.quantity, item.sku]
      );
    }
    
    res.status(201).json(shipment.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/ship', async (req, res) => {
  try {
    const { carrier, tracking_numbers } = req.body;
    
    await pool.query(
      `UPDATE fba_shipments SET status = 'shipped', ship_date = NOW(), carrier = $1, tracking_numbers = $2 WHERE id = $3`,
      [carrier, JSON.stringify(tracking_numbers || []), req.params.id]
    );
    
    const items = await pool.query('SELECT * FROM fba_shipment_items WHERE shipment_id = $1', [req.params.id]);
    for (const item of items.rows) {
      await pool.query(
        `UPDATE inventory_levels SET warehouse_reserved = warehouse_reserved - $1, fba_inbound_shipped = fba_inbound_shipped + $1 WHERE master_sku = $2 AND channel = 'warehouse'`,
        [item.quantity_shipped, item.master_sku]
      );
    }
    
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
