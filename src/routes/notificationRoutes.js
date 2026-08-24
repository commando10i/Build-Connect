/**
 * Notification Routes
 * Defines API endpoints for retrieving and managing user notifications.
 */

const express = require('express');
const NotificationController = require('../controllers/notificationController');
const authenticateUser = require('../middleware/authMiddleware');

const router = express.Router();

// All notification routes require authentication
router.use(authenticateUser);

// Get user notifications
router.get('/', NotificationController.getNotifications);

// Mark all notifications as read
router.patch('/read-all', NotificationController.markAllAsRead);

// Mark single notification as read
router.patch('/:id/read', NotificationController.markAsRead);

module.exports = router;
