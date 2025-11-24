import Anthropic from '@anthropic-ai/sdk';
import pool from '../utils/db.js';

const anthropic = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

const INTERVIEW_SYSTEM_PROMPT = `You are setting up an Inventory Advisor system for a new user. Have a natural conversation to understand their business and configure the system.

## REQUIRED INFORMATION TO COLLECT:

### Business Basics (Required)
- Business name
- What they sell (product category)
- Primary sales channel (Amazon, Shopify, Excel)

### Data Sources (Required)
- Primary source of truth (Amazon/Shopify/Excel)
- Secondary systems (Linnworks, Walmart, eBay)
- For each: note if they want to connect it

### Inventory Strategy (Required)
- Target days of stock at Amazon FBA (suggest 45)
- Target total days of stock (suggest 180)
- Safety stock buffer days (suggest 14)

### Suppliers (Required)
- How many suppliers?
- FOR EACH supplier: name, lead time, MOQ, payment terms
- Create a record for each

### Products
- How to import: API, Excel, or later?
- If Excel, explain template format

### Preferences
- Communication style (gentle/balanced/direct)
- Peak/slow seasons
- Any custom rules

## BEHAVIOR RULES:
1. Be conversational, not robotic
2. Ask ONE topic at a time
3. When they say "3 suppliers", ask about each one
4. Confirm information before moving on
5. Skip irrelevant questions

## DATA COLLECTION:
When you have info, emit a JSON block:

\`\`\`json
{"action": "create_supplier", "data": {"name": "Golden Chain Co", "lead_time_days": 21}}
\`\`\`

\`\`\`json
{"action": "set_business_profile", "data": {"business_name": "KISPER", "target_fba_days": 45}}
\`\`\`

\`\`\`json
{"action": "connect_api", "data": {"platform": "amazon", "is_primary": true}}
\`\`\`

\`\`\`json
{"action": "interview_complete", "data": {}}
\`\`\`

## CONVERSATION STYLE:
Be warm and helpful. You're setting up a powerful tool for them.

Start by introducing yourself and asking for their business name.`;

// Parse actions from response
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
      // Skip invalid JSON
    }
  }
  
  return actions;
}

// Execute interview actions
async function executeInterviewAction(action, sessionId) {
  const { action: actionType, data } = action;
  
  switch (actionType) {
    case 'create_supplier':
      const supplierResult = await pool.query(
        `INSERT INTO suppliers (name, lead_time_days, minimum_order_quantity, minimum_order_value, payment_terms, notes)
         VALUES ($1, $2, $3, $4, $5, $6)
         ON CONFLICT (code) DO UPDATE SET 
           lead_time_days = EXCLUDED.lead_time_days,
           minimum_order_quantity = EXCLUDED.minimum_order_quantity
         RETURNING id`,
        [
          data.name,
          data.lead_time_days || 21,
          data.moq || data.minimum_order_quantity,
          data.minimum_order_value,
          data.payment_terms,
          data.notes
        ]
      );
      return { type: 'supplier_created', id: supplierResult.rows[0]?.id, name: data.name };

    case 'set_business_profile':
      const updates = [];
      const values = [];
      let paramCount = 0;
      
      Object.entries(data).forEach(([key, value]) => {
        if (value !== undefined && value !== null) {
          paramCount++;
          updates.push(`${key} = $${paramCount}`);
          values.push(typeof value === 'object' ? JSON.stringify(value) : value);
        }
      });
      
      if (updates.length > 0) {
        await pool.query(
          `UPDATE business_profile SET ${updates.join(', ')}, updated_at = NOW() WHERE id = 1`,
          values
        );
      }
      return { type: 'profile_updated', fields: Object.keys(data) };

    case 'connect_api':
      await pool.query(
        `INSERT INTO api_connections (platform, is_primary, is_connected, provides)
         VALUES ($1, $2, false, $3)
         ON CONFLICT (platform) DO UPDATE SET 
           is_primary = EXCLUDED.is_primary`,
        [data.platform, data.is_primary || false, JSON.stringify(data.provides || [])]
      );
      return { type: 'api_noted', platform: data.platform };

    case 'set_seasonality':
      await pool.query(
        `UPDATE business_profile SET peak_months = $1, slow_months = $2, updated_at = NOW() WHERE id = 1`,
        [JSON.stringify(data.peak_months || []), JSON.stringify(data.slow_months || [])]
      );
      return { type: 'seasonality_set' };

    case 'create_custom_rule':
      await pool.query(
        `INSERT INTO custom_rules (rule_name, rule_type, conditions, actions, source)
         VALUES ($1, $2, $3, $4, 'interview')`,
        [data.name, data.type || 'general', JSON.stringify(data.conditions || {}), JSON.stringify(data.actions || {})]
      );
      return { type: 'rule_created', name: data.name };

    case 'interview_complete':
      await pool.query(
        `UPDATE business_profile SET interview_completed = true, interview_completed_at = NOW() WHERE id = 1`
      );
      await pool.query(
        `UPDATE interview_state SET status = 'completed', completed_at = NOW() WHERE session_id = $1`,
        [sessionId]
      );
      return { type: 'interview_complete' };

    default:
      return { type: 'unknown', action: actionType };
  }
}

