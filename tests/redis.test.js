import { describe, test, expect, beforeEach, jest } from '@jest/globals';

// Mock redis client
const mockClient = {
  get: jest.fn(),
  setEx: jest.fn(),
  del: jest.fn(),
  keys: jest.fn(),
  rPush: jest.fn(),
  lPop: jest.fn(),
  lLen: jest.fn(),
  connect: jest.fn().mockResolvedValue(undefined),
  quit: jest.fn().mockResolvedValue(undefined),
  duplicate: jest.fn().mockReturnThis()
};

const mockPublisher = {
  publish: jest.fn().mockResolvedValue(1),
  connect: jest.fn().mockResolvedValue(undefined),
  quit: jest.fn().mockResolvedValue(undefined)
};

const mockSubscriber = {
  subscribe: jest.fn().mockResolvedValue(undefined),
  connect: jest.fn().mockResolvedValue(undefined),
  quit: jest.fn().mockResolvedValue(undefined)
};

jest.unstable_mockModule('redis', () => ({
  createClient: jest.fn(() => {
    const client = { ...mockClient };
    client.duplicate = jest.fn()
      .mockReturnValueOnce(mockPublisher)
      .mockReturnValueOnce(mockSubscriber);
    return client;
  })
}));

// Import the singleton (service itself is exported, class is not)
const { redis } = await import('../src/redis.js');

describe('Redis Service', () => {

  beforeEach(async () => {
    jest.clearAllMocks();
    // reset internal clients to new mocks each time
    await redis.disconnect();
    redis.client = null;
    redis.publisher = null;
    redis.subscriber = null;
  });

  describe('Connection', () => {
    test('should connect to Redis', async () => {
      await redis.connect();

      expect(mockClient.connect).toHaveBeenCalled();
      expect(mockPublisher.connect).toHaveBeenCalled();
      expect(mockSubscriber.connect).toHaveBeenCalled();
    });

    test('should disconnect from Redis', async () => {
      await redis.connect();
      await redis.disconnect();

      expect(mockClient.quit).toHaveBeenCalled();
      expect(mockPublisher.quit).toHaveBeenCalled();
      expect(mockSubscriber.quit).toHaveBeenCalled();
    });
  });

  describe('Cache Operations', () => {
    beforeEach(async () => {
      await redis.connect();
    });

    test('should get cached value', async () => {
      const testData = { name: 'Test', value: 123 };
      mockClient.get.mockResolvedValue(JSON.stringify(testData));

      const result = await redis.get('test-key');

      expect(mockClient.get).toHaveBeenCalledWith('test-key');
      expect(result).toEqual(testData);
    });

    test('should return null for missing key', async () => {
      mockClient.get.mockResolvedValue(null);

      const result = await redis.get('missing-key');

      expect(result).toBeNull();
    });

    test('should set cached value with TTL', async () => {
      const testData = { name: 'Test', value: 123 };
      mockClient.setEx.mockResolvedValue('OK');

      await redis.set('test-key', testData, 3600);

      expect(mockClient.setEx).toHaveBeenCalledWith(
        'test-key',
        3600,
        JSON.stringify(testData)
      );
    });

    test('should delete cached value', async () => {
      mockClient.del.mockResolvedValue(1);

      await redis.del('test-key');

      expect(mockClient.del).toHaveBeenCalledWith('test-key');
    });

    test('should invalidate cache by pattern', async () => {
      mockClient.keys.mockResolvedValue(['cache:books', 'cache:members']);
      mockClient.del.mockResolvedValue(2);

      await redis.invalidatePattern('cache:*');

      expect(mockClient.keys).toHaveBeenCalledWith('cache:*');
      expect(mockClient.del).toHaveBeenCalledWith(['cache:books', 'cache:members']);
    });

    test('should not delete if no keys match pattern', async () => {
      mockClient.keys.mockResolvedValue([]);

      await redis.invalidatePattern('cache:*');

      expect(mockClient.keys).toHaveBeenCalledWith('cache:*');
      expect(mockClient.del).not.toHaveBeenCalled();
    });
  });

  describe('Queue Operations', () => {
    beforeEach(async () => {
      await redis.connect();
    });

    test('should enqueue a task', async () => {
      const task = { type: 'sendEmail', data: { email: 'test@example.com' } };
      mockClient.rPush.mockResolvedValue(1);

      await redis.enqueue('tasks', task);

      expect(mockClient.rPush).toHaveBeenCalledWith('tasks', JSON.stringify(task));
    });

    test('should dequeue a task', async () => {
      const task = { type: 'sendEmail', data: { email: 'test@example.com' } };
      mockClient.lPop.mockResolvedValue(JSON.stringify(task));

      const result = await redis.dequeue('tasks');

      expect(mockClient.lPop).toHaveBeenCalledWith('tasks');
      expect(result).toEqual(task);
    });

    test('should return null when queue is empty', async () => {
      mockClient.lPop.mockResolvedValue(null);

      const result = await redis.dequeue('tasks');

      expect(result).toBeNull();
    });

    test('should get queue length', async () => {
      mockClient.lLen.mockResolvedValue(5);

      const length = await redis.queueLength('tasks');

      expect(mockClient.lLen).toHaveBeenCalledWith('tasks');
      expect(length).toBe(5);
    });
  });

  describe('Pub/Sub Operations', () => {
    beforeEach(async () => {
      await redis.connect();
    });

    test('should publish message to channel', async () => {
      const message = { event: 'book:created', bookId: '123' };
      mockPublisher.publish.mockResolvedValue(1);

      await redis.publish('book-events', message);

      expect(mockPublisher.publish).toHaveBeenCalledWith(
        'book-events',
        JSON.stringify(message)
      );
    });

    test('should subscribe to channel with handler', async () => {
      const handler = jest.fn();
      mockSubscriber.subscribe.mockResolvedValue(undefined);

      await redis.subscribe('book-events', handler);

      expect(mockSubscriber.subscribe).toHaveBeenCalledWith(
        'book-events',
        expect.any(Function)
      );
    });

    test('should parse message in subscription handler', async () => {
      const handler = jest.fn();
      const message = { event: 'book:created', bookId: '123' };
      
      mockSubscriber.subscribe.mockImplementation((channel, callback) => {
        callback(JSON.stringify(message));
        return Promise.resolve();
      });

      await redis.subscribe('book-events', handler);

      expect(handler).toHaveBeenCalledWith(message);
    });
  });
});