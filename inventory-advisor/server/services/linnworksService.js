import axios from 'axios';
import pool from '../utils/db.js';

class LinnworksService {
  constructor() {
    this.token = null;
    this.server = null;
  }

  // Authenticate with Linnworks
  async authenticate() {
    const appId = process.env.LINNWORKS_APP_ID;
    const appSecret = process.env.LINNWORKS_APP_SECRET;
    const installationToken = process.env.LINNWORKS_INSTALLATION_TOKEN;
    const authUrl = process.env.LINNWORKS_AUTH_URL || 'https://api.linnworks.net';

    if (!appId || !appSecret || !installationToken) {
      throw new Error('Linnworks credentials not configured');
    }

    const response = await axios.post(
      `${authUrl}/api/Auth/AuthorizeByApplication`,
      null,
      {
        params: {
          applicationId: appId,
          applicationSecret: appSecret,
          token: installationToken
        }
      }
    );

    this.token = response.data.Token;
    this.server = response.data.Server;
    
    console.log('✅ Linnworks authenticated');
    return true;
  }

  // Make authenticated request
  async apiRequest(endpoint, method = 'POST', data = {}) {
    if (!this.token) {
      await this.authenticate();
    }

    const startTime = Date.now();
    
    try {
      const response = await axios({
        method,
        url: `${this.server}${endpoint}`,
        headers: {
          'Authorization': this.token,
          'Content-Type': 'application/x-www-form-urlencoded'
        },
        data: new URLSearchParams(data).toString()
      });

      await this.logRequest(endpoint, method, true, null, Date.now() - startTime);
      return response.data;
    } catch (error) {
      await this.logRequest(endpoint, method, false, error.message, Date.now() - startTime);
      throw error;
    }
  }

  // Log request
  async logRequest(endpoint, method, success, error, duration) {
    try {
      await pool.query(
        `INSERT INTO api_logs (platform, endpoint, method, success, error_message, duration_ms)
         VALUES ('linnworks', $1, $2, $3, $4, $5)`,
        [endpoint, method, success, error, duration]
      );
    } catch (e) {
      // Ignore logging errors
    }
  }

  // Get stock items
  async getStockItems(page = 1, entriesPerPage = 500) {
    const response = await this.apiRequest('/api/Stock/GetStockItems', 'POST', {
      stockLocationIds: JSON.stringify([]),
      keyWord: '',
      loadCompositeParents: true,
      loadVariationParents: true,
      entriesPerPage: entriesPerPage.toString(),
      pageNumber: page.toString(),
      dataRequirements: JSON.stringify([0, 1, 2, 3, 4, 5, 6, 7, 8]),
      searchTypes: JSON.stringify([0, 1, 2, 3])
    });

    return response;
  }

  // Sync inventory from Linnworks to database
  async syncInventoryToDatabase() {
    console.log('🔄 Starting Linnworks inventory sync...');
    
    let page = 1;
    let totalSynced = 0;
    let totalErrors = 0;
    let hasMore = true;

    while (hasMore) {
      const response = await this.getStockItems(page);
      const items = response.Data || [];
      
      if (items.length === 0) {
        hasMore = false;
        break;
      }

      for (const item of items) {
        try {
          // Ensure product exists
          await pool.query(
            `INSERT INTO products (sku, title, upc)
             VALUES ($1, $2, $3)
             ON CONFLICT (sku) DO UPDATE SET 
               title = COALESCE(products.title, EXCLUDED.title),
               updated_at = NOW()`,
            [item.ItemNumber, item.ItemTitle, item.BarcodeNumber || null]
          );

          // Upsert inventory levels for warehouse
          await pool.query(
            `INSERT INTO inventory_levels (master_sku, channel, warehouse_available, last_sync_at)
             VALUES ($1, 'warehouse', $2, NOW())
             ON CONFLICT (master_sku, channel) DO UPDATE SET
               warehouse_available = EXCLUDED.warehouse_available,
               last_sync_at = NOW()`,
            [item.ItemNumber, item.Quantity || 0]
          );

          totalSynced++;
        } catch (error) {
          console.error(`Error syncing ${item.ItemNumber}:`, error.message);
          totalErrors++;
        }
      }

      // Check if more pages
      if (page >= response.TotalPages) {
        hasMore = false;
      } else {
        page++;
      }
    }

    // Update connection status
    await pool.query(
      `UPDATE api_connections SET 
         last_sync_at = NOW(), 
         last_sync_status = $1,
         is_connected = true
       WHERE platform = 'linnworks'`,
      [totalErrors > 0 ? 'partial' : 'success']
    );

    console.log(`✅ Linnworks sync complete: ${totalSynced} synced, ${totalErrors} errors`);
    return { synced: totalSynced, errors: totalErrors };
  }

  // Get stock level for specific SKU
  async getStockLevel(sku) {
    const items = await this.apiRequest('/api/Stock/GetStockLevel', 'POST', {
      stockItemId: sku
    });
    return items;
  }

  // Update stock level
  async updateStockLevel(sku, locationId, quantity) {
    await this.apiRequest('/api/Stock/SetStockLevel', 'POST', {
      stockItemId: sku,
      stockLocationId: locationId,
      level: quantity.toString()
    });
    return true;
  }
}

export default new LinnworksService();
