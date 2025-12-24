import { describe, test, expect, beforeAll, afterAll, beforeEach, jest } from '@jest/globals';
import express from 'express';
import request from 'supertest';
import { setupTestDB, teardownTestDB, clearTestDB } from './setup.js';

// Mock Redis
jest.unstable_mockModule('../src/redis.js', () => ({
  redis: {
    get: jest.fn().mockResolvedValue(null),
    set: jest.fn().mockResolvedValue(true),
    del: jest.fn().mockResolvedValue(true),
    publish: jest.fn().mockResolvedValue(true),
    enqueue: jest.fn().mockResolvedValue(true)
  }
}));

// Import modules after mocking redis so routers pick up the mock
const { Book, Member, Loan } = await import('../src/model.js');
const { signToken, errorHandler, notFound } = await import('../src/utils.js');
const { default: booksRouter } = await import('../routes/books.js');
const { default: membersRouter } = await import('../routes/members.js');
const { default: loansRouter } = await import('../routes/loans.js');
const { default: authRouter } = await import('../routes/auth.js');

// Simple in-memory password store since Member schema lacks password field
const passwordStore = new Map();
Member.prototype.checkPassword = async function (password) {
  return passwordStore.get(this._id.toString()) === password;
};

let app;

async function createMemberWithPassword(data) {
  const member = await Member.create(data);
  passwordStore.set(member._id.toString(), data.password);
  return member;
}

beforeAll(async () => {
  await setupTestDB();
  
  // Setup Express app with routes
  app = express();
  app.use(express.json());
  app.use('/api/books', booksRouter);
  app.use('/api/members', membersRouter);
  app.use('/api/loans', loansRouter);
  app.use('/api/auth', authRouter);
  app.use(notFound);
  app.use(errorHandler);
});

afterAll(async () => {
  await teardownTestDB();
});

beforeEach(async () => {
  await clearTestDB();
  passwordStore.clear();
});

describe('Auth Routes', () => {
  test('POST /api/auth/register - should register a new member', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    };

    const response = await request(app)
      .post('/api/auth/register')
      .send(memberData)
      .expect(201);

    expect(response.body).toHaveProperty('_id');
    expect(response.body.name).toBe(memberData.name);
    expect(response.body.email).toBe(memberData.email);
    expect(response.body).not.toHaveProperty('password');
  });

  test('POST /api/auth/register - should reject duplicate email', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    };

    await createMemberWithPassword(memberData);

    const response = await request(app)
      .post('/api/auth/register')
      .send(memberData)
      .expect(400);

    expect(response.body.message).toContain('already registered');
  });

  test('POST /api/auth/login - should login with correct credentials', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    };

    await createMemberWithPassword(memberData);

    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: memberData.email,
        password: memberData.password
      })
      .expect(200);

    expect(response.body).toHaveProperty('token');
    expect(response.body).toHaveProperty('user');
    expect(response.body.user.email).toBe(memberData.email);
  });

  test('POST /api/auth/login - should reject invalid credentials', async () => {
    const response = await request(app)
      .post('/api/auth/login')
      .send({
        email: 'nonexistent@example.com',
        password: 'wrongpassword'
      })
      .expect(401);

    expect(response.body.message).toContain('Invalid credentials');
  });
});

