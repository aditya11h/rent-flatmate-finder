const jwt = require('jsonwebtoken');
const prisma = require('../db');

/**
 * Wires up Socket.io for real-time chat.
 *
 * Auth: client connects with `auth: { token }` (the same JWT used for REST).
 * Rooms: one Socket.io room per Interest id ("interest:<id>") — this maps
 * 1:1 to a tenant<->owner conversation once interest has been accepted.
 *
 * Events:
 *   client -> server: "join_conversation"  { interestId }
 *   client -> server: "send_message"       { interestId, content }
 *   server -> client: "new_message"        { message }
 *   server -> client: "error"              { error }
 */
function registerChatSocket(io) {
  io.use((socket, next) => {
    try {
      const token = socket.handshake.auth?.token;
      if (!token) return next(new Error('Missing auth token'));
      const payload = jwt.verify(token, process.env.JWT_SECRET);
      socket.user = payload;
      next();
    } catch (err) {
      next(new Error('Invalid or expired token'));
    }
  });

  io.on('connection', (socket) => {
    socket.on('join_conversation', async ({ interestId }) => {
      try {
        const interest = await prisma.interest.findUnique({
          where: { id: interestId },
          include: { listing: true },
        });
        if (!interest || interest.status !== 'ACCEPTED') {
          return socket.emit('error', { error: 'Conversation not available' });
        }
        const isParticipant =
          interest.tenantId === socket.user.id || interest.listing.ownerId === socket.user.id;
        if (!isParticipant) {
          return socket.emit('error', { error: 'Not authorized for this conversation' });
        }
        socket.join(`interest:${interestId}`);
        socket.emit('joined', { interestId });
      } catch (err) {
        socket.emit('error', { error: 'Failed to join conversation' });
      }
    });

    socket.on('send_message', async ({ interestId, content }) => {
      try {
        if (!content || !content.trim()) return;

        const interest = await prisma.interest.findUnique({
          where: { id: interestId },
          include: { listing: true },
        });
        if (!interest || interest.status !== 'ACCEPTED') {
          return socket.emit('error', { error: 'Conversation not available' });
        }
        const isParticipant =
          interest.tenantId === socket.user.id || interest.listing.ownerId === socket.user.id;
        if (!isParticipant) {
          return socket.emit('error', { error: 'Not authorized for this conversation' });
        }

        // Persist message before broadcasting.
        const message = await prisma.message.create({
          data: { interestId, senderId: socket.user.id, content: content.trim() },
          include: { sender: { select: { id: true, name: true, role: true } } },
        });

        await prisma.interest.update({ where: { id: interestId }, data: { updatedAt: new Date() } });

        io.to(`interest:${interestId}`).emit('new_message', { message });
      } catch (err) {
        console.error('[socket] send_message failed:', err);
        socket.emit('error', { error: 'Failed to send message' });
      }
    });

    socket.on('disconnect', () => {
      /* no-op: rooms are cleaned up automatically by Socket.io */
    });
  });
}

module.exports = registerChatSocket;
