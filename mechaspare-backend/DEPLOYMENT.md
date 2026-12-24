# MechaSpare Deployment Guide

> **Out of date.** This describes an older manual setup. Use [DEPLOY.md](../DEPLOY.md).

This guide covers deploying the MechaSpare backend and frontend to production.

## Prerequisites

- Node.js (v16 or higher)
- MongoDB (local or MongoDB Atlas)
- Domain name and SSL certificate
- Server (VPS, AWS, DigitalOcean, etc.)

## Backend Deployment

### 1. Server Setup

```bash
# Update system
sudo apt update && sudo apt upgrade -y

# Install Node.js
curl -fsSL https://deb.nodesource.com/setup_18.x | sudo -E bash -
sudo apt-get install -y nodejs

# Install PM2 for process management
sudo npm install -g pm2

# Install Nginx for reverse proxy
sudo apt install nginx -y
```

### 2. Application Setup

```bash
# Clone repository
git clone <your-repo-url> /var/www/mechaspare-backend
cd /var/www/mechaspare-backend

# Install dependencies
npm install --production

# Create production environment file
sudo nano .env
```

### 3. Environment Configuration

```env
NODE_ENV=production
PORT=5000

# MongoDB Atlas or production MongoDB
MONGODB_URI=mongodb+srv://username:password@cluster.mongodb.net/mechaspare

# Strong JWT secret
JWT_SECRET=your-super-secure-jwt-secret-key-here
JWT_EXPIRE=7d

# Cloudinary for image uploads
CLOUDINARY_CLOUD_NAME=your-cloudinary-cloud-name
CLOUDINARY_API_KEY=your-cloudinary-api-key
CLOUDINARY_API_SECRET=your-cloudinary-api-secret

# Email service
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your-email@gmail.com
EMAIL_PASS=your-app-password

# Stripe for payments
STRIPE_SECRET_KEY=sk_live_your-stripe-secret-key
STRIPE_WEBHOOK_SECRET=whsec_your-webhook-secret

# Frontend URL
FRONTEND_URL=https://yourdomain.com
```

### 4. Database Setup

```bash
# Seed production database
npm run seed
```

### 5. PM2 Configuration

Create `ecosystem.config.js`:

```javascript
module.exports = {
  apps: [{
    name: 'mechaspare-backend',
    script: 'server.js',
    instances: 'max',
    exec_mode: 'cluster',
    env: {
      NODE_ENV: 'production',
      PORT: 5000
    },
    error_file: './logs/err.log',
    out_file: './logs/out.log',
    log_file: './logs/combined.log',
    time: true
  }]
};
```

Start with PM2:

```bash
pm2 start ecosystem.config.js
pm2 save
pm2 startup
```

### 6. Nginx Configuration

Create `/etc/nginx/sites-available/mechaspare-backend`:

```nginx
server {
    listen 80;
    server_name api.yourdomain.com;

    location / {
        proxy_pass http://localhost:5000;
        proxy_http_version 1.1;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection 'upgrade';
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_cache_bypass $http_upgrade;
    }
}
```

Enable the site:

```bash
sudo ln -s /etc/nginx/sites-available/mechaspare-backend /etc/nginx/sites-enabled/
sudo nginx -t
sudo systemctl restart nginx
```

### 7. SSL Certificate

```bash
# Install Certbot
sudo apt install certbot python3-certbot-nginx -y

# Get SSL certificate
sudo certbot --nginx -d api.yourdomain.com
```

## Frontend Deployment

### 1. Build Application

```bash
cd mechaspare-frontend

# Install dependencies
npm install

# Build for production
npm run build
```

### 2. Deploy to Server

```bash
# Copy build files to server
scp -r build/* user@yourdomain.com:/var/www/html/
```

### 3. Nginx Configuration for Frontend

Create `/etc/nginx/sites-available/mechaspare-frontend`:

