# MechaSpare Backend API

A comprehensive backend API for MechaSpare - a roadside assistance and spare parts platform connecting customers with mechanics.

## Features

- **User Authentication**: JWT-based authentication for customers and mechanics
- **Service Requests**: Create, track, and manage roadside assistance requests
- **Mechanic Management**: Mechanic registration, profile management, and job handling
- **Spare Parts Catalog**: Complete CRUD operations for spare parts inventory
- **Location Services**: Geocoding, reverse geocoding, and nearby mechanic search
- **Payment Processing**: Payment intents, confirmations, and refund handling
- **Real-time Updates**: Socket.io integration for live service tracking

## Tech Stack

- **Node.js** with Express.js framework
- **MongoDB** with Mongoose ODM
- **JWT** for authentication
- **Express Validator** for input validation
- **Socket.io** for real-time communication
- **Stripe** for payment processing (configurable)

## Installation

1. Clone the repository:
```bash
git clone <repository-url>
cd mechaspare-backend
```

2. Install dependencies:
```bash
npm install
```

3. Create environment file:
```bash
cp .env.example .env
```

4. Update `.env` with your configuration:
```env
NODE_ENV=development
PORT=5000
MONGODB_URI=mongodb://localhost:27017/mechaspare
JWT_SECRET=your-super-secret-jwt-key
JWT_EXPIRE=7d
FRONTEND_URL=http://localhost:3000
```

5. Start the server:
```bash
# Development
npm run dev

# Production
npm start
```

## API Endpoints

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `GET /api/auth/me` - Get current user
- `POST /api/auth/logout` - Logout user
- `POST /api/auth/refresh` - Refresh JWT token

### Users
- `GET /api/users/profile` - Get user profile
- `PUT /api/users/profile` - Update user profile
- `PUT /api/users/location` - Update user location
- `POST /api/users/upload-avatar` - Upload user avatar
- `GET /api/users/service-history` - Get service history

### Mechanics
- `GET /api/mechanics/profile` - Get mechanic profile
- `PUT /api/mechanics/profile` - Update mechanic profile
- `PUT /api/mechanics/availability` - Update availability
- `GET /api/mechanics/jobs` - Get mechanic jobs
- `GET /api/mechanics/jobs/:id` - Get specific job
- `PUT /api/mechanics/jobs/:id/accept` - Accept job
- `PUT /api/mechanics/jobs/:id/status` - Update job status
- `GET /api/mechanics/earnings` - Get earnings
- `GET /api/mechanics/reviews` - Get reviews

### Services
- `POST /api/services/request` - Create service request
- `GET /api/services/nearby-mechanics` - Find nearby mechanics
- `POST /api/services/:id/assign-mechanic` - Assign mechanic
- `GET /api/services/:id/status` - Get service status
- `PUT /api/services/:id/cancel` - Cancel service
- `POST /api/services/:id/rate` - Rate service

### Spare Parts
- `GET /api/spare-parts` - Get all parts (with filtering)
- `GET /api/spare-parts/:id` - Get single part
- `POST /api/spare-parts` - Create part (Admin)
- `PUT /api/spare-parts/:id` - Update part (Admin)
- `DELETE /api/spare-parts/:id` - Delete part (Admin)
- `POST /api/spare-parts/:id/reviews` - Add review
- `GET /api/spare-parts/categories/list` - Get categories
- `GET /api/spare-parts/brands/list` - Get brands
- `GET /api/spare-parts/featured` - Get featured parts

### Payments
- `POST /api/payments/create-payment-intent` - Create payment intent
- `POST /api/payments/confirm-payment` - Confirm payment
- `GET /api/payments/history` - Get payment history
- `POST /api/payments/refund` - Process refund (Admin)
- `GET /api/payments/stats` - Get payment stats (Admin)

### Locations
- `POST /api/locations/geocode` - Reverse geocoding
- `POST /api/locations/geocode-address` - Forward geocoding
- `GET /api/locations/nearby-mechanics` - Find nearby mechanics
- `GET /api/locations/cities` - Get Pakistani cities
- `GET /api/locations/provinces` - Get provinces

## Database Models

### User
- Basic user information (name, email, phone, role)
- Location data with geospatial indexing
- Authentication and preferences

### Mechanic
- Extended mechanic profile
- Availability and working hours
- Ratings and reviews
- Earnings tracking

### ServiceRequest
- Service details and status tracking
- Location-based matching
- Payment information
- Rating system

### SparePart
- Complete part catalog
- Inventory management
- Reviews and ratings
- Search and filtering

## Authentication

The API uses JWT tokens for authentication. Include the token in the Authorization header:

```
Authorization: Bearer <your-jwt-token>
```

## Error Handling

All endpoints return consistent error responses:

```json
{
  "message": "Error description",
  "errors": ["Detailed error messages"]
}
```

## Rate Limiting

API endpoints are rate-limited to 100 requests per 15 minutes per IP address.

## Security Features

- Helmet.js for security headers
- CORS configuration
- Input validation and sanitization
- Password hashing with bcrypt
- JWT token expiration

## Development

### Running Tests
```bash
npm test
```

### Code Structure
```
mechaspare-backend/
├── models/          # Database models
├── routes/          # API routes
├── middleware/      # Custom middleware
├── server.js       # Main server file
└── package.json     # Dependencies
```

## Backups

The server backs the database up by itself: once a day at 03:00, and once at
startup if the newest backup is more than a day old. Each backup is a folder in
`backups/` with one gzipped file per collection and a `manifest.json`. The newest
14 of each kind are kept (`BACKUP_KEEP`).

```bash
npm run backup                          # back up now
npm run restore -- --list               # see what you have
npm run restore -- --yes                # put the newest backup back
npm run restore -- <backup-name> --yes  # or a specific one
```

A restore replaces each collection that's in the backup and first saves the
current data as a `before-restore` backup, so it can be undone. `npm run
seed:reset` also backs up before it deletes anything. Admins can see backups and
make one from `GET/POST /api/admin/backups`.

For a real deployment, point `BACKUP_DIR` at a different disk or a synced folder,
or copy `backups/` off the server: a backup on the same disk won't survive that disk.

## Notifications

People get notified when MechaSpare isn't open: new offers, counter-offers and
each job step for customers; new nearby requests, accepted offers and
cancellations for mechanics; chat messages (only when the other person doesn't
have the job open); and order updates.

| Where | Needs |
| --- | --- |
| Browsers (Chrome, Edge, Firefox, Safari, Android, iPhone home-screen app) | `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY`. Generated into `.env` automatically in development. Browsers need HTTPS (or localhost). |
| Android app | `FCM_SERVICE_ACCOUNT` on the server, and `google-services.json` from the same Firebase project in `mechaspare-mobile/android/app/` |
| iPhone app | `APNS_KEY`, `APNS_KEY_ID`, `APNS_TEAM_ID` on the server; the Push Notifications capability in Xcode; build with `MOBILE_PUSH_IOS=true` |

Each person turns notifications on per device (Settings → Notifications, or the
prompts on the request and mechanic screens). Turning push off in their account
preferences stops all of them. Routes: `GET /api/push/config`,
`POST /api/push/subscribe`, `POST /api/push/unsubscribe`, `POST /api/push/test`.

## Deployment

1. Set `NODE_ENV=production`
2. Configure production MongoDB URI
3. Set secure JWT secret
4. Configure payment processor keys
5. Set up reverse proxy (nginx)
6. Use PM2 for process management

## Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Add tests if applicable
5. Submit a pull request

## License

MIT License - see LICENSE file for details
