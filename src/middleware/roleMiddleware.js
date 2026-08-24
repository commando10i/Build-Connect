/**
 * Role-Based Access Control (RBAC) Middleware
 * Restricts route access based on authenticated user's role.
 */

const ApiResponse = require('../utils/apiResponse');

/**
 * Higher-order middleware to authorize specific user roles
 * @param  {...string} allowedRoles - e.g. 'ADMIN', 'WORKER', 'CUSTOMER', 'EMPLOYER'
 */
const authorizeRoles = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user) {
      return ApiResponse.error(res, 'Authentication required before authorization check', 'UNAUTHORIZED', 401);
    }

    if (!allowedRoles.includes(req.user.role)) {
      return ApiResponse.error(
        res,
        'You do not have permission to access this resource',
        'FORBIDDEN',
        403
      );
    }

    next();
  };
};

module.exports = authorizeRoles;
