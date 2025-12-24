import { redis } from './redis.js';

export function setupEventListeners() {
  // Listen to loan events
  redis.subscribe('loan:borrowed', (msg) => {
    console.log('Book borrowed:', msg);
  });

  redis.subscribe('loan:returned', (msg) => {
    console.log('Book returned:', msg);
  });

  redis.subscribe('loan:overdue', (msg) => {
    console.log('Overdue loan:', msg);
    // Send reminder email, SMS, etc.
  });

  // Listen to book events
  redis.subscribe('book:created', (msg) => {
    console.log('New book:', msg.title);
  });

  redis.subscribe('book:deleted', (msg) => {
    console.log('Book deleted:', msg.bookId);
  });

  // Listen to stats updates
  redis.subscribe('stats:updated', (msg) => {
    console.log('Stats:', msg);
  });

  console.log('Event listeners active');
}