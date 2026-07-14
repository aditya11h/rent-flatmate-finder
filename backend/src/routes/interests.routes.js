const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../db');
const { authenticate, authorize } = require('../middleware/auth');
const { getOrComputeMatch } = require('../services/scoringService');
const { notifyOwnerHighMatchInterest, notifyTenantInterestUpdate } = require('../services/emailService');

const router = express.Router();

const HIGH_MATCH_THRESHOLD = Number(process.env.HIGH_MATCH_THRESHOLD || 80);

// --- Tenant: express interest in a listing ---
router.post(
  '/',
  authenticate,
  authorize('TENANT'),
  [body('listingId').notEmpty()],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { listingId } = req.body;

    const tenantProfile = await prisma.tenantProfile.findUnique({ where: { userId: req.user.id } });
    if (!tenantProfile) return res.status(400).json({ error: 'Create your tenant profile first' });

    const listing = await prisma.listing.findUnique({ where: { id: listingId }, include: { owner: true } });
    if (!listing || listing.status !== 'ACTIVE') {
      return res.status(404).json({ error: 'Listing not available' });
    }

    const match = await getOrComputeMatch(tenantProfile, listing);

    const interest = await prisma.interest.create({
      data: {
        tenantId: req.user.id,
        tenantProfileId: tenantProfile.id,
        listingId,
        compatScore: match.score,
      },
    });

    // Fire-and-forget email; failures are logged but never block the response.
    if (match.score >= HIGH_MATCH_THRESHOLD) {
      const tenant = await prisma.user.findUnique({ where: { id: req.user.id } });
      notifyOwnerHighMatchInterest({
        ownerEmail: listing.owner.email,
        ownerName: listing.owner.name,
        tenantName: tenant.name,
        listingTitle: listing.title,
        score: match.score,
        explanation: match.explanation,
      }).catch((e) => console.error('Email notify failed:', e));
    }

    res.status(201).json({ interest, compatibility: { score: match.score, explanation: match.explanation } });
  }
);

// --- Tenant: view my interests ---
router.get('/mine', authenticate, authorize('TENANT'), async (req, res) => {
  const interests = await prisma.interest.findMany({
    where: { tenantId: req.user.id },
    include: { listing: true },
    orderBy: { createdAt: 'desc' },
  });
  res.json({ interests });
});

// --- Owner: view interests on my listings ---
router.get('/received', authenticate, authorize('OWNER'), async (req, res) => {
  const interests = await prisma.interest.findMany({
    where: { listing: { ownerId: req.user.id } },
    include: { listing: true, tenant: true, tenantProfile: true },
    orderBy: { compatScore: 'desc' },
  });
  res.json({ interests });
});

// --- Owner: accept or decline an interest request ---
router.patch(
  '/:id',
  authenticate,
  authorize('OWNER'),
  [body('status').isIn(['ACCEPTED', 'DECLINED'])],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const interest = await prisma.interest.findUnique({
      where: { id: req.params.id },
      include: { listing: true, tenant: true },
    });
    if (!interest) return res.status(404).json({ error: 'Interest not found' });
    if (interest.listing.ownerId !== req.user.id) {
      return res.status(403).json({ error: 'Not your listing' });
    }

    const updated = await prisma.interest.update({
      where: { id: req.params.id },
      data: { status: req.body.status },
    });

    notifyTenantInterestUpdate({
      tenantEmail: interest.tenant.email,
      tenantName: interest.tenant.name,
      listingTitle: interest.listing.title,
      status: req.body.status,
    }).catch((e) => console.error('Email notify failed:', e));

    res.json({ interest: updated });
  }
);

module.exports = router;
