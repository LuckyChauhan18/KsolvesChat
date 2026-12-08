const express = require('express');
const { getMyProfile, updateMyProfile, listUsers } = require('../controllers/userController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.get('/me', getMyProfile);
router.put('/me', updateMyProfile);
router.get('/', listUsers);

module.exports = router;

