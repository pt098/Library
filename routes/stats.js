// routes/stats.js
import { Router } from 'express';
import { redis } from '../src/redis.js';
import { Book, Member, Loan } from '../src/model.js';

const r = Router();

r.get('/', async (req, res, next) => {
  try {
    // Check cache first
    let stats = await redis.get('library:stats');
    
    if (!stats) {
      // Generate fresh stats
      const [totalBooks, totalMembers, totalLoans, activeLoans] = await Promise.all([
        Book.countDocuments(),
        Member.countDocuments(),
        Loan.countDocuments(),
        Loan.countDocuments({ returnedAt: null })
      ]);

      stats = {
        totalBooks,
        totalMembers,
        totalLoans,
        activeLoans,
        timestamp: new Date()
      };

      await redis.set('library:stats', stats, 300); // 5min cache
    }

    res.json(stats);
  } catch (e) { next(e); }
});

// Get queue status
r.get('/queue', async (req, res, next) => {
  try {
    const queueLength = await redis.queueLength('library:tasks');
    res.json({ queueLength, queue: 'library:tasks' });
  } catch (e) { next(e); }
});

export default r;