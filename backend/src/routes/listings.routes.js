const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { getMatchesForListings, getOrComputeMatch } = require('../services/scoringService');

const router = express.Router();

// --- Owner: create a listing ---
router.post(
  '/',
  authenticate,
  authorize('OWNER'),
  [
    body('title').notEmpty(),
    body('location').notEmpty(),
    body('rent').isInt({ min: 0 }),
    body('availableFrom').isISO8601(),
    body('roomType').isIn(['PRIVATE_ROOM', 'SHARED_ROOM', 'ENTIRE_PLACE', 'STUDIO']),
    body('furnishing').isIn(['FURNISHED', 'SEMI_FURNISHED', 'UNFURNISHED']),
    body('photos').optional().isArray(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { title, location, rent, availableFrom, roomType, furnishing, description, photos } = req.body;

    const listing = await prisma.listing.create({
      data: {
        ownerId: req.user.id,
        title,
        location,
        rent,
        availableFrom: new Date(availableFrom),
        roomType,
        furnishing,
        description,
        photos: JSON.stringify(photos || []),
      },
    });

    res.status(201).json({ listing: { ...listing, photos: JSON.parse(listing.photos) } });
  }
);

// --- Owner: list my own listings ---
router.get('/mine', authenticate, authorize('OWNER'), async (req, res) => {
  const listings = await prisma.listing.findMany({
    where: { ownerId: req.user.id },
    orderBy: { createdAt: 'desc' },
    include: { interests: true },
  });
  res.json({ listings: listings.map((l) => ({ ...l, photos: JSON.parse(l.photos) })) });
});

// --- Owner: mark a listing as filled ---
router.patch('/:id/fill', authenticate, authorize('OWNER'), async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  if (listing.ownerId !== req.user.id) return res.status(403).json({ error: 'Not your listing' });

  const updated = await prisma.listing.update({
    where: { id: req.params.id },
    data: { status: 'FILLED' },
  });
  res.json({ listing: updated });
});

// --- Owner: update a listing ---
router.put('/:id', authenticate, authorize('OWNER'), async (req, res) => {
  const listing = await prisma.listing.findUnique({ where: { id: req.params.id } });
  if (!listing) return res.status(404).json({ error: 'Listing not found' });
  if (listing.ownerId !== req.user.id) return res.status(403).json({ error: 'Not your listing' });

  const { title, location, rent, availableFrom, roomType, furnishing, description, photos } = req.body;
  const updated = await prisma.listing.update({
    where: { id: req.params.id },
    data: {
      ...(title && { title }),
      ...(location && { location }),
      ...(rent !== undefined && { rent }),
      ...(availableFrom && { availableFrom: new Date(availableFrom) }),
      ...(roomType && { roomType }),
      ...(furnishing && { furnishing }),
      ...(description !== undefined && { description }),
      ...(photos && { photos: JSON.stringify(photos) }),
    },
  });

  // Listing details changed materially enough that cached scores may be stale.
  await prisma.match.deleteMany({ where: { listingId: req.params.id } });

  res.json({ listing: { ...updated, photos: JSON.parse(updated.photos) } });
});

// --- Tenant: browse/filter listings, ranked by AI compatibility score ---
router.get('/', authenticate, authorize('TENANT'), async (req, res) => {
  const { location, minRent, maxRent } = req.query;

  const tenantProfile = await prisma.tenantProfile.findUnique({ where: { userId: req.user.id } });
  if (!tenantProfile) {
    return res.status(400).json({ error: 'Create your tenant profile first (preferred location & budget)' });
  }

  const where = {
    status: 'ACTIVE',
    ...(location && { location: { contains: location } }),
    ...(minRent && { rent: { gte: Number(minRent) } }),
    ...(maxRent && { rent: { ...(minRent ? { gte: Number(minRent) } : {}), lte: Number(maxRent) } }),
  };

  const listings = await prisma.listing.findMany({ where, include: { owner: true } });

  const ranked = await getMatchesForListings(tenantProfile, listings);

  res.json({
    results: ranked.map(({ listing, match }) => ({
      listing: { ...listing, photos: JSON.parse(listing.photos), owner: undefined },
      ownerName: listing.owner.name,
      compatibility: { score: match.score, explanation: match.explanation, source: match.source },
    })),
  });
});

// --- Get single listing (with compatibility score if requester is a tenant) ---
router.get('/:id', authenticate, async (req, res) => {
  const listing = await prisma.listing.findUnique({
    where: { id: req.params.id },
    include: { owner: true },
  });
  if (!listing) return res.status(404).json({ error: 'Listing not found' });

  let compatibility = null;
  if (req.user.role === 'TENANT') {
    const tenantProfile = await prisma.tenantProfile.findUnique({ where: { userId: req.user.id } });
    if (tenantProfile) {
      const match = await getOrComputeMatch(tenantProfile, listing);
      compatibility = { score: match.score, explanation: match.explanation, source: match.source };
    }
  }

  res.json({
    listing: { ...listing, photos: JSON.parse(listing.photos), owner: { id: listing.owner.id, name: listing.owner.name } },
    compatibility,
  });
});

module.exports = router;
