import { describe, test, expect, beforeAll, afterAll, beforeEach } from '@jest/globals';
import { Book, Member, Loan } from '../src/model.js';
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

describe('Book Model', () => {
  test('should create a book successfully', async () => {
    const bookData = {
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: 5,
      isbn: '978-3-16-148410-0'
    };

    const book = await Book.create(bookData);

    expect(book.title).toBe(bookData.title);
    expect(book.author).toBe(bookData.author);
    expect(book.price).toBe(bookData.price);
    expect(book.copies).toBe(bookData.copies);
    expect(book.isbn).toBe(bookData.isbn);
    expect(book.createdAt).toBeDefined();
  });

  test('should fail without required fields', async () => {
    const bookData = {
      title: 'Test Book'
      // Missing required fields
    };

    await expect(Book.create(bookData)).rejects.toThrow();
  });

  test('should allow books without ISBN', async () => {
    const bookData = {
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: 3
    };

    const book = await Book.create(bookData);
    expect(book.isbn).toBeUndefined();
  });

  test('should enforce unique ISBN when provided', async () => {
    // Ensure indexes are created (MongoDB doesn't allow mixing sparse and partialFilterExpression)
    await Book.collection.createIndex({ isbn: 1 }, { 
      unique: true, 
      partialFilterExpression: { 
        isbn: { $exists: true, $type: 'string', $gt: '' } 
      } 
    });
    
    const bookData = {
      title: 'Test Book 1',
      author: 'Test Author',
      price: 19.99,
      copies: 3,
      isbn: '978-3-16-148410-0'
    };

    await Book.create(bookData);

    const duplicateData = {
      title: 'Test Book 2',
      author: 'Another Author',
      price: 29.99,
      copies: 2,
      isbn: '978-3-16-148410-0' // Same ISBN
    };

    await expect(Book.create(duplicateData)).rejects.toThrow();
  });

  test('should trim whitespace from fields', async () => {
    const bookData = {
      title: '  Test Book  ',
      author: '  Test Author  ',
      price: 19.99,
      copies: 3
    };

    const book = await Book.create(bookData);
    expect(book.title).toBe('Test Book');
    expect(book.author).toBe('Test Author');
  });

  test('should set default copies to 1', async () => {
    const bookData = {
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99
    };

    const book = await Book.create(bookData);
    expect(book.copies).toBe(1);
  });

  test('should not allow negative copies', async () => {
    const bookData = {
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: -5
    };

    await expect(Book.create(bookData)).rejects.toThrow();
  });

  test('should not allow negative price', async () => {
    const bookData = {
      title: 'Test Book',
      author: 'Test Author',
      price: -19.99,
      copies: 3
    };

    await expect(Book.create(bookData)).rejects.toThrow();
  });
});

describe('Member Model', () => {
  test('should create a member successfully', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'john@example.com',
      phone: '1234567890'
    };

    const member = await Member.create(memberData);

    expect(member.name).toBe(memberData.name);
    expect(member.email).toBe(memberData.email.toLowerCase());
    expect(member.phone).toBe(memberData.phone);
    expect(member.createdAt).toBeDefined();
  });

  test('should fail without required fields', async () => {
    const memberData = {
      name: 'John Doe'
      // Missing email
    };

    await expect(Member.create(memberData)).rejects.toThrow();
  });

  test('should enforce unique email', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'john@example.com'
    };

    await Member.create(memberData);

    const duplicateData = {
      name: 'Jane Doe',
      email: 'john@example.com' // Same email
    };

    await expect(Member.create(duplicateData)).rejects.toThrow();
  });

  test('should convert email to lowercase', async () => {
    const memberData = {
      name: 'John Doe',
      email: 'JOHN@EXAMPLE.COM'
    };

    const member = await Member.create(memberData);
    expect(member.email).toBe('john@example.com');
  });

  test('should trim whitespace from fields', async () => {
    const memberData = {
      name: '  John Doe  ',
      email: '  john@example.com  '
    };

    const member = await Member.create(memberData);
    expect(member.name).toBe('John Doe');
    expect(member.email).toBe('john@example.com');
  });
});

describe('Loan Model', () => {
  let book;
  let member;

  beforeEach(async () => {
    book = await Book.create({
      title: 'Test Book',
      author: 'Test Author',
      price: 19.99,
      copies: 5
    });

    member = await Member.create({
      name: 'John Doe',
      email: 'john@example.com'
    });
  });

  test('should create a loan successfully', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const loanData = {
      book: book._id,
      member: member._id,
      dueAt: dueDate
    };

    const loan = await Loan.create(loanData);

    expect(loan.book.toString()).toBe(book._id.toString());
    expect(loan.member.toString()).toBe(member._id.toString());
    expect(loan.borrowedAt).toBeDefined();
    expect(loan.dueAt).toBeDefined();
    expect(loan.returnedAt).toBeUndefined();
  });

  test('should fail without required fields', async () => {
    const loanData = {
      book: book._id
      // Missing member and dueAt
    };

    await expect(Loan.create(loanData)).rejects.toThrow();
  });

  test('should set borrowedAt to current date by default', async () => {
    const beforeCreation = new Date();
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    const loan = await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate
    });

    const afterCreation = new Date();

    expect(loan.borrowedAt.getTime()).toBeGreaterThanOrEqual(beforeCreation.getTime());
    expect(loan.borrowedAt.getTime()).toBeLessThanOrEqual(afterCreation.getTime());
  });

  test('should populate book and member references', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    
    const loan = await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate
    });

    const populatedLoan = await Loan.findById(loan._id)
      .populate('book')
      .populate('member');

    expect(populatedLoan.book.title).toBe('Test Book');
    expect(populatedLoan.member.name).toBe('John Doe');
  });

  test('should allow setting returnedAt date', async () => {
    const dueDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const returnDate = new Date();
    
    const loan = await Loan.create({
      book: book._id,
      member: member._id,
      dueAt: dueDate,
      returnedAt: returnDate
    });

    expect(loan.returnedAt).toBeDefined();
    expect(loan.returnedAt.getTime()).toBe(returnDate.getTime());
  });
});