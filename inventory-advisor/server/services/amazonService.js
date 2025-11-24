import axios from 'axios';
import pool from '../utils/db.js';

class AmazonService {
  constructor() {
    this.accessToken = null;
    this.tokenExpiry = null;
  }

  // Get credentials from database
  async getCredentials() {
    const result = await pool.query(
      "SELECT credentials FROM api_connections WHERE platform = 'amazon'"
    );
    return result.rows[0]?.credentials || {};
  }

  // Refresh access token
  async refreshToken() {
    const creds = await this.getCredentials();
    
    if (!creds.refresh_token) {
      throw new Error('Amazon not connected. Please set up credentials.');
    }

    const response = await axios.post('https://api.amazon.com/auth/o2/token', {
      grant_type: 'refresh_token',
      refresh_token: creds.refresh_token,
      client_id: creds.client_id || process.env.AMAZON_CLIENT_ID,
      client_secret: creds.client_secret || process.env.AMAZON_CLIENT_SECRET
    });

    this.accessToken = response.data.access_token;
    this.tokenExpiry = Date.now() + (response.data.expires_in * 1000);
    
    return this.accessToken;
  }

  // Get valid token
  async getToken() {
    if (!this.accessToken || Date.now() >= this.tokenExpiry - 60000) {
      await this.refreshToken();
    }
    return this.accessToken;
  }

  // Make API request with rate limiting
  async apiRequest(endpoint, method = 'GET', data = null, marketplace = 'ATVPDKIKX0DER') {
    const token = await this.getToken();
    const baseUrl = 'https://sellingpartnerapi-na.amazon.com';
    
    const headers = {
      'x-amz-access-token': token,
      'Content-Type': 'application/json'
    };

    // Log the request
    const startTime = Date.now();
    
    try {
      const response = await axios({
        method,
        url: `${baseUrl}${endpoint}`,
        headers,
        data,
        params: method === 'GET' ? data : undefined
      });

      // Log success
      await this.logRequest(endpoint, method, true, null, Date.now() - startTime);
      
      return response.data;
    } catch (error) {
      // Log failure
      await this.logRequest(endpoint, method, false, error.message, Date.now() - startTime);
      
      // Handle rate limiting
      if (error.response?.status === 429) {
        const retryAfter = error.response.headers['retry-after'] || 60;
        await this.updateHealth('degraded', retryAfter);
        throw new Error(`Rate limited. Retry after ${retryAfter} seconds.`);
      }
      
      throw error;
    }
  }

  // Log API request
  async logRequest(endpoint, method, success, error, duration) {
    await pool.query(
      `INSERT INTO api_logs (platform, endpoint, method, success, error_message, duration_ms)
       VALUES ('amazon', $1, $2, $3, $4, $5)`,
      [endpoint, method, success, error, duration]
    );
  }

  // Update integration health
  async updateHealth(status, rateLimitReset = null) {
    await pool.query(
      `INSERT INTO integration_health (platform, status, rate_limit_reset_at, updated_at)
       VALUES ('amazon', $1, $2, NOW())
       ON CONFLICT (platform) DO UPDATE SET
         status = EXCLUDED.status,
         rate_limit_reset_at = EXCLUDED.rate_limit_reset_at,
         updated_at = NOW()`,
      [status, rateLimitReset ? new Date(Date.now() + rateLimitReset * 1000) : null]
    );
  }

  // ========== INVENTORY ==========
  
  async getInventory(marketplaceId = 'ATVPDKIKX0DER') {
    const response = await this.apiRequest('/fba/inventory/v1/summaries', 'GET', {
      granularityType: 'Marketplace',
      granularityId: marketplaceId,
      marketplaceIds: marketplaceId
    });
    
    return response.inventorySummaries || [];
  }

