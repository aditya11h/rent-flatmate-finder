const express = require('express');
const { body, validationResult } = require('express-validator');
const prisma = require('../db');
const { authenticate, authorize } = require('../middleware/auth');

const router = express.Router();

// Create or update the tenant's own profile (preferred location, budget, move-in date)
router.put(
  '/me',
  authenticate,
  authorize('TENANT'),
  [
    body('preferredLocation').notEmpty(),
    body('budgetMin').isInt({ min: 0 }),
    body('budgetMax').isInt({ min: 0 }),
    body('moveInDate').isISO8601(),
  ],
  async (req, res) => {
    const errors = validationResult(req);
    if (!errors.isEmpty()) return res.status(400).json({ error: errors.array()[0].msg });

    const { preferredLocation, budgetMin, budgetMax, moveInDate, notes } = req.body;
    if (Number(budgetMin) > Number(budgetMax)) {
      return res.status(400).json({ error: 'budgetMin cannot exceed budgetMax' });
    }

    const profile = await prisma.tenantProfile.upsert({
      where: { userId: req.user.id },
      update: { preferredLocation, budgetMin, budgetMax, moveInDate: new Date(moveInDate), notes },
      create: {
        userId: req.user.id,
        preferredLocation,
        budgetMin,
        budgetMax,
        moveInDate: new Date(moveInDate),
        notes,
      },
    });

    res.json({ profile });
  }
);

router.get('/me', authenticate, authorize('TENANT'), async (req, res) => {
  const profile = await prisma.tenantProfile.findUnique({ where: { userId: req.user.id } });
  res.json({ profile });
});

module.exports = router;
