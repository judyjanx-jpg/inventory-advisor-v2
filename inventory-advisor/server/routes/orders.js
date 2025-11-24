import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { channel, status, days = 30, limit = 100 } = req.query;
    let query = `SELECT * FROM orders WHERE order_date > NOW() - INTERVAL '${days} days'`;
    if (channel) query += ` AND channel = '${channel}'`;
    if (status) query += ` AND status = '${status}'`;
    query += ` ORDER BY order_date DESC LIMIT ${limit}`;
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/summary', async (req, res) => {
  try {
    const today = await pool.query(`SELECT COUNT(*) as orders, SUM(order_total) as revenue FROM orders WHERE order_date::date = CURRENT_DATE`);
    const week = await pool.query(`SELECT COUNT(*) as orders, SUM(order_total) as revenue FROM orders WHERE order_date > NOW() - INTERVAL '7 days'`);
    const month = await pool.query(`SELECT COUNT(*) as orders, SUM(order_total) as revenue FROM orders WHERE order_date > NOW() - INTERVAL '30 days'`);
    
    res.json({
      today: today.rows[0],
      week: week.rows[0],
      month: month.rows[0]
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/:id', async (req, res) => {
  try {
    const order = await pool.query('SELECT * FROM orders WHERE id = $1', [req.params.id]);
    const items = await pool.query('SELECT * FROM order_items WHERE order_id = $1', [req.params.id]);
    res.json({ ...order.rows[0], items: items.rows });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
