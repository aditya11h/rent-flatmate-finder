require('dotenv').config();
require('express-async-errors');

const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');

const errorHandler = require('./middleware/errorHandler');
const registerChatSocket = require('./socket/chatSocket');

const authRoutes = require('./routes/auth.routes');
const tenantProfileRoutes = require('./routes/tenantProfile.routes');
const listingsRoutes = require('./routes/listings.routes');
const interestsRoutes = require('./routes/interests.routes');
const chatRoutes = require('./routes/chat.routes');
const adminRoutes = require('./routes/admin.routes');

const app = express();
const server = http.createServer(app);

const FRONTEND_URL = process.env.FRONTEND_URL || 'http://localhost:5173';

app.use(cors({ origin: FRONTEND_URL, credentials: true }));
app.use(express.json());

app.get('/health', (req, res) => res.json({ status: 'ok', time: new Date().toISOString() }));

app.use('/api/auth', authRoutes);
app.use('/api/tenant-profile', tenantProfileRoutes);
app.use('/api/listings', listingsRoutes);
app.use('/api/interests', interestsRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/admin', adminRoutes);

app.use((req, res) => res.status(404).json({ error: 'Not found' }));
app.use(errorHandler);

const io = new Server(server, {
  cors: { origin: FRONTEND_URL, credentials: true },
});
registerChatSocket(io);

const PORT = process.env.PORT || 4000;
server.listen(PORT, () => {
  console.log(`Rent & Flatmate Finder API listening on port ${PORT}`);
});

module.exports = { app, server, io };
