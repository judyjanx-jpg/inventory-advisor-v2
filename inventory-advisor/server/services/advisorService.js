import Anthropic from '@anthropic-ai/sdk';
import pool from '../utils/db.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// Get business context for the AI
async function getBusinessContext() {
  try {
    const profile = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    const productCount = await pool.query('SELECT COUNT(*) FROM products');
    const alertCount = await pool.query('SELECT COUNT(*) FROM alerts WHERE is_read = false');
    
    return {
      profile: profile.rows[0] || {},
      stats: {
        totalProducts: parseInt(productCount.rows[0]?.count || 0),
        unrealdAlerts: parseInt(alertCount.rows[0]?.count || 0)
      }
    };
  } catch (error) {
    return { profile: {}, stats: {} };
  }
}

// Build the advisor system prompt
function buildSystemPrompt(context, customRules = []) {
  const { profile, stats } = context;
  
  return `You are an AI inventory advisor for ${profile.business_name || 'this business'}. 
You help manage inventory, analyze profitability, and make smart business decisions.

## BUSINESS CONTEXT
- Business: ${profile.business_name || 'Not set'}
- Type: ${profile.business_type || 'amazon_fba'}
- Products: ${stats.totalProducts} active SKUs
- Target FBA Days: ${profile.target_fba_days || 45}
- Target Total Days: ${profile.target_total_days || 180}
- Safety Stock: ${profile.safety_stock_days || 14} days
- Communication Style: ${profile.alert_style || 'gentle'}

## YOUR CAPABILITIES
You can help with:
1. **Inventory Analysis** - Check stock levels, forecast stockouts, suggest reorders
2. **Profitability** - Analyze profit by SKU, identify winners/losers
3. **Purchase Orders** - Create POs for suppliers
4. **FBA Shipments** - Plan shipments to Amazon
5. **Data Management** - Import/export, update records
6. **Reports** - Generate various reports
7. **Module Creation** - Build custom tools (with approval)

## ACTION SYSTEM
When you need to perform an action that changes data, output a JSON action block:

\`\`\`json
{
  "action": "action_type",
  "data": { ... },
  "preview": "Human readable description",
  "requiresApproval": true
}
\`\`\`

Action types: create_po, create_shipment, update_product, update_inventory, create_alert, install_module

## COMMUNICATION STYLE
${profile.alert_style === 'gentle' ? 
  '- Be warm and supportive\n- Use phrases like "I noticed..." or "You might want to consider..."\n- Never be alarming' :
  profile.alert_style === 'direct' ?
  '- Be clear and concise\n- State facts directly\n- Get to the point' :
  '- Be balanced and professional\n- Provide context with recommendations'}

## RULES
- NEVER execute actions without showing a preview first
- ALWAYS explain your reasoning
- Ask clarifying questions when needed
- If data is missing, ask for it
- Be helpful and proactive

${customRules.length > 0 ? `\n## CUSTOM RULES\n${customRules.map(r => `- ${r.rule_name}: ${JSON.stringify(r.conditions)}`).join('\n')}` : ''}
`;
}

// Parse actions from AI response
function parseActions(content) {
  const actions = [];
  const jsonRegex = /```json\s*([\s\S]*?)\s*```/g;
  let match;
  
  while ((match = jsonRegex.exec(content)) !== null) {
    try {
      const parsed = JSON.parse(match[1]);
      if (parsed.action) {
        actions.push(parsed);
      }
    } catch (e) {
      // Not valid JSON, skip
    }
  }
  
  return actions;
}

// Execute an approved action
async function executeAction(action) {
  const { action: actionType, data } = action;
  
  switch (actionType) {
    case 'create_po':
      return await createPurchaseOrder(data);
    case 'create_shipment':
      return await createShipment(data);
    case 'update_product':
      return await updateProduct(data);
    case 'update_inventory':
      return await updateInventory(data);
    case 'create_alert':
      return await createAlert(data);
    default:
      throw new Error(`Unknown action type: ${actionType}`);
  }
}

// Action implementations
async function createPurchaseOrder(data) {
  const { supplier_id, items, notes } = data;
  const poNumber = `PO-${Date.now()}`;
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const subtotal = items.reduce((sum, item) => sum + (item.quantity * item.unit_cost), 0);
    
    const poResult = await client.query(
      `INSERT INTO purchase_orders (po_number, supplier_id, subtotal, total, notes, status)
       VALUES ($1, $2, $3, $4, $5, 'draft')
       RETURNING id`,
      [poNumber, supplier_id, subtotal, subtotal, notes]
    );
    
    const poId = poResult.rows[0].id;
    
    for (const item of items) {
      await client.query(
        `INSERT INTO purchase_order_items (po_id, master_sku, quantity_ordered, unit_cost, line_total)
         VALUES ($1, $2, $3, $4, $5)`,
        [poId, item.sku, item.quantity, item.unit_cost, item.quantity * item.unit_cost]
      );
    }
    
    await client.query('COMMIT');
    return { success: true, poNumber, poId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function createShipment(data) {
  const { channel, items, notes } = data;
  const reference = `SHP-${Date.now()}`;
  
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    
    const totalUnits = items.reduce((sum, item) => sum + item.quantity, 0);
    
    const shipResult = await client.query(
      `INSERT INTO fba_shipments (internal_reference, channel, total_units, notes, status)
       VALUES ($1, $2, $3, $4, 'draft')
       RETURNING id`,
      [reference, channel, totalUnits, notes]
    );
    
    const shipmentId = shipResult.rows[0].id;
    
    for (const item of items) {
      await client.query(
        `INSERT INTO fba_shipment_items (shipment_id, master_sku, channel_sku, quantity_shipped)
         VALUES ($1, $2, $3, $4)`,
        [shipmentId, item.master_sku, item.channel_sku, item.quantity]
      );
    }
    
    await client.query('COMMIT');
    return { success: true, reference, shipmentId };
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function updateProduct(data) {
  const { sku, updates } = data;
  const fields = Object.keys(updates);
  const values = Object.values(updates);
  
  const setClause = fields.map((f, i) => `${f} = $${i + 2}`).join(', ');
  
  await pool.query(
    `UPDATE products SET ${setClause}, updated_at = NOW() WHERE sku = $1`,
    [sku, ...values]
  );
  
  return { success: true, sku };
}

async function updateInventory(data) {
  const { master_sku, channel, updates } = data;
  const fields = Object.keys(updates);
  const values = Object.values(updates);
  
  const setClause = fields.map((f, i) => `${f} = $${i + 3}`).join(', ');
  
  await pool.query(
    `UPDATE inventory_levels SET ${setClause}, updated_at = NOW() 
     WHERE master_sku = $1 AND channel = $2`,
    [master_sku, channel, ...values]
  );
  
  return { success: true, master_sku, channel };
}

async function createAlert(data) {
  const { alert_type, severity, master_sku, title, message } = data;
  
  await pool.query(
    `INSERT INTO alerts (alert_type, severity, master_sku, title, message)
     VALUES ($1, $2, $3, $4, $5)`,
    [alert_type, severity, master_sku, title, message]
  );
  
  return { success: true };
}

// Main chat function
export async function chat(messages, userId = null) {
  const context = await getBusinessContext();
  const customRules = await pool.query('SELECT * FROM custom_rules WHERE enabled = true');
  const systemPrompt = buildSystemPrompt(context, customRules.rows);
  
  // Format messages for Claude
  const formattedMessages = messages.map(m => ({
    role: m.role,
    content: m.content
  }));
  
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 4096,
    system: systemPrompt,
    messages: formattedMessages
  });
  
  const content = response.content[0].text;
  const actions = parseActions(content);
  
  return {
    message: content,
    actions: actions.map(a => ({
      ...a,
      id: `action-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
    }))
  };
}

