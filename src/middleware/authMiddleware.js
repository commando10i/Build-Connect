/**
 * Authentication Middleware
 * Validates incoming JWT Bearer token and attaches authenticated user to req.user.
 */

const { prisma } = require('../config/database');
const JwtUtils = require('../utils/jwt');
const ApiResponse = require('../utils/apiResponse');

const authenticateUser = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;

    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return ApiResponse.error(res, 'Authentication required. Please provide a valid Bearer token.', 'UNAUTHORIZED', 401);
    }

    const token = authHeader.split(' ')[1];
    if (!token || token.trim() === '') {
      return ApiResponse.error(res, 'Authentication token missing.', 'UNAUTHORIZED', 401);
    }

    // Verify token using JWT utility
    let decoded;
    try {
      decoded = JwtUtils.verifyToken(token);
    } catch (jwtErr) {
      return ApiResponse.error(res, jwtErr.message || 'Invalid or expired authentication token', 'UNAUTHORIZED', 401);
    }

    if (!decoded || !decoded.userId) {
      return ApiResponse.error(res, 'Invalid token payload', 'UNAUTHORIZED', 401);
    }

    // Fetch active user from database without sensitive fields
    const user = await prisma.user.findUnique({
      where: { id: decoded.userId },
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        role: true,
        accountStatus: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    if (!user) {
      return ApiResponse.error(res, 'User account no longer exists', 'UNAUTHORIZED', 401);
    }

    // Reject suspended accounts
    if (user.accountStatus === 'SUSPENDED') {
      return ApiResponse.error(res, 'Your account has been suspended. Please contact support.', 'FORBIDDEN', 403);
    }

    // Attach user to request
    req.user = user;
    next();
  } catch (error) {
    return ApiResponse.error(res, 'Authentication error occurred', error.message, 500);
  }
};

module.exports = authenticateUser;
