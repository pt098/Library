# Docker Setup for Library Management System

This guide explains how to run the Library Management System using Docker.

## Prerequisites

- Docker (version 20.10 or higher)
- Docker Compose (version 2.0 or higher)

## Quick Start

1. **Clone the repository** (if you haven't already)
   ```bash
   git clone <your-repo-url>
   cd Library-Management-main
   ```

2. **Build and start all services**
   ```bash
   docker-compose up -d
   ```

   This will:
   - Build the Node.js application
   - Start MongoDB database
   - Start Redis cache
   - Start the application server

3. **Access the application**
   - Open your browser and go to: `http://localhost:3000`
   - The application will be available on port 3000

## Environment Variables

You can customize the configuration using environment variables. Create a `.env` file in the root directory:

```env
# Application
PORT=3000
NODE_ENV=production

# MongoDB
MONGODB_URI=mongodb://mongodb:27017/librarydb

# Redis
REDIS_URL=redis://redis:6379

# JWT Secret (IMPORTANT: Change this in production!)
JWT_SECRET=your-secret-key-here
```

## Docker Commands

### Start services
```bash
docker-compose up -d
```

### Stop services
```bash
docker-compose down
```

### Stop and remove volumes (WARNING: This deletes all data)
```bash
docker-compose down -v
```

### View logs
```bash
# All services
docker-compose logs -f

# Specific service
docker-compose logs -f app
docker-compose logs -f mongodb
docker-compose logs -f redis
```

### Rebuild the application
```bash
docker-compose build app
docker-compose up -d
```

### Access MongoDB shell
```bash
docker exec -it library-mongodb mongosh librarydb
```

### Access Redis CLI
```bash
docker exec -it library-redis redis-cli
```

### Check service status
```bash
docker-compose ps
```

## Services

- **app**: Node.js application (port 3000)
- **mongodb**: MongoDB database (port 27017)
- **redis**: Redis cache (port 6379)

## Data Persistence

Data is persisted using Docker volumes:
- `mongodb_data`: MongoDB database files
- `redis_data`: Redis persistence files

To backup data:
```bash
# Backup MongoDB
docker exec library-mongodb mongodump --out /data/backup

# Backup Redis
docker exec library-redis redis-cli SAVE
```

## Troubleshooting

### Port already in use
If port 3000, 27017, or 6379 is already in use, you can change them in `docker-compose.yml`:
```yaml
ports:
  - "3001:3000"  # Change host port
```

### Application won't start
Check the logs:
```bash
docker-compose logs app
```

### Database connection issues
Ensure MongoDB is healthy:
```bash
docker-compose ps
```

Wait for services to be healthy before the app starts (health checks are configured).

### Reset everything
```bash
docker-compose down -v
docker-compose up -d
```

## Production Deployment

For production, consider:

1. **Change JWT_SECRET** in environment variables
2. **Use external MongoDB/Redis** if needed
3. **Set up reverse proxy** (nginx) for SSL/TLS
4. **Configure resource limits** in docker-compose.yml
5. **Set up monitoring** and logging
6. **Use Docker secrets** for sensitive data

## Development

For development with hot-reload, you can override the command:
```yaml
# In docker-compose.yml, modify app service:
command: npm run dev
```

Or use volumes to mount your code:
```yaml
volumes:
  - .:/app
  - /app/node_modules
```

