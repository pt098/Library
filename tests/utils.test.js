import * as jestGlobals from '@jest/globals';
const { describe, test, expect, beforeAll, afterAll, beforeEach, jest } = jestGlobals;
import jwt from 'jsonwebtoken';
import { validate, schemas, signToken, requireAuth, notFound, errorHandler } from '../src/utils.js';
import { Member } from '../src/model.js';
import { setupTestDB, teardownTestDB, clearTestDB } from './setup.js';

beforeAll(async () => {
  await setupTestDB();
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
});

describe('Validation Middleware', () => {
  test('should validate correct book data', () => {
    const validData = {
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: 5
    };

    const { error, value } = schemas.book.validate(validData);
    expect(error).toBeUndefined();
    expect(value).toMatchObject(validData);
  });

  test('should reject invalid book data', () => {
    const invalidData = {
      title: 'Test Book',
      price: 'not a number' // Invalid price
    };

    const { error } = schemas.book.validate(invalidData);
    expect(error).toBeDefined();
  });

  test('should validate correct member data', () => {
    const validData = {
      name: 'John Doe',
      email: 'john@example.com'
    };

    const { error, value } = schemas.member.validate(validData);
    expect(error).toBeUndefined();
    expect(value).toMatchObject(validData);
  });

  test('should reject invalid email', () => {
    const invalidData = {
      name: 'John Doe',
      email: 'not-an-email'
    };

    const { error } = schemas.member.validate(invalidData);
    expect(error).toBeDefined();
  });

  test('should validate correct borrow data', () => {
    const validData = {
      bookId: '507f1f77bcf86cd799439011',
      memberId: '507f1f77bcf86cd799439012',
      days: 14
    };

    const { error, value } = schemas.borrow.validate(validData);
    expect(error).toBeUndefined();
    expect(value).toMatchObject(validData);
  });

  test('should reject invalid days range', () => {
    const invalidData = {
      bookId: '507f1f77bcf86cd799439011',
      memberId: '507f1f77bcf86cd799439012',
      days: 50 // Too many days
    };

    const { error } = schemas.borrow.validate(invalidData);
    expect(error).toBeDefined();
  });

  test('should set default days to 7', () => {
    const data = {
      bookId: '507f1f77bcf86cd799439011',
      memberId: '507f1f77bcf86cd799439012'
    };

    const { error, value } = schemas.borrow.validate(data);
    expect(error).toBeUndefined();
    expect(value.days).toBe(7);
  });

  test('should validate correct login data', () => {
    const validData = {
      email: 'john@example.com',
      password: 'password123'
    };

    const { error, value } = schemas.login.validate(validData);
    expect(error).toBeUndefined();
    expect(value).toMatchObject(validData);
  });

  test('should validate correct register data', () => {
    const validData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    };

    const { error, value } = schemas.register.validate(validData);
    expect(error).toBeUndefined();
    expect(value).toMatchObject(validData);
  });

  test('should reject short password', () => {
    const invalidData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: '123' // Too short
    };

    const { error } = schemas.register.validate(invalidData);
    expect(error).toBeDefined();
  });

  test('validate middleware should call next on valid data', () => {
    const req = { body: { title: 'Test', author: 'Author', price: 10, copies: 1 } };
    const res = {};
    const next = jest.fn();

    const middleware = validate(schemas.book);
    middleware(req, res, next);

    expect(next).toHaveBeenCalledWith();
  });

  test('validate middleware should call next with error on invalid data', () => {
    const req = { body: { title: 'Test' } }; // Missing required fields
    const res = {};
    const next = jest.fn();

    const middleware = validate(schemas.book);
    middleware(req, res, next);

    expect(next).toHaveBeenCalledWith(expect.any(Error));
  });
});

describe('JWT Token Functions', () => {
  test('should sign a token with payload', () => {
    const payload = { sub: '123', email: 'test@example.com' };
    const token = signToken(payload);

    expect(token).toBeDefined();
    expect(typeof token).toBe('string');
    
    const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
    const decoded = jwt.verify(token, JWT_SECRET);
    expect(decoded.sub).toBe(payload.sub);
    expect(decoded.email).toBe(payload.email);
  });

  test('signed token should expire in 1 day', () => {
    const payload = { sub: '123', email: 'test@example.com' };
    const token = signToken(payload);

    const JWT_SECRET = process.env.JWT_SECRET || 'dev-secret-change-me';
    const decoded = jwt.verify(token, JWT_SECRET);
    
    const now = Math.floor(Date.now() / 1000);
    const expectedExpiry = now + 86400; // 1 day in seconds
    
    expect(decoded.exp).toBeGreaterThan(now);
    expect(decoded.exp).toBeLessThanOrEqual(expectedExpiry + 5); // Allow 5 seconds tolerance
  });
});

describe('Auth Middleware', () => {
  let member;
  let validToken;

  beforeEach(async () => {
    member = await Member.create({
      name: 'John Doe',
      email: 'john@example.com'
    });

    validToken = signToken({ sub: member._id.toString(), email: member.email });
  });

  test('should authenticate with valid token', async () => {
    const req = {
      headers: {
        authorization: `Bearer ${validToken}`
      }
    };
    const res = {};
    const next = jest.fn();

    await requireAuth(req, res, next);

    expect(req.user).toBeDefined();
    expect(req.user._id.toString()).toBe(member._id.toString());
    expect(req.user.email).toBe(member.email);
    expect(next).toHaveBeenCalledWith();
  });

  test('should reject request without token', async () => {
    const req = { headers: {} };
    const res = {};
    const next = jest.fn();

    await requireAuth(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Unauthorized',
      status: 401
    }));
  });

  test('should reject request with invalid token', async () => {
    const req = {
      headers: {
        authorization: 'Bearer invalid-token'
      }
    };
    const res = {};
    const next = jest.fn();

    await requireAuth(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Unauthorized',
      status: 401
    }));
  });

  test('should reject request with non-existent user', async () => {
    const fakeToken = signToken({ sub: '507f1f77bcf86cd799439011', email: 'fake@example.com' });
    
    const req = {
      headers: {
        authorization: `Bearer ${fakeToken}`
      }
    };
    const res = {};
    const next = jest.fn();

    await requireAuth(req, res, next);

    expect(req.user).toBeUndefined();
    expect(next).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Unauthorized',
      status: 401
    }));
  });
});

describe('Error Handlers', () => {
  test('notFound should return 404', () => {
    const req = {};
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    notFound(req, res, next);

    expect(res.status).toHaveBeenCalledWith(404);
    expect(res.json).toHaveBeenCalledWith({ message: 'Route not found' });
  });

  test('errorHandler should return error status and message', () => {
    const error = new Error('Test error');
    error.status = 400;

    const req = {};
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      message: 'Test error'
    }));
  });

  test('errorHandler should default to 400 status', () => {
    const error = new Error('Test error');

    const req = {};
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    errorHandler(error, req, res, next);

    expect(res.status).toHaveBeenCalledWith(400);
  });

  test('errorHandler should include stack in development', () => {
    const originalEnv = process.env.NODE_ENV;
    process.env.NODE_ENV = 'development';

    const error = new Error('Test error');
    error.stack = 'Test stack trace';

    const req = {};
    const res = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    const next = jest.fn();

    errorHandler(error, req, res, next);

    expect(res.json).toHaveBeenCalledWith(expect.objectContaining({
      stack: 'Test stack trace'
    }));

    process.env.NODE_ENV = originalEnv;
  });
});