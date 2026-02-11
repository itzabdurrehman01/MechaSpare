# MechaSpare Setup Guide

## Quick Start

### 1. Install Dependencies

**Backend:**
```bash
cd mechaspare-backend
npm install
```

**Frontend:**
```bash
cd mechaspare-frontend
npm install
```

### 2. Environment Configuration

Create a `.env` file in the `mechaspare-backend` directory with the following content:

```env
NODE_ENV=development
PORT=5000
FRONTEND_URL=http://localhost:3000
MONGODB_URI=mongodb://localhost:27017/mechaspare
REDIS_URL=redis://localhost:6379
JWT_SECRET=your_super_secret_jwt_key_here
JWT_EXPIRE=7d
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USER=your_email@gmail.com
EMAIL_PASS=your_app_password
CLOUDINARY_CLOUD_NAME=your_cloudinary_cloud_name
CLOUDINARY_API_KEY=your_cloudinary_api_key
CLOUDINARY_API_SECRET=your_cloudinary_api_secret
STRIPE_SECRET_KEY=sk_test_your_stripe_secret_key
STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
ELASTICSEARCH_URL=http://localhost:9200
GOOGLE_MAPS_API_KEY=your_google_maps_api_key
```

### 3. Start the Applications

**Backend Server:**
```bash
cd mechaspare-backend
npm run dev
```

**Frontend Application:**
```bash
cd mechaspare-frontend
npm start
```

### 4. Access the Application

- Frontend: http://localhost:3000
- Backend API: http://localhost:5000/api
- API Health Check: http://localhost:5000/api/health

## Prerequisites

Make sure you have the following installed:
- Node.js 18+
- MongoDB 6+
- Redis 6+ (optional, for caching)
- Elasticsearch 8+ (optional, for advanced search)

## Troubleshooting

### Frontend Environment Variable Error
If you get the error `'REACT_APP_API_BASE_URL' is not recognized`, the package.json has been updated to use `cross-env` for cross-platform compatibility. Make sure to run `npm install` to install the updated dependencies.

### Backend Module Not Found Error
If you get `Cannot find module 'express'`, make sure to run `npm install` in the backend directory first.

### Database Connection Issues
Make sure MongoDB is running on your system. You can start it with:
```bash
mongod
```

## Development Notes

- The backend uses Socket.io for real-time communication
- The frontend is configured to connect to the backend API
- All API endpoints are prefixed with `/api`
- CORS is configured to allow requests from `http://localhost:3000`

