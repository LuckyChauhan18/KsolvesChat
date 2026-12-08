const express = require('express');
const {
  createGroup,
  getGroupDetails,
  updateGroupInfo,
  addGroupMember,
  removeGroupMember,
  updateMemberRole,
  leaveGroup,
} = require('../controllers/groupController');
const { authenticate } = require('../middleware/authMiddleware');

const router = express.Router();

router.use(authenticate);

router.post('/', createGroup);
router.get('/:groupId', getGroupDetails);
router.patch('/:groupId', updateGroupInfo);
router.post('/:groupId/members', addGroupMember);
router.delete('/:groupId/members/:userId', removeGroupMember);
router.patch('/:groupId/members/:userId/role', updateMemberRole);
router.post('/:groupId/leave', leaveGroup);

module.exports = router;
