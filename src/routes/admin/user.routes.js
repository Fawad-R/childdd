
// routes/admin/staff.routes.js
const express = require('express');
const router = express.Router();
const userController = require('../../controllers/admin/user.controller');

router.post('/',   userController.createUser);
router.get('/',   userController.getUsers);
router.get('/:id',   userController.getUserById);
router.put('/:id',   userController.updateUser);
router.patch('/:id/status',   userController.changeStatus);
router.patch('/:id/approval',   userController.approveAdmin);
router.delete('/:id',   userController.deleteUser);


module.exports = router;