  // Sync inventory to database
  async syncInventory() {
    const inventory = await this.getInventory();
    
    let synced = 0;
    let errors = 0;
    
    for (const item of inventory) {
      try {
        // Upsert to sku_mappings if not exists
        await pool.query(
          `INSERT INTO sku_mappings (master_sku, channel, channel_sku, asin, fnsku)
           VALUES ($1, 'amazon_us', $1, $2, $3)
           ON CONFLICT (master_sku, channel) DO UPDATE SET
             asin = EXCLUDED.asin,
             fnsku = EXCLUDED.fnsku`,
          [item.sellerSku, item.asin, item.fnsku]
        );
        
        // Upsert inventory levels
        await pool.query(
          `INSERT INTO inventory_levels (master_sku, channel, channel_sku, 
             fba_available, fba_inbound_working, fba_inbound_shipped, 
             fba_inbound_receiving, fba_reserved, fba_unfulfillable, last_sync_at)
           VALUES ($1, 'amazon_us', $1, $2, $3, $4, $5, $6, $7, NOW())
           ON CONFLICT (master_sku, channel) DO UPDATE SET
             fba_available = EXCLUDED.fba_available,
             fba_inbound_working = EXCLUDED.fba_inbound_working,
             fba_inbound_shipped = EXCLUDED.fba_inbound_shipped,
             fba_inbound_receiving = EXCLUDED.fba_inbound_receiving,
             fba_reserved = EXCLUDED.fba_reserved,
             fba_unfulfillable = EXCLUDED.fba_unfulfillable,
             last_sync_at = NOW()`,
          [
            item.sellerSku,
            item.fulfillableQuantity || 0,
            item.inboundWorkingQuantity || 0,
            item.inboundShippedQuantity || 0,
            item.inboundReceivingQuantity || 0,
            item.reservedQuantity?.totalReservedQuantity || 0,
            item.unfulfillableQuantity?.totalUnfulfillableQuantity || 0
          ]
        );
        
        synced++;
      } catch (error) {
        console.error(`Error syncing ${item.sellerSku}:`, error.message);
        errors++;
      }
    }
    
    // Update connection status
    await pool.query(
      `UPDATE api_connections SET 
         last_sync_at = NOW(), 
         last_sync_status = $1,
         is_connected = true
       WHERE platform = 'amazon'`,
      [errors > 0 ? 'partial' : 'success']
    );
    
    return { synced, errors, total: inventory.length };
  }

  // ========== ORDERS ==========
  
  async getOrders(createdAfter, createdBefore = null) {
    const params = {
      MarketplaceIds: 'ATVPDKIKX0DER',
      CreatedAfter: createdAfter
    };
    
    if (createdBefore) {
      params.CreatedBefore = createdBefore;
    }
    
    const response = await this.apiRequest('/orders/v0/orders', 'GET', params);
    return response.Orders || [];
  }

  // Sync orders to database
  async syncOrders(daysBack = 30) {
    const createdAfter = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
    const orders = await this.getOrders(createdAfter);
    
    let synced = 0;
    
    for (const order of orders) {
      try {
        // Insert order
        const orderResult = await pool.query(
          `INSERT INTO orders (channel, channel_order_id, order_date, status, 
             fulfillment_channel, ship_city, ship_state, ship_country, order_total, currency)
           VALUES ('amazon_us', $1, $2, $3, $4, $5, $6, $7, $8, $9)
           ON CONFLICT (channel, channel_order_id) DO UPDATE SET
             status = EXCLUDED.status,
             ship_date = EXCLUDED.ship_date
           RETURNING id`,
          [
            order.AmazonOrderId,
            order.PurchaseDate,
            order.OrderStatus.toLowerCase(),
            order.FulfillmentChannel,
            order.ShippingAddress?.City,
            order.ShippingAddress?.StateOrRegion,
            order.ShippingAddress?.CountryCode,
            parseFloat(order.OrderTotal?.Amount || 0),
            order.OrderTotal?.CurrencyCode || 'USD'
          ]
        );
        
        synced++;
      } catch (error) {
        console.error(`Error syncing order ${order.AmazonOrderId}:`, error.message);
      }
    }
    
    return { synced, total: orders.length };
  }

  // ========== FINANCIAL EVENTS (FEES) ==========
  
  async getFinancialEvents(postedAfter) {
    const response = await this.apiRequest('/finances/v0/financialEvents', 'GET', {
      PostedAfter: postedAfter
    });
    return response.FinancialEvents || {};
  }

  // Sync fees for profit calculation
  async syncFees(daysBack = 30) {
    const postedAfter = new Date(Date.now() - daysBack * 24 * 60 * 60 * 1000).toISOString();
    const events = await this.getFinancialEvents(postedAfter);
    
    // Process shipment events for fees
    const shipmentEvents = events.ShipmentEventList || [];
    let synced = 0;
    
    for (const event of shipmentEvents) {
      for (const item of event.ShipmentItemList || []) {
        const fees = item.ItemFeeList || [];
        const referralFee = fees.find(f => f.FeeType === 'FBAPerUnitFulfillmentFee')?.FeeAmount?.Amount || 0;
        const fbaFee = fees.find(f => f.FeeType === 'Commission')?.FeeAmount?.Amount || 0;
        
        try {
          await pool.query(
            `INSERT INTO amazon_fees (master_sku, channel, referral_fee, fba_fulfillment_fee, total_fees, fee_date)
             VALUES ($1, 'amazon_us', $2, $3, $4, $5)`,
            [item.SellerSKU, Math.abs(referralFee), Math.abs(fbaFee), Math.abs(referralFee) + Math.abs(fbaFee), new Date()]
          );
          synced++;
        } catch (error) {
          // Skip duplicates
        }
      }
    }
    
    return { synced };
  }
}

export default new AmazonService();
