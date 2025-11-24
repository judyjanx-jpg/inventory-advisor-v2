import express from 'express';
import pool from '../utils/db.js';
const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { status, supplier, search, limit = 100, offset = 0 } = req.query;
    let query = `SELECT p.*, s.name as supplier_name, wi.available as warehouse_qty, sv.velocity_30d, sv.trend
      FROM products p LEFT JOIN suppliers s ON p.supplier_id = s.id
      LEFT JOIN warehouse_inventory wi ON p.sku = wi.master_sku
      LEFT JOIN sales_velocity sv ON p.id = sv.product_id WHERE 1=1`;
    const params = [];
    let n = 1;
    if (status) { query += ` AND p.status = $${n++}`; params.push(status); }
    if (supplier) { query += ` AND p.supplier_id = $${n++}`; params.push(supplier); }
    if (search) { query += ` AND (p.sku ILIKE $${n} OR p.title ILIKE $${n})`; params.push(`%${search}%`); n++; }
    query += ` ORDER BY p.title LIMIT $${n++} OFFSET $${n}`;
    params.push(parseInt(limit), parseInt(offset));
    const result = await pool.query(query, params);
    res.json({ success: true, products: result.rows, total: result.rowCount });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT p.*, s.name as supplier_name FROM products p LEFT JOIN suppliers s ON p.supplier_id = s.id WHERE p.id = $1', [req.params.id]);
    res.json({ success: true, product: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

router.post('/', async (req, res) => {
  try {
    const { sku, title, description, cost, price, supplier_id, asin, fnsku } = req.body;
    const result = await pool.query('INSERT INTO products (sku, title, description, cost, price, supplier_id, asin, fnsku) VALUES ($1,$2,$3,$4,$5,$6,$7,$8) RETURNING *',
      [sku, title, description, cost, price, supplier_id, asin, fnsku]);
    res.json({ success: true, product: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

router.put('/:id', async (req, res) => {
  try {
    const { sku, title, cost, price, supplier_id } = req.body;
    const result = await pool.query('UPDATE products SET sku=$1, title=$2, cost=$3, price=$4, supplier_id=$5, updated_at=NOW() WHERE id=$6 RETURNING *',
      [sku, title, cost, price, supplier_id, req.params.id]);
    res.json({ success: true, product: result.rows[0] });
  } catch (error) { res.status(500).json({ error: error.message }); }
});

router.delete('/:id', async (req, res) => {
  try { await pool.query('DELETE FROM products WHERE id = $1', [req.params.id]); res.json({ success: true }); }
  catch (error) { res.status(500).json({ error: error.message }); }
});

export default router;
