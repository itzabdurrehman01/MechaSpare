// routes/calls.js
// Connection servers for in-app calls. STUN is enough on most networks; set
// TURN_URL / TURN_USERNAME / TURN_PASSWORD (e.g. a coturn server or a hosted
// TURN service) so calls also connect on strict mobile networks.
const express = require('express');
const { verifyToken } = require('../middleware/auth');

const router = express.Router();

router.get('/config', verifyToken, (req, res) => {
  const iceServers = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) {
    iceServers.push({ urls: process.env.TURN_URL.split(',').map((u) => u.trim()), username: process.env.TURN_USERNAME, credential: process.env.TURN_PASSWORD });
  }
  res.json({ iceServers });
});

module.exports = router;