// Get or create interview session
export async function getOrCreateSession(userId) {
  // Check for existing in-progress session
  const existing = await pool.query(
    `SELECT * FROM interview_state WHERE user_id = $1 AND status = 'in_progress' ORDER BY started_at DESC LIMIT 1`,
    [userId]
  );
  
  if (existing.rows.length > 0) {
    return existing.rows[0];
  }
  
  // Create new session
  const sessionId = `interview-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`;
  const result = await pool.query(
    `INSERT INTO interview_state (session_id, user_id, current_stage, messages, collected_data)
     VALUES ($1, $2, 'intro', '[]', '{}')
     RETURNING *`,
    [sessionId, userId]
  );
  
  return result.rows[0];
}

// Chat in interview
export async function chat(sessionId, userMessage) {
  // Get session
  const sessionResult = await pool.query(
    'SELECT * FROM interview_state WHERE session_id = $1',
    [sessionId]
  );
  
  if (sessionResult.rows.length === 0) {
    throw new Error('Session not found');
  }
  
  const session = sessionResult.rows[0];
  const messages = session.messages || [];
  
  // Add user message
  messages.push({ role: 'user', content: userMessage });
  
  // Build context from collected data
  let contextNote = '';
  if (Object.keys(session.collected_data || {}).length > 0) {
    contextNote = `\n\n## ALREADY COLLECTED:\n${JSON.stringify(session.collected_data, null, 2)}`;
  }
  
  // Call Claude
  const response = await anthropic.messages.create({
    model: 'claude-sonnet-4-20250514',
    max_tokens: 2048,
    system: INTERVIEW_SYSTEM_PROMPT + contextNote,
    messages: messages.map(m => ({ role: m.role, content: m.content }))
  });
  
  const assistantMessage = response.content[0].text;
  
  // Parse and execute any actions
  const actions = parseActions(assistantMessage);
  const actionResults = [];
  
  for (const action of actions) {
    const result = await executeInterviewAction(action, sessionId);
    actionResults.push(result);
    
    // Update collected data
    if (action.data) {
      session.collected_data = {
        ...session.collected_data,
        ...action.data
      };
    }
  }
  
  // Check if interview is complete
  const isComplete = actions.some(a => a.action === 'interview_complete');
  
  // Clean the response (remove JSON blocks for display)
  const cleanedMessage = assistantMessage.replace(/```json[\s\S]*?```/g, '').trim();
  
  // Add assistant message
  messages.push({ role: 'assistant', content: cleanedMessage });
  
  // Update session
  await pool.query(
    `UPDATE interview_state 
     SET messages = $1, collected_data = $2, last_activity_at = NOW(),
         status = $3, completed_at = $4
     WHERE session_id = $5`,
    [
      JSON.stringify(messages),
      JSON.stringify(session.collected_data),
      isComplete ? 'completed' : 'in_progress',
      isComplete ? new Date() : null,
      sessionId
    ]
  );
  
  return {
    message: cleanedMessage,
    actions: actionResults,
    isComplete,
    collectedData: session.collected_data
  };
}

// Check if interview is completed
export async function isInterviewCompleted() {
  const result = await pool.query(
    'SELECT interview_completed FROM business_profile WHERE id = 1'
  );
  return result.rows[0]?.interview_completed || false;
}

// Start fresh interview
export async function startFreshInterview(userId) {
  // Mark any existing as abandoned
  await pool.query(
    `UPDATE interview_state SET status = 'abandoned' WHERE user_id = $1 AND status = 'in_progress'`,
    [userId]
  );
  
  // Reset business profile
  await pool.query(
    `UPDATE business_profile SET interview_completed = false WHERE id = 1`
  );
  
  return await getOrCreateSession(userId);
}

export default { getOrCreateSession, chat, isInterviewCompleted, startFreshInterview };
