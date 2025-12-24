import express from 'express';
import mongoose from 'mongoose';
import path from 'path';
import { fileURLToPath } from 'url';
import routes from './routes/index.js';
import { notFound, errorHandler } from './src/utils.js';
import { redis } from './src/redis.js';
import { startWorker } from './src/worker.js';

const PORT = process.env.PORT || 3000; 
const MONGODB_URI = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/librarydb'; 

const app = express();
app.use(express.json());
app.use(express.static('public'));

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

app.get('/', (req, res) => res.redirect('/login'));
app.get('/app', (req, res) => res.render('dashboard'));
app.get('/login', (req, res) => res.render('login'));
app.get('/signup', (req, res) => res.render('signup'));
app.use('/api', routes);
app.use(notFound);
app.use(errorHandler);

(async () => {
  try {
    mongoose.set('strictQuery', true);
    await mongoose.connect(MONGODB_URI);
    console.log('MongoDB connected');
    
    await redis.connect();
    
    // Start background worker
    startWorker();
    
    app.listen(PORT, '0.0.0.0', () => console.log(`Server running on port ${PORT}`));
  } catch (err) {
    console.error('Startup error:', err);
    process.exit(1);
  }
})();

// Graceful shutdown
process.on('SIGTERM', async () => {
  await redis.disconnect();
  await mongoose.disconnect();
  process.exit(0);
});