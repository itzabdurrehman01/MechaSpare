# MechaSpare - On-Demand Mechanic Service Platform

A full-stack web application that connects customers with nearby mechanics for vehicle repair and maintenance services.

## Features

### Customer Features
- **Service Request**: Create service requests with vehicle details, issue description, and offer price
- **Location Services**: Use current location or select custom location on map
- **Mechanic Discovery**: Find nearby mechanics based on location
- **Real-time Bidding**: Receive accept/counter offers from mechanics
- **Booking Confirmation**: Choose mechanic and confirm booking
- **Service Tracking**: Track service status and mechanic arrival
- **Rating System**: Rate completed services

### Mechanic Features
- **Service Requests**: View available service requests from customers
- **Bid Management**: Accept customer offers or send counter-offers
- **Job Management**: Manage assigned jobs and update status
- **Earnings Tracking**: Track completed services and earnings
- **Profile Management**: Update mechanic profile and availability

### Admin Features
- **User Management**: Manage customers and mechanics
- **Service Monitoring**: Monitor all service requests and transactions
- **Analytics**: View platform statistics and performance metrics

## Tech Stack

### Frontend
- React.js with hooks and context API
- SCSS for styling
- React Router for navigation
- Axios for API calls
- Socket.io for real-time updates
- React Map components for location services

### Backend
- Node.js with Express.js
- MongoDB for database
- JWT for authentication
- Socket.io for real-time communication
- Multer for file uploads
- Winston for logging

### Key Dependencies
- **Frontend**: react, react-router-dom, axios, socket.io-client
- **Backend**: express, mongoose, jsonwebtoken, bcryptjs, socket.io
- **Database**: MongoDB with geospatial indexing
- **Authentication**: JWT with role-based access control

## Installation

### Prerequisites
- Node.js (v14 or higher)
- MongoDB (v4.4 or higher)
- Git

### Setup Instructions

1. **Clone the repository**
   ```bash
   git clone https://github.com/YOUR_USERNAME/MechaSpare.git
   cd MechaSpare
   ```

2. **Install dependencies**
   ```bash
   # Install backend dependencies
   cd mechaspare-backend
   npm install
   
   # Install frontend dependencies
   cd ../mechaspare-frontend
   npm install
   ```

3. **Environment Setup**
   Create `.env` files in both backend and frontend directories:
   
   **Backend (.env)**
   ```
   PORT=5000
   MONGODB_URI=mongodb://localhost:27017/mechaspare
   JWT_SECRET=your_jwt_secret_here
   NODE_ENV=development
   ```
   
   **Frontend (.env)**
   ```
   REACT_APP_API_URL=http://localhost:5000/api
   REACT_APP_SOCKET_URL=http://localhost:5000
   ```

4. **Database Setup**
   ```bash
   # Start MongoDB
   mongod --dbpath ./data/db
   
   # Seed the database
   cd mechaspare-backend
   npm run seed
   ```

5. **Start the Application**
   ```bash
   # Start backend server
   cd mechaspare-backend
   npm start
   
   # Start frontend (in new terminal)
   cd mechaspare-frontend
   npm start
   ```

## Usage

### Customer Flow
1. Register/Login as a customer
2. Click "Request Service" and fill in vehicle details
3. Select your location on the map
4. Set your offer price and submit request
5. Wait for mechanics to respond with bids
6. Review bids and select a mechanic
7. Confirm booking and track service progress

### Mechanic Flow
1. Create an account, then apply at `/become-a-mechanic` with your CNIC and licence. An admin approves you before the account becomes a mechanic account
2. Complete your profile with location and services
3. Check "Available Jobs" for new service requests
4. Review request details and submit bid (accept or counter-offer)
5. Wait for customer to accept your bid
6. Receive job assignment and navigate to customer location
7. Complete service and update status

## API Documentation

### Authentication
- `POST /api/auth/register` - Register new user
- `POST /api/auth/login` - User login
- `GET /api/auth/profile` - Get user profile

### Services
- `POST /api/services/request` - Create service request
- `GET /api/services/:id/status` - Get service status
- `POST /api/services/nearby-mechanics` - Find nearby mechanics
- `POST /api/services/:id/assign-mechanic` - Assign mechanic
- `POST /api/services/:id/rate` - Rate completed service

### Mechanics
- `GET /api/mechanics/available-jobs` - Get available jobs
- `POST /api/mechanics/jobs/:id/bid` - Submit bid on job
- `GET /api/mechanics/jobs` - Get assigned jobs

## Database Schema

### User Model
- Basic user information (name, email, phone)
- Authentication details (password, role)
- Location coordinates
- Profile information

### Mechanic Model
- User reference
- Service specialties
- Location and availability
- Rating and review statistics

### ServiceRequest Model
- Customer reference
- Service details and pricing
- Mechanic assignment
- Status tracking
- Location data
- Bidding system with multiple mechanic offers

## Contributing

1. Fork the repository
2. Create your feature branch (`git checkout -b feature/amazing-feature`)
3. Commit your changes (`git commit -m 'Add some amazing feature'`)
4. Push to the branch (`git push origin feature/amazing-feature`)
5. Open a Pull Request

## License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

## Support

For support, email support@mechaspare.com or join our Slack channel.

## Acknowledgments

- Built with modern web technologies
- Inspired by on-demand service platforms
- Designed for scalability and real-time communication