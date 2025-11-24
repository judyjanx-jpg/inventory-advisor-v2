import express from 'express';
import pool from '../utils/db.js';

const router = express.Router();

// Get all inventory with calculated fields
router.get('/', async (req, res) => {
  try {
    const { channel, low_stock, search } = req.query;
    
    const result = await pool.query(`
      SELECT 
        p.sku as master_sku,
        p.title,
        p.cost,
        p.price,
        p.status,
        s.name as supplier_name,
        s.lead_time_days,
        il.channel,
        il.fba_available,
        il.fba_inbound_working,
        il.fba_inbound_shipped,
        il.fba_inbound_receiving,
        il.fba_reserved,
        il.warehouse_available,
        il.warehouse_reserved,
        il.restock_limit,
        il.last_sync_at,
        sv.velocity_7d,
        sv.velocity_30d,
        sv.trend,
        CASE 
          WHEN sv.velocity_30d > 0 THEN 
            ROUND((COALESCE(il.fba_available, 0) + COALESCE(il.fba_inbound_shipped, 0)) / sv.velocity_30d)
          ELSE NULL 
        END as days_of_stock_fba,
        CASE 
          WHEN sv.velocity_30d > 0 THEN 
            ROUND((COALESCE(il.fba_available, 0) + COALESCE(il.fba_inbound_shipped, 0) + COALESCE(il.warehouse_available, 0)) / sv.velocity_30d)
          ELSE NULL 
        END as days_of_stock_total
      FROM products p
      LEFT JOIN inventory_levels il ON p.sku = il.master_sku
      LEFT JOIN sales_velocity sv ON p.sku = sv.master_sku AND il.channel = sv.channel
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.status = 'active'
      ${channel ? `AND il.channel = '${channel}'` : ''}
      ${search ? `AND (p.sku ILIKE '%${search}%' OR p.title ILIKE '%${search}%')` : ''}
      ORDER BY 
        CASE WHEN sv.velocity_30d > 0 THEN (COALESCE(il.fba_available, 0) / sv.velocity_30d) ELSE 9999 END ASC,
        p.sku
    `);
    
    res.json({
      inventory: result.rows,
      total: result.rows.length
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get inventory summary
router.get('/summary', async (req, res) => {
  try {
    const result = await pool.query(`
      SELECT 
        COUNT(DISTINCT master_sku) as total_skus,
        SUM(fba_available) as total_fba,
        SUM(warehouse_available) as total_warehouse,
        SUM(fba_inbound_shipped + fba_inbound_working + fba_inbound_receiving) as total_inbound
      FROM inventory_levels
    `);
    
    const lowStock = await pool.query(`
      SELECT COUNT(*) as count
      FROM inventory_levels il
      JOIN sales_velocity sv ON il.master_sku = sv.master_sku AND il.channel = sv.channel
      WHERE sv.velocity_30d > 0 
        AND (il.fba_available / sv.velocity_30d) < 14
    `);
    
    const outOfStock = await pool.query(`
      SELECT COUNT(*) as count
      FROM inventory_levels
      WHERE fba_available = 0 AND channel LIKE 'amazon%'
    `);
    
    res.json({
      ...result.rows[0],
      low_stock_count: parseInt(lowStock.rows[0].count),
      out_of_stock_count: parseInt(outOfStock.rows[0].count)
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get reorder suggestions
router.get('/reorder-suggestions', async (req, res) => {
  try {
    const profile = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    const targetDays = profile.rows[0]?.target_fba_days || 45;
    const safetyDays = profile.rows[0]?.safety_stock_days || 14;
    
    const result = await pool.query(`
      SELECT 
        p.sku,
        p.title,
        p.cost,
        p.supplier_id,
        s.name as supplier_name,
        s.lead_time_days,
        il.fba_available,
        il.warehouse_available,
        sv.velocity_30d,
        ROUND((COALESCE(il.fba_available, 0) + COALESCE(il.warehouse_available, 0)) / NULLIF(sv.velocity_30d, 0)) as days_remaining,
        ROUND(sv.velocity_30d * $1) as target_quantity,
        GREATEST(0, ROUND(sv.velocity_30d * $1) - COALESCE(il.fba_available, 0) - COALESCE(il.warehouse_available, 0)) as suggested_order
      FROM products p
      JOIN inventory_levels il ON p.sku = il.master_sku
      JOIN sales_velocity sv ON p.sku = sv.master_sku AND il.channel = sv.channel
      LEFT JOIN suppliers s ON p.supplier_id = s.id
      WHERE p.status = 'active'
        AND sv.velocity_30d > 0
        AND (COALESCE(il.fba_available, 0) + COALESCE(il.warehouse_available, 0)) / sv.velocity_30d < ($2 + $3)
      ORDER BY days_remaining ASC
      LIMIT 50
    `, [targetDays + safetyDays, targetDays, safetyDays]);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get FBA replenishment suggestions
router.get('/fba-replenishment', async (req, res) => {
  try {
    const profile = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    const targetFbaDays = profile.rows[0]?.target_fba_days || 45;
    
    const result = await pool.query(`
      SELECT 
        p.sku,
        p.title,
        il_fba.fba_available,
        il_fba.fba_inbound_shipped,
        il_fba.restock_limit,
        il_wh.warehouse_available,
        sv.velocity_30d,
        ROUND(COALESCE(il_fba.fba_available, 0) / NULLIF(sv.velocity_30d, 0)) as fba_days_remaining,
        ROUND(sv.velocity_30d * $1) as target_fba_quantity,
        LEAST(
          COALESCE(il_wh.warehouse_available, 0),
          GREATEST(0, ROUND(sv.velocity_30d * $1) - COALESCE(il_fba.fba_available, 0) - COALESCE(il_fba.fba_inbound_shipped, 0))
        ) as suggested_transfer
      FROM products p
      JOIN inventory_levels il_fba ON p.sku = il_fba.master_sku AND il_fba.channel LIKE 'amazon%'
      LEFT JOIN inventory_levels il_wh ON p.sku = il_wh.master_sku AND il_wh.channel = 'warehouse'
      JOIN sales_velocity sv ON p.sku = sv.master_sku AND il_fba.channel = sv.channel
      WHERE p.status = 'active'
        AND sv.velocity_30d > 0
        AND COALESCE(il_wh.warehouse_available, 0) > 0
        AND COALESCE(il_fba.fba_available, 0) / sv.velocity_30d < $1
      ORDER BY fba_days_remaining ASC
      LIMIT 50
    `, [targetFbaDays]);
    
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update inventory level
router.put('/:sku/:channel', async (req, res) => {
  try {
    const { sku, channel } = req.params;
    const updates = req.body;
    
    const fields = Object.keys(updates);
    const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
    const values = fields.map(f => updates[f]);
    
    const result = await pool.query(
      `UPDATE inventory_levels SET ${setClause}, updated_at = NOW() 
       WHERE master_sku = $1 AND channel = $2 RETURNING *`,
      [sku, channel, ...values]
    );
    
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Manual inventory adjustment
router.post('/adjust', async (req, res) => {
  try {
    const { master_sku, channel, adjustment_type, quantity_change, reason, reference } = req.body;
    
    // Get current quantity
    const current = await pool.query(
      `SELECT warehouse_available, fba_available FROM inventory_levels 
       WHERE master_sku = $1 AND channel = $2`,
      [master_sku, channel]
    );
    
    const currentQty = channel === 'warehouse' 
      ? current.rows[0]?.warehouse_available || 0
      : current.rows[0]?.fba_available || 0;
    
    const newQty = currentQty + quantity_change;
    
    // Record adjustment
    await pool.query(`
      INSERT INTO inventory_adjustments 
        (master_sku, channel, adjustment_type, quantity_change, quantity_before, quantity_after, reason, reference)
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
    `, [master_sku, channel, adjustment_type, quantity_change, currentQty, newQty, reason, reference]);
    
    // Update inventory
    const field = channel === 'warehouse' ? 'warehouse_available' : 'fba_available';
    await pool.query(
      `UPDATE inventory_levels SET ${field} = $1, updated_at = NOW() 
       WHERE master_sku = $2 AND channel = $3`,
      [newQty, master_sku, channel]
    );
    
    res.json({ 
      success: true, 
      before: currentQty, 
      after: newQty,
      change: quantity_change 
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get adjustment history
router.get('/adjustments', async (req, res) => {
  try {
    const { sku, limit = 50 } = req.query;
    
    let query = `
      SELECT ia.*, p.title 
      FROM inventory_adjustments ia
      LEFT JOIN products p ON ia.master_sku = p.sku
    `;
    
    if (sku) {
      query += ` WHERE ia.master_sku = '${sku}'`;
    }
    
    query += ` ORDER BY ia.adjusted_at DESC LIMIT ${limit}`;
    
    const result = await pool.query(query);
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
