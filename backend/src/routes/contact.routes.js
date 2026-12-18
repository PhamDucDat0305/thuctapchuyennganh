const express = require('express');
const asyncHandler = require('../utils/asyncHandler');
const rateLimit = require('../middleware/rateLimit');
const controller = require('../controllers/contact.controller');

const router = express.Router();
const limitContact = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 5,
  message: 'Bạn gửi liên hệ quá nhiều lần. Vui lòng thử lại sau.',
});

router.post('/', limitContact, asyncHandler(controller.submit));

module.exports = router;
