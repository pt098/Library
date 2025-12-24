import { createClient } from 'redis';

class RedisService {
  constructor() {
    this.client = null;
    this.publisher = null;
    this.subscriber = null;
  }

  async connect() {
    // Main client for cache and queue
    this.client = createClient({
      url: process.env.REDIS_URL || 'redis://localhost:6379'
    });
    
    // Separate clients for pub/sub
    this.publisher = this.client.duplicate();
    this.subscriber = this.client.duplicate();

    await Promise.all([
      this.client.connect(),
      this.publisher.connect(),
      this.subscriber.connect()
    ]);

    console.log('Redis connected');
  }

  // CACHE: Get/Set with TTL
  async get(key) {
    const val = await this.client.get(key);
    return val ? JSON.parse(val) : null;
  }

  async set(key, value, ttl = 3600) {
    await this.client.setEx(key, ttl, JSON.stringify(value));
  }

  async del(key) {
    await this.client.del(key);
  }

  // Invalidate cache pattern
  async invalidatePattern(pattern) {
    const keys = await this.client.keys(pattern);
    if (keys.length) await this.client.del(keys);
  }

  // MESSAGE QUEUE: Simple task queue
  async enqueue(queue, task) {
    await this.client.rPush(queue, JSON.stringify(task));
  }

  async dequeue(queue) {
    const task = await this.client.lPop(queue);
    return task ? JSON.parse(task) : null;
  }

  async queueLength(queue) {
    return await this.client.lLen(queue);
  }

  // PUB/SUB: Event broadcasting
  async publish(channel, message) {
    await this.publisher.publish(channel, JSON.stringify(message));
  }

  async subscribe(channel, handler) {
    await this.subscriber.subscribe(channel, (msg) => {
      handler(JSON.parse(msg));
    });
  }

  async disconnect() {
    await Promise.all([
      this.client?.quit(),
      this.publisher?.quit(),
      this.subscriber?.quit()
    ]);
  }
}

export const redis = new RedisService();