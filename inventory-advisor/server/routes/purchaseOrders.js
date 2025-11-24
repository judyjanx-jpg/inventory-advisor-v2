import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { status, supplier_id } = req.query;
    let query = `SELECT po.*, s.name as supplier_name FROM purchase_orders po LEFT JOIN suppliers s ON po.supplier_id = s.id WHERE 1=1`;
    if (status) query += ` AND po.status = '${status}'`;
    if (supplier_id) query += ` AND po.supplier_id = ${supplier_id}`;
    query += ` ORDER BY po.created_date DESC`;
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const po = await pool.query(`SELECT po.*, s.name as supplier_name FROM purchase_orders po LEFT JOIN suppliers s ON po.supplier_id = s.id WHERE po.id = $1`, [req.params.id]);
    const items = await pool.query(`SELECT poi.*, p.title FROM purchase_order_items poi LEFT JOIN products p ON poi.master_sku = p.sku WHERE poi.po_id = $1`, [req.params.id]);
    res.json({ ...po.rows[0], items: items.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { supplier_id, items, notes } = req.body;
    const poNumber = `PO-${Date.now()}`;
    const subtotal = items.reduce((sum, i) => sum + (i.quantity * i.unit_cost), 0);
    
    const po = await pool.query(
      `INSERT INTO purchase_orders (po_number, supplier_id, subtotal, total, notes) VALUES ($1, $2, $3, $3, $4) RETURNING *`,
      [poNumber, supplier_id, subtotal, notes]
    );
    
    for (const item of items) {
      await pool.query(
        `INSERT INTO purchase_order_items (po_id, master_sku, quantity_ordered, unit_cost, line_total) VALUES ($1, $2, $3, $4, $5)`,
        [po.rows[0].id, item.sku, item.quantity, item.unit_cost, item.quantity * item.unit_cost]
      );
    }
    
    res.status(201).json(po.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/status', async (req, res) => {
  try {
    const { status } = req.body;
    const dateField = status === 'sent' ? 'sent_date' : status === 'confirmed' ? 'confirmed_date' : null;
    
    let query = `UPDATE purchase_orders SET status = $1, updated_at = NOW()`;
    if (dateField) query += `, ${dateField} = NOW()`;
    query += ` WHERE id = $2 RETURNING *`;
    
    const result = await pool.query(query, [status, req.params.id]);
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/:id/receive', async (req, res) => {
  try {
    const { items } = req.body;
    
    for (const item of items) {
      await pool.query(
        `UPDATE purchase_order_items SET quantity_received = quantity_received + $1 WHERE po_id = $2 AND master_sku = $3`,
        [item.quantity_received, req.params.id, item.sku]
      );
      
      await pool.query(
        `UPDATE inventory_levels SET warehouse_available = warehouse_available + $1, updated_at = NOW() WHERE master_sku = $2 AND channel = 'warehouse'`,
        [item.quantity_received, item.sku]
      );
    }
    
    await pool.query(`UPDATE purchase_orders SET status = 'received', actual_arrival_date = CURRENT_DATE WHERE id = $1`, [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
