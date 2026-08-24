/**
 * Authentication Service
 * Implements business logic for registration, credential verification, and user retrieval.
 */

const bcrypt = require('bcrypt');
const { prisma } = require('../config/database');
const env = require('../config/env');
const JwtUtils = require('../utils/jwt');
const AppError = require('../utils/appError');

class AuthService {
  /**
   * Register a new user
   * @param {object} userData - { name, email, phone, password, role }
   */
  static async registerUser({ name, email, phone, password, role }) {
    const normalizedEmail = email.toLowerCase().trim();
    const formattedPhone = phone ? phone.trim() : null;
    const userRole = role.toUpperCase();

    // Prevent public registration as ADMIN
    if (userRole === 'ADMIN') {
      throw new AppError('Public registration as ADMIN is not allowed', 400);
    }

    // Check for existing user with duplicate email
    const existingEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (existingEmail) {
      throw new AppError('An account with this email already exists', 409);
    }

    // Check for existing user with duplicate phone
    if (formattedPhone) {
      const existingPhone = await prisma.user.findUnique({
        where: { phone: formattedPhone },
      });

      if (existingPhone) {
        throw new AppError('An account with this phone number already exists', 409);
      }
    }

    // Hash password with bcrypt
    const saltRounds = env.BCRYPT_SALT_ROUNDS || 10;
    const passwordHash = await bcrypt.hash(password, saltRounds);

    // Create user in PostgreSQL
    const createdUser = await prisma.user.create({
      data: {
        name: name.trim(),
        email: normalizedEmail,
        phone: formattedPhone,
        passwordHash,
        role: userRole,
        accountStatus: 'ACTIVE',
      },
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

    // Generate JWT token
    const token = JwtUtils.generateToken({
      userId: createdUser.id,
      role: createdUser.role,
    });

    return {
      user: createdUser,
      token,
    };
  }

  /**
   * Authenticate an existing user
   * @param {object} credentials - { email, password }
   */
  static async loginUser({ email, password }) {
    const normalizedEmail = email.toLowerCase().trim();

    // Look up user by email including passwordHash for comparison
    const user = await prisma.user.findUnique({
      where: { email: normalizedEmail },
    });

    if (!user) {
      throw new AppError('Invalid email or password', 401);
    }

    // Verify password hash
    const isPasswordValid = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordValid) {
      throw new AppError('Invalid email or password', 401);
    }

    // Check account status
    if (user.accountStatus === 'SUSPENDED') {
      throw new AppError('Your account has been suspended. Please contact support.', 403);
    }

    // Generate JWT token
    const token = JwtUtils.generateToken({
      userId: user.id,
      role: user.role,
    });

    // Return safe user object (explicitly excluding passwordHash)
    const sanitizedUser = {
      id: user.id,
      name: user.name,
      email: user.email,
      phone: user.phone,
      role: user.role,
      accountStatus: user.accountStatus,
      createdAt: user.createdAt,
      updatedAt: user.updatedAt,
    };

    return {
      user: sanitizedUser,
      token,
    };
  }

  /**
   * Fetch user by ID omitting passwordHash
   * @param {string} userId
   */
  static async getUserById(userId) {
    const user = await prisma.user.findUnique({
      where: { id: userId },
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
      throw new AppError('User not found', 404);
    }

    return user;
  }
}

module.exports = AuthService;
