import { redis } from './redis.js';
import { Loan } from './model.js';

const QUEUE_NAME = 'library:tasks';

// Task handlers
const handlers = {
  // Send overdue notifications
  async checkOverdueLoans() {
    const now = new Date();
    const overdue = await Loan.find({
      returnedAt: null,
      dueAt: { $lt: now }
    }).populate('book member');

    console.log(`Found ${overdue.length} overdue loans`);
    
    // Publish event for each overdue loan
    for (const loan of overdue) {
      await redis.publish('loan:overdue', {
        loanId: loan._id,
        bookTitle: loan.book.title,
        memberEmail: loan.member.email,
        daysOverdue: Math.ceil((now - loan.dueAt) / (1000 * 60 * 60 * 24))
      });
    }
  },

  // Generate daily statistics
  async generateStats() {
    const [totalLoans, activeLoans] = await Promise.all([
      Loan.countDocuments(),
      Loan.countDocuments({ returnedAt: null })
    ]);

    const stats = {
      totalLoans,
      activeLoans,
      timestamp: new Date()
    };

    await redis.set('library:stats', stats, 86400); // 24hr cache
    await redis.publish('stats:updated', stats);
    console.log('Stats generated:', stats);
  },

  // Clean old cache entries
  async cleanCache() {
    await redis.invalidatePattern('cache:*');
    console.log('Cache cleaned');
  }
};

export function startWorker() {
  console.log('Worker started');

  // Process tasks from queue every 2 seconds
  setInterval(async () => {
    try {
      const task = await redis.dequeue(QUEUE_NAME);
      if (task && handlers[task.type]) {
        console.log(`Processing: ${task.type}`);
        await handlers[task.type](task.data);
      }
    } catch (err) {
      console.error('Worker error:', err);
    }
  }, 2000);

  // Schedule periodic tasks
  setInterval(() => {
    redis.enqueue(QUEUE_NAME, { type: 'checkOverdueLoans' });
  }, 60000); // Every minute

  setInterval(() => {
    redis.enqueue(QUEUE_NAME, { type: 'generateStats' });
  }, 300000); // Every 5 minutes
}