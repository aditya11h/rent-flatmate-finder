const express = require('express');
const prisma = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();
router.use(authenticate, authorize('ADMIN'));

router.get('/users', async (req, res) => {
  const users = await prisma.user.findMany({
    select: { id: true, email: true, name: true, role: true, isActive: true, createdAt: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ users });
});

router.patch('/users/:id/status', async (req, res) => {
  const { isActive } = req.body;
  const user = await prisma.user.update({
    where: { id: req.params.id },
    data: { isActive: Boolean(isActive) },
  });
  res.json({ user: { id: user.id, isActive: user.isActive } });
});

router.get('/listings', async (req, res) => {
  const listings = await prisma.listing.findMany({
    include: { owner: { select: { name: true, email: true } } },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ listings: listings.map((l) => ({ ...l, photos: JSON.parse(l.photos) })) });
});

router.delete('/listings/:id', async (req, res) => {
  await prisma.listing.delete({ where: { id: req.params.id } });
  res.json({ success: true });
});

// Platform activity summary
router.get('/activity', async (req, res) => {
  const [userCount, listingCount, activeListingCount, interestCount, acceptedCount, messageCount, matchCount] =
    await Promise.all([
      prisma.user.count(),
      prisma.listing.count(),
      prisma.listing.count({ where: { status: 'ACTIVE' } }),
      prisma.interest.count(),
      prisma.interest.count({ where: { status: 'ACCEPTED' } }),
      prisma.message.count(),
      prisma.match.count(),
    ]);

  res.json({
    userCount,
    listingCount,
    activeListingCount,
    interestCount,
    acceptedCount,
    messageCount,
    matchCount,
  });
});

module.exports = router;