describe('Books Routes', () => {
  let authToken;
  let member;

  beforeEach(async () => {
    member = await createMemberWithPassword({
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    });
    authToken = signToken({ sub: member._id.toString(), email: member.email });
  });

  test('GET /api/books - should get all books', async () => {
    await Book.create([
      { title: 'Book 1', author: 'Author 1', price: 10, copies: 5 },
      { title: 'Book 2', author: 'Author 2', price: 15, copies: 3 }
    ]);

    const response = await request(app)
      .get('/api/books')
      .expect(200);

    expect(response.body).toHaveLength(2);
    const titles = response.body.map(book => book.title);
    expect(titles).toContain('Book 1');
    expect(titles).toContain('Book 2');
  });

  test('POST /api/books - should create a book with auth', async () => {
    const bookData = {
      title: 'New Book',
      author: 'New Author',
      price: 19.99,
      copies: 5
    };

    const response = await request(app)
      .post('/api/books')
      .set('Authorization', `Bearer ${authToken}`)
      .send(bookData)
      .expect(201);

    expect(response.body.title).toBe(bookData.title);
    expect(response.body.author).toBe(bookData.author);
  });

  test('POST /api/books - should reject without auth', async () => {
    const bookData = {
      title: 'New Book',
      author: 'New Author',
      price: 19.99,
      copies: 5
    };

    await request(app)
      .post('/api/books')
      .send(bookData)
      .expect(401);
  });

  test('PATCH /api/books/:id - should update a book', async () => {
    const book = await Book.create({
      title: 'Original Title',
      author: 'Original Author',
      price: 10,
      copies: 5
    });

    const updateData = {
      title: 'Updated Title',
      price: 15
    };

    const response = await request(app)
      .patch(`/api/books/${book._id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .send(updateData)
      .expect(200);

    expect(response.body.title).toBe(updateData.title);
    expect(response.body.price).toBe(updateData.price);
    expect(response.body.author).toBe('Original Author');
  });

  test('DELETE /api/books/:id - should delete a book', async () => {
    const book = await Book.create({
      title: 'Book to Delete',
      author: 'Author',
      price: 10,
      copies: 5
    });

    await request(app)
      .delete(`/api/books/${book._id}`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(204);

    const deletedBook = await Book.findById(book._id);
    expect(deletedBook).toBeNull();
  });
});

describe('Members Routes', () => {
  let authToken;
  let member;

  beforeEach(async () => {
    member = await createMemberWithPassword({
      name: 'John Doe',
      email: 'john@example.com',
      password: 'password123'
    });
    authToken = signToken({ sub: member._id.toString(), email: member.email });
  });

  test('GET /api/members - should get all members', async () => {
    await Member.create({
      name: 'Jane Doe',
      email: 'jane@example.com'
    });

    const response = await request(app)
      .get('/api/members')
      .expect(200);

    expect(response.body.length).toBeGreaterThanOrEqual(2);
  });

  test('POST /api/members - should create a member with auth', async () => {
    const memberData = {
      name: 'New Member',
      email: 'newmember@example.com'
    };

    const response = await request(app)
      .post('/api/members')
      .set('Authorization', `Bearer ${authToken}`)
      .send(memberData)
      .expect(201);

    expect(response.body.name).toBe(memberData.name);
    expect(response.body.email).toBe(memberData.email);
  });

  test('POST /api/members - should reject without auth', async () => {
    const memberData = {
      name: 'New Member',
      email: 'newmember@example.com'
    };

    await request(app)
      .post('/api/members')
      .send(memberData)
      .expect(401);
  });
});

describe('Loans Routes', () => {
  let authToken;
  let member;
  let book;

  beforeEach(async () => {
    member = await Member.create({
      name: 'John Doe',
      email: 'john@example.com'
    });
    authToken = signToken({ sub: member._id.toString(), email: member.email });

    book = await Book.create({
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: 5
    });
  });

  test('GET /api/loans - should get all loans', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate
    });

    const response = await request(app)
      .get('/api/loans')
      .expect(200);

    expect(response.body).toHaveLength(1);
    expect(response.body[0].book.title).toBe(book.title);
  });

  test('POST /api/loans/borrow - should create a loan', async () => {
    const borrowData = {
      bookId: book._id.toString(),
      memberId: member._id.toString(),
      days: 14
    };

    const response = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${authToken}`)
      .send(borrowData)
      .expect(201);

    expect(response.body.book.toString()).toBe(book._id.toString());
    expect(response.body.member.toString()).toBe(member._id.toString());

    // Verify book copies decreased
    const updatedBook = await Book.findById(book._id);
    expect(updatedBook.copies).toBe(4);
  });

  test('POST /api/loans/borrow - should reject if no copies available', async () => {
    book.copies = 0;
    await book.save();

    const borrowData = {
      bookId: book._id.toString(),
      memberId: member._id.toString(),
      days: 14
    };

    const response = await request(app)
      .post('/api/loans/borrow')
      .set('Authorization', `Bearer ${authToken}`)
      .send(borrowData)
      .expect(400);

    expect(response.body.message).toContain('unavailable');
  });

  test('POST /api/loans/:id/return - should return a loan', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const loan = await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate
    });

    book.copies = 4;
    await book.save();

    const response = await request(app)
      .post(`/api/loans/${loan._id}/return`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(200);

    expect(response.body.returnedAt).toBeDefined();

    // Verify book copies increased
    const updatedBook = await Book.findById(book._id);
    expect(updatedBook.copies).toBe(5);
  });

  test('POST /api/loans/:id/return - should reject already returned loan', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const loan = await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate,
      returnedAt: new Date()
    });

    const response = await request(app)
      .post(`/api/loans/${loan._id}/return`)
      .set('Authorization', `Bearer ${authToken}`)
      .expect(400);

    expect(response.body.message).toContain('Already returned');
  });
});