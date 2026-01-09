
// routes/superadmin/daycareApproval.routes.js
const express = require('express');
const router = express.Router();
const approvalController = require('../../controllers/superadmin/daycareApproval.controller');

router.get('/pending', approvalController.getPendingApprovals);
router.get('/:id', approvalController.getApprovalById);
router.post('/:id/approve', approvalController.approveDaycare);
router.post('/:id/reject', approvalController.rejectDaycare);
router.put('/:id/review', approvalController.updateReviewStatus);

module.exports = router;
