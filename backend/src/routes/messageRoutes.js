const express = require('express');
const { getMessages, sendMessage } = require('../controllers/messageController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/:conversationId', getMessages);
router.post('/:conversationId', sendMessage);

module.exports = router;
