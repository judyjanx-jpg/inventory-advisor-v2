import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/', async (req, res) => {
  try {
    const { unread_only } = req.query;
    let query = 'SELECT * FROM alerts';
    if (unread_only === 'true') query += ' WHERE is_read = false';
    query += ' ORDER BY created_at DESC LIMIT 100';
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/:id/read', async (req, res) => {
  try {
    await pool.query('UPDATE alerts SET is_read = true WHERE id = $1', [req.params.id]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/read-all', async (req, res) => {
  try {
    await pool.query('UPDATE alerts SET is_read = true WHERE is_read = false');
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/configs', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM alert_configs');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/configs/:type', async (req, res) => {
  try {
    const { enabled, threshold } = req.body;
    await pool.query('UPDATE alert_configs SET enabled = $1, threshold = $2 WHERE alert_type = $3', [enabled, JSON.stringify(threshold), req.params.type]);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
