import express from 'express';
import { chat, savePendingAction, approveAction, rejectAction } from '../services/advisorService.js';
import pool from '../utils/db.js';

const router = express.Router();

// Chat with advisor
router.post('/chat', async (req, res) => {
  try {
    const { messages } = req.body;
    const result = await chat(messages);
    
    // If there are actions requiring approval, save them
    if (result.actions && result.actions.length > 0) {
      for (const action of result.actions) {
        if (action.requiresApproval) {
          action.pendingId = await savePendingAction(action);
        }
      }
    }
    
    res.json(result);
  } catch (error) {
    console.error('Advisor error:', error);
    res.status(500).json({ error: error.message });
  }
});

// Get pending actions
router.get('/pending', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM pending_actions 
       WHERE status = 'pending' AND (expires_at IS NULL OR expires_at > NOW())
       ORDER BY created_at DESC`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Approve action
router.post('/approve/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const userId = req.body.userId || 1; // TODO: Get from auth
    const result = await approveAction(parseInt(id), userId);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Reject action
router.post('/reject/:id', async (req, res) => {
  try {
    const { id } = req.params;
    const { reason } = req.body;
    const userId = req.body.userId || 1;
    const result = await rejectAction(parseInt(id), userId, reason);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get action history
router.get('/history', async (req, res) => {
  try {
    const result = await pool.query(
      `SELECT * FROM action_history ORDER BY created_at DESC LIMIT 50`
    );
    res.json(result.rows);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