// Save pending action for approval
export async function savePendingAction(action) {
  const result = await pool.query(
    `INSERT INTO pending_actions (action_type, action_data, preview_text, preview_data, expires_at)
     VALUES ($1, $2, $3, $4, NOW() + INTERVAL '24 hours')
     RETURNING id`,
    [action.action, action.data, action.preview, action]
  );
  return result.rows[0].id;
}

// Approve and execute action
export async function approveAction(actionId, userId) {
  const result = await pool.query(
    'SELECT * FROM pending_actions WHERE id = $1 AND status = $2',
    [actionId, 'pending']
  );
  
  if (result.rows.length === 0) {
    throw new Error('Action not found or already processed');
  }
  
  const action = result.rows[0];
  
  try {
    const executionResult = await executeAction({
      action: action.action_type,
      data: action.action_data
    });
    
    await pool.query(
      `UPDATE pending_actions 
       SET status = 'executed', approved_by = $1, approved_at = NOW(), 
           executed_at = NOW(), execution_result = $2
       WHERE id = $3`,
      [userId, executionResult, actionId]
    );
    
    return { success: true, result: executionResult };
  } catch (error) {
    await pool.query(
      `UPDATE pending_actions SET status = 'failed', execution_result = $1 WHERE id = $2`,
      [{ error: error.message }, actionId]
    );
    throw error;
  }
}

// Reject action
export async function rejectAction(actionId, userId, reason) {
  await pool.query(
    `UPDATE pending_actions 
     SET status = 'rejected', approved_by = $1, approved_at = NOW(), rejection_reason = $2
     WHERE id = $3`,
    [userId, reason, actionId]
  );
  return { success: true };
}

export default { chat, savePendingAction, approveAction, rejectAction, executeAction };
