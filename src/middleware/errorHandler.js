/**
 * Centralized Error Handling Middleware
 * Handles AppError, Prisma errors, validation errors, and unhandled exceptions.
 */

const env = require('../config/env');
const ApiResponse = require('../utils/apiResponse');

const errorHandler = (err, req, res, next) => {
  let statusCode = err.statusCode || 500;
  let message = err.message || 'Internal Server Error';
  let errorDetails = err.details || null;

  // Handle JSON parsing syntax errors
  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    statusCode = 400;
    message = 'Malformed JSON in request body';
    errorDetails = err.message;
  }

  // Handle Prisma Database Errors
  if (err.code) {
    switch (err.code) {
      case 'P2002': {
        statusCode = 409;
        const target = err.meta?.target ? ` (${err.meta.target.join(', ')})` : '';
        message = `A record with this field already exists${target}`;
        errorDetails = 'Unique constraint violation';
        break;
      }
      case 'P2025': {
        statusCode = 404;
        message = err.meta?.cause || 'Requested record was not found';
        errorDetails = 'Record not found';
        break;
      }
      case 'P2003': {
        statusCode = 400;
        message = 'Invalid reference: Related record does not exist';
        errorDetails = 'Foreign key constraint violation';
        break;
      }
      default:
        // Other Prisma errors
        if (err.name === 'PrismaClientInitializationError') {
          statusCode = 503;
          message = 'Database connection error. Please ensure database is running.';
          errorDetails = 'Database unavailable';
        }
        break;
    }
  }

  // Log error for developers in non-production environments
  if (env.isDevelopment) {
    console.error(`[Error] ${req.method} ${req.originalUrl}:`, {
      message: err.message,
      stack: err.stack,
      details: errorDetails,
    });
  }

  // In production, do not expose raw 500 error messages to clients
  if (env.isProduction && statusCode === 500) {
    message = 'An unexpected error occurred. Please try again later.';
    errorDetails = null;
  }

  return ApiResponse.error(res, message, errorDetails || (env.isDevelopment ? err.message : undefined), statusCode);
};

module.exports = errorHandler;
