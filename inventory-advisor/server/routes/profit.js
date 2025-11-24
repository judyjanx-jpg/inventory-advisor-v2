import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

router.get('/dashboard', async (req, res) => {
  try {
    const today = await pool.query(`SELECT SUM(net_profit) as profit, SUM(revenue) as revenue, SUM(units_sold) as units FROM daily_profit WHERE date = CURRENT_DATE`);
    const week = await pool.query(`SELECT SUM(net_profit) as profit, SUM(revenue) as revenue, SUM(units_sold) as units FROM daily_profit WHERE date > CURRENT_DATE - 7`);
    const month = await pool.query(`SELECT SUM(net_profit) as profit, SUM(revenue) as revenue, SUM(units_sold) as units FROM daily_profit WHERE date > CURRENT_DATE - 30`);
    
    const byDay = await pool.query(`SELECT date, SUM(net_profit) as profit, SUM(revenue) as revenue FROM daily_profit WHERE date > CURRENT_DATE - 30 GROUP BY date ORDER BY date`);
    
    res.json({
      today: today.rows[0],
      week: week.rows[0],
      month: month.rows[0],
      chart: byDay.rows
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/by-product', async (req, res) => {
  try {
    const { days = 30 } = req.query;
    const result = await pool.query(`
      SELECT master_sku, 
        SUM(units_sold) as units, 
        SUM(revenue) as revenue, 
        SUM(net_profit) as profit,
        ROUND(SUM(net_profit) / NULLIF(SUM(revenue), 0) * 100, 1) as margin,
        ROUND(SUM(net_profit) / NULLIF(SUM(cogs), 0) * 100, 1) as roi
      FROM daily_profit 
      WHERE date > CURRENT_DATE - $1
      GROUP BY master_sku
      ORDER BY profit DESC
    `, [days]);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

router.get('/by-channel', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT channel, SUM(revenue) as revenue, SUM(net_profit) as profit, SUM(units_sold) as units
      FROM daily_profit WHERE date > CURRENT_DATE - 30
      GROUP BY channel
    `);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
