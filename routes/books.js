import { Router } from 'express';
import { Book } from '../src/model.js';
import { validate, schemas, requireAuth } from '../src/utils.js';
import { redis } from '../src/redis.js';

const r = Router();

r.post('/', requireAuth, validate(schemas.book), async (req, res, next) => {
  try {
    const b = await Book.create(req.body);
    
    // Invalidate books cache
    await redis.del('cache:books');
    
    // Publish event
    await redis.publish('book:created', { bookId: b._id, title: b.title });
    
    res.status(201).json(b);
  } catch (e) { next(e); }
});

r.get('/', async (req, res, next) => {
  try {
    // Try cache first
    let books = await redis.get('cache:books');
    
    if (!books) {
      console.log('Cache miss - fetching from DB');
      books = await Book.find();
      await redis.set('cache:books', books, 300); // 5min cache
    } else {
      console.log('Cache hit!');
    }
    
    res.json(books);
  } catch (e) { next(e); }
});

r.patch('/:id', requireAuth, validate(schemas.bookUpdate), async (req, res, next) => {
  try {
    const b = await Book.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!b) throw Object.assign(new Error('Book not found'), { status: 404 });
    await redis.del('cache:books');
    await redis.publish('book:updated', { bookId: b._id });
    res.json(b);
  } catch (e) { next(e); }
});

r.delete('/:id', requireAuth, async (req, res, next) => {
  try {
    await Book.findByIdAndDelete(req.params.id);
    await redis.del('cache:books');
    await redis.publish('book:deleted', { bookId: req.params.id });
    res.status(204).end();
  } catch (e) { next(e); }
});

export default r;