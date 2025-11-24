import pool from '../utils/db.js';

class AlertService {
  async checkAllAlerts() {
    console.log('Checking alerts...');
  }

  async getUnreadAlerts(limit = 50) {
    const result = await pool.query(`
      SELECT a.*, p.title as product_title, p.sku
      FROM alerts a
      LEFT JOIN products p ON a.product_id = p.id
      WHERE a.is_resolved = false
      ORDER BY 
        CASE a.severity WHEN 'critical' THEN 1 WHEN 'warning' THEN 2 ELSE 3 END,
        a.created_at DESC
      LIMIT $1
    `, [limit]);
    return result.rows;
  }

  async markAsRead(alertId) {
    await pool.query('UPDATE alerts SET is_read = true WHERE id = $1', [alertId]);
  }

  async resolveAlert(alertId, action) {
    await pool.query('UPDATE alerts SET is_resolved = true, resolved_action = $1 WHERE id = $2', [action, alertId]);
  }
}

export const alertService = new AlertService();
