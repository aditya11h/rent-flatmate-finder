const express = require('express');
const prisma = require('../db');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

async function assertParticipant(interestId, userId) {
  const interest = await prisma.interest.findUnique({
    where: { id: interestId },
    include: { listing: true },
  });
  if (!interest) return { error: 'Conversation not found', status: 404 };
  if (interest.status !== 'ACCEPTED') return { error: 'Chat is only available after interest is accepted', status: 403 };

  const isTenant = interest.tenantId === userId;
  const isOwner = interest.listing.ownerId === userId;
  if (!isTenant && !isOwner) return { error: 'Not a participant in this conversation', status: 403 };

  return { interest };
}

// List conversations available to the current user (accepted interests)
router.get('/conversations', authenticate, async (req, res) => {
  const where =
    req.user.role === 'OWNER'
      ? { status: 'ACCEPTED', listing: { ownerId: req.user.id } }
      : { status: 'ACCEPTED', tenantId: req.user.id };

  const conversations = await prisma.interest.findMany({
    where,
    include: {
      listing: true,
      tenant: true,
      messages: { orderBy: { createdAt: 'desc' }, take: 1 },
    },
    orderBy: { updatedAt: 'desc' },
  });

  res.json({ conversations });
});

// Get full message history for a conversation (identified by interestId)
router.get('/:interestId/messages', authenticate, async (req, res) => {
  const { error, status } = await assertParticipant(req.params.interestId, req.user.id);
  if (error) return res.status(status).json({ error });

  const messages = await prisma.message.findMany({
    where: { interestId: req.params.interestId },
    orderBy: { createdAt: 'asc' },
    include: { sender: { select: { id: true, name: true, role: true } } },
  });

  res.json({ messages });
});

module.exports = router;
