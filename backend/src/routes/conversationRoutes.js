const express = require('express');
const {
  listMyConversations,
  startOrGetDirectConversation,
} = require('../controllers/conversationController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/', listMyConversations);
router.post('/direct', startOrGetDirectConversation);

module.exports = router;
