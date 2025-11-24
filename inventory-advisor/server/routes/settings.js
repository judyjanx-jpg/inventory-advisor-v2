import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/profile', async (req, res) => {
  try {
    const result = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    res.json(result.rows[0] || {});
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.put('/profile', async (req, res) => {
  try {
    const fields = Object.keys(req.body);
    const values = Object.values(req.body);
    const setClause = fields.map((f, i) => `${f} = $${i + 1}`).join(', ');
    
    await pool.query(`UPDATE business_profile SET ${setClause}, updated_at = NOW() WHERE id = 1`, values);
    res.json({ success: true });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/connections', async (req, res) => {
  try {
    const result = await pool.query('SELECT platform, name, is_connected, is_primary, provides, last_sync_at, last_sync_status FROM api_connections');
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.post('/connections/:platform/test', async (req, res) => {
  try {
    res.json({ success: true, message: 'Connection test not implemented' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
