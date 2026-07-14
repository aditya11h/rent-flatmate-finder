const prisma = require('../db');
const { computeCompatibility } = require('./llmService');

/**
 * Returns the cached Match (score + explanation) for a tenant/listing pair,
 * computing and persisting it via the LLM (or rule-based fallback) only if
 * it doesn't already exist. This satisfies the requirement that scores are
 * "stored in DB, not recomputed on every request."
 */
async function getOrComputeMatch(tenantProfile, listing) {
  const existing = await prisma.match.findUnique({
    where: {
      tenantProfileId_listingId: {
        tenantProfileId: tenantProfile.id,
        listingId: listing.id,
      },
    },
  });
  if (existing) return existing;

  const result = await computeCompatibility(listing, tenantProfile);

  const match = await prisma.match.upsert({
    where: {
      tenantProfileId_listingId: {
        tenantProfileId: tenantProfile.id,
        listingId: listing.id,
      },
    },
    update: {
      score: result.score,
      explanation: result.explanation,
      source: result.source,
    },
    create: {
      tenantProfileId: tenantProfile.id,
      listingId: listing.id,
      score: result.score,
      explanation: result.explanation,
      source: result.source,
    },
  });

  return match;
}

/**
 * Batch-computes/fetches match scores for a tenant against many listings.
 * Runs sequentially to stay within LLM rate limits; for large catalogs this
 * could be parallelized with a concurrency cap.
 */
async function getMatchesForListings(tenantProfile, listings) {
  const matches = [];
  for (const listing of listings) {
    const match = await getOrComputeMatch(tenantProfile, listing);
    matches.push({ listing, match });
  }
  return matches.sort((a, b) => b.match.score - a.match.score);
}

module.exports = { getOrComputeMatch, getMatchesForListings };
