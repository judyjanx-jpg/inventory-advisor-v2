import express from 'express';
import { getOrCreateSession, chat, isInterviewCompleted, startFreshInterview } from '../services/interviewService.js';
import pool from '../utils/db.js';

const router = express.Router();

// Check if interview is completed
router.get('/status', async (req, res) => {
  try {
    const completed = await isInterviewCompleted();
    const profile = await pool.query('SELECT * FROM business_profile WHERE id = 1');
    
    res.json({
      completed,
      profile: profile.rows[0] || {}
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get or create session
router.post('/session', async (req, res) => {
  try {
    const userId = req.body.userId || 1;
    const session = await getOrCreateSession(userId);
    
    // If new session, send initial message
    let initialMessage = null;
    if (session.messages.length === 0) {
      const response = await chat(session.session_id, 'Hello, I want to set up my inventory system.');
      initialMessage = response.message;
    }
    
    res.json({
      sessionId: session.session_id,
      messages: session.messages,
      initialMessage,
      collectedData: session.collected_data,
      status: session.status
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Send message in interview
router.post('/chat', async (req, res) => {
  try {
    const { sessionId, message } = req.body;
    
    if (!sessionId || !message) {
      return res.status(400).json({ error: 'sessionId and message required' });
    }
    
    const result = await chat(sessionId, message);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Start fresh interview
router.post('/restart', async (req, res) => {
  try {
    const userId = req.body.userId || 1;
    const session = await startFreshInterview(userId);
    
    // Get initial message
    const response = await chat(session.session_id, 'Hello, I want to set up my inventory system.');
    
    res.json({
      sessionId: session.session_id,
      message: response.message,
      status: 'in_progress'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get collected data
router.get('/data/:sessionId', async (req, res) => {
  try {
    const { sessionId } = req.params;
    const result = await pool.query(
      'SELECT collected_data, completed_stages FROM interview_state WHERE session_id = $1',
      [sessionId]
    );
    
    if (result.rows.length === 0) {
      return res.status(404).json({ error: 'Session not found' });
    }
    
    res.json(result.rows[0]);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

export default router;
