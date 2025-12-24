import { Router } from 'express';
import { Loan, Book } from '../src/model.js';
import { validate, schemas, requireAuth } from '../src/utils.js';
import { redis } from '../src/redis.js';

const r = Router();

r.post('/borrow', requireAuth, validate(schemas.borrow), async (req, res, next) => {
  try {
    const { bookId, memberId, days } = req.body;
    const book = await Book.findById(bookId);
    if (!book || book.copies < 1) throw new Error('Book unavailable');
    
    book.copies -= 1;
    await book.save();
    
    const dueAt = new Date(Date.now() + days * 24 * 60 * 60 * 1000);
    const loan = await Loan.create({ book: bookId, member: memberId, dueAt });
    
    // Invalidate caches
    await redis.del('cache:books');
    await redis.del('cache:loans');
    
    // Publish event
    await redis.publish('loan:borrowed', {
      loanId: loan._id,
      bookId,
      memberId,
      dueAt
    });
    
    // Queue notification task
    await redis.enqueue('library:tasks', {
      type: 'sendBorrowConfirmation',
      data: { loanId: loan._id }
    });
    
    res.status(201).json(loan);
  } catch (e) { next(e); }
});

r.post('/:id/return', requireAuth, async (req, res, next) => {
  try {
    const loan = await Loan.findById(req.params.id).populate('book');
    if (!loan) return next(Object.assign(new Error('Loan not found'), { status: 404 }));
    if (loan.returnedAt) return next(Object.assign(new Error('Already returned'), { status: 400 }));

    loan.returnedAt = new Date();
    await loan.save();

    if (loan.book) {
      loan.book.copies = (loan.book.copies || 0) + 1;
      await loan.book.save();
    }

    // Invalidate caches
    await redis.del('cache:books');
    await redis.del('cache:loans');
    
    // Publish event
    await redis.publish('loan:returned', { loanId: loan._id });

    res.json(loan);
  } catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try {
    // Try cache
    let loans = await redis.get('cache:loans');
    
    if (!loans) {
      loans = await Loan.find().populate('book').populate('member');
      await redis.set('cache:loans', loans, 180); // 3min cache
    }
    
    res.json(loans);
  } catch (e) { next(e); }
});

export default r;