```nginx
server {
    listen 80;
    server_name yourdomain.com www.yourdomain.com;
    root /var/www/html;
    index index.html;

    location / {
        try_files $uri $uri/ /index.html;
    }

    location /static/ {
        expires 1y;
        add_header Cache-Control "public, immutable";
    }
}
```

Enable and get SSL:

```bash
sudo ln -s /etc/nginx/sites-available/mechaspare-frontend /etc/nginx/sites-enabled/
sudo certbot --nginx -d yourdomain.com -d www.yourdomain.com
```

## Environment Variables for Frontend

Create `.env.production` in frontend:

```env
REACT_APP_API_BASE_URL=https://api.yourdomain.com/api
REACT_APP_NAME=MechaSpare
REACT_APP_VERSION=1.0.0
```

## Monitoring and Maintenance

### 1. PM2 Monitoring

```bash
# Monitor processes
pm2 monit

# View logs
pm2 logs mechaspare-backend

# Restart application
pm2 restart mechaspare-backend
```

### 2. Nginx Logs

```bash
# View access logs
sudo tail -f /var/log/nginx/access.log

# View error logs
sudo tail -f /var/log/nginx/error.log
```

### 3. Database Monitoring

- Monitor MongoDB Atlas dashboard
- Set up alerts for connection issues
- Regular backups

## Security Considerations

### 1. Firewall

```bash
# Configure UFW
sudo ufw allow ssh
sudo ufw allow 'Nginx Full'
sudo ufw enable
```

### 2. Security Headers

Add to Nginx configuration:

```nginx
add_header X-Frame-Options "SAMEORIGIN" always;
add_header X-XSS-Protection "1; mode=block" always;
add_header X-Content-Type-Options "nosniff" always;
add_header Referrer-Policy "no-referrer-when-downgrade" always;
add_header Content-Security-Policy "default-src 'self' http: https: data: blob: 'unsafe-inline'" always;
```

### 3. Rate Limiting

Already implemented in the backend with express-rate-limit.

## Backup Strategy

### 1. Database Backup

```bash
# MongoDB backup script
#!/bin/bash
mongodump --uri="mongodb+srv://username:password@cluster.mongodb.net/mechaspare" --out /backup/$(date +%Y%m%d)
```

### 2. Application Backup

```bash
# Backup application files
tar -czf /backup/mechaspare-backend-$(date +%Y%m%d).tar.gz /var/www/mechaspare-backend
```

## Performance Optimization

### 1. Enable Gzip Compression

Add to Nginx configuration:

```nginx
gzip on;
gzip_vary on;
gzip_min_length 1024;
gzip_types text/plain text/css text/xml text/javascript application/javascript application/xml+rss application/json;
```

### 2. CDN Setup

- Use Cloudinary for image delivery
- Consider AWS CloudFront for static assets

## Troubleshooting

### Common Issues

1. **Port already in use**: Check if another process is using port 5000
2. **Database connection failed**: Verify MongoDB URI and credentials
3. **CORS errors**: Check FRONTEND_URL in environment variables
4. **SSL certificate issues**: Renew certificates with `sudo certbot renew`

### Log Locations

- Application logs: `./logs/` (PM2)
- Nginx logs: `/var/log/nginx/`
- System logs: `/var/log/syslog`

## Scaling Considerations

### Horizontal Scaling

1. Use load balancer (AWS ALB, Nginx)
2. Multiple PM2 instances
3. Database clustering (MongoDB Atlas)

### Vertical Scaling

1. Increase server resources
2. Optimize database queries
3. Implement caching (Redis)

## Maintenance Schedule

- **Daily**: Monitor logs and performance
- **Weekly**: Review error logs and user feedback
- **Monthly**: Update dependencies and security patches
- **Quarterly**: Performance review and optimization

## Support

For deployment issues:
1. Check logs first
2. Verify environment variables
3. Test API endpoints
4. Review security configurations

Remember to keep backups and monitor your application regularly!
