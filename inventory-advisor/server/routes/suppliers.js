import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT s.*, 
        (SELECT COUNT(*) FROM products WHERE supplier_id = s.id) as product_count
      FROM suppliers s ORDER BY s.name
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM suppliers WHERE id = $1', [req.params.id]);
    if (result.rows.length === 0) return res.status(404).json({ error: 'Not found' });
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/', async (req, res) => {
  try {
    const { name, contact_name, email, phone, lead_time_days, payment_terms, minimum_order_value } = req.body;
    const result = await pool.query(
      `INSERT INTO suppliers (name, contact_name, email, phone, lead_time_days, payment_terms, minimum_order_value)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING *`,
      [name, contact_name, email, phone, lead_time_days || 21, payment_terms, minimum_order_value]
    );
    res.status(201).json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id', async (req, res) => {
  try {
    const fields = Object.keys(req.body);
    const values = Object.values(req.body);
    const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
    
    const result = await pool.query(
      `UPDATE suppliers SET ${setClause}, updated_at = NOW() WHERE id = $1 RETURNING *`,
      [req.params.id, ...values]
    );
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM suppliers WHERE id = $1', [req.params.id]);
    res.json({ deleted: req.params.id });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
