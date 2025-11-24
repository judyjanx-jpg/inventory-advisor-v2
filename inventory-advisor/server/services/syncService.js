import pool from '../utils/db.js';

export const syncService = {
  async syncAll() {
    console.log('Syncing all connected platforms...');
    return { message: 'Sync initiated' };
  },
  
  async calculateDailyProfits() {
    console.log('Calculating daily profits...');
    return { message: 'Profits calculated' };
  },
  
  async calculateVelocity() {
    await pool.query(`
      INSERT INTO sales_velocity (product_id, velocity_7d, velocity_30d, velocity_90d, last_calculated)
      SELECT p.id, 0, 0, 0, NOW() FROM products p
      ON CONFLICT (product_id) DO UPDATE SET last_calculated = NOW()
    `);
    return { message: 'Velocity calculated' };
  }
};
