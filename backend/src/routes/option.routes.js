const express = require('express');
const optionController = require('../controllers/option.controller');
const {
  authenticate,
  optionalAuthenticate,
  authorize,
} = require('../middlewares/auth.middleware');

const router = express.Router();

router.get('/', optionalAuthenticate, optionController.listOptions);
router.post('/', authenticate, authorize('ADMIN'), optionController.createOption);
router.patch('/:id', authenticate, authorize('ADMIN'), optionController.updateOption);

module.exports = router;
