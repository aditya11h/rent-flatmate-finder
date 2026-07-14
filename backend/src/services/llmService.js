/**
 * llmService.js
 *
 * Calls Claude to score tenant <-> listing compatibility, and stores/returns
 * a { score, explanation, source } object. Falls back to a deterministic
 * rule-based scorer whenever:
 *   - ANTHROPIC_API_KEY is not configured
 *   - the API call fails, times out, or errors
 *   - the model response cannot be parsed into the expected JSON shape
 *
 * This keeps compatibility scoring available even if the LLM provider is
 * down, per the "LLM failures must be handled gracefully" requirement.
 */

const LLM_TIMEOUT_MS = 10000;

function buildPrompt(listing, tenantProfile) {
  return `Given this room listing:
${JSON.stringify(
    {
      title: listing.title,
      location: listing.location,
      rent: listing.rent,
      availableFrom: listing.availableFrom,
      roomType: listing.roomType,
      furnishing: listing.furnishing,
      description: listing.description || '',
    },
    null,
    2
  )}

and this tenant profile:
${JSON.stringify(
    {
      preferredLocation: tenantProfile.preferredLocation,
      budgetMin: tenantProfile.budgetMin,
      budgetMax: tenantProfile.budgetMax,
      moveInDate: tenantProfile.moveInDate,
      notes: tenantProfile.notes || '',
    },
    null,
    2
  )}

Compute a compatibility score from 0 to 100 based on budget and location match (also consider move-in date alignment and any notes/preferences if relevant). Respond with ONLY valid JSON in this exact shape, no markdown, no commentary:
{ "score": number, "explanation": string }

The explanation should be 1-2 concise sentences on why this is a good or poor match.`;
}

/**
 * Deterministic rule-based fallback scorer.
 * Weighted: 60% budget fit, 30% location match, 10% move-in date proximity.
 */
function ruleBasedScore(listing, tenantProfile) {
  let score = 0;
  const reasons = [];

  // --- Budget (60 points) ---
  const { rent } = listing;
  const { budgetMin, budgetMax } = tenantProfile;
  if (rent >= budgetMin && rent <= budgetMax) {
    score += 60;
    reasons.push('rent falls within the tenant\'s budget range');
  } else {
    const distance = rent < budgetMin ? budgetMin - rent : rent - budgetMax;
    const range = Math.max(budgetMax - budgetMin, 1);
    const penalty = Math.min(60, (distance / range) * 60);
    score += Math.max(0, 60 - penalty);
    reasons.push(
      rent > budgetMax
        ? 'rent exceeds the tenant\'s maximum budget'
        : 'rent is well below the tenant\'s expected range'
    );
  }

  // --- Location (30 points) ---
  const listingLoc = (listing.location || '').toLowerCase().trim();
  const prefLoc = (tenantProfile.preferredLocation || '').toLowerCase().trim();
  if (listingLoc && prefLoc) {
    if (listingLoc === prefLoc) {
      score += 30;
      reasons.push('location is an exact match');
    } else if (listingLoc.includes(prefLoc) || prefLoc.includes(listingLoc)) {
      score += 20;
      reasons.push('location is a close match');
    } else {
      reasons.push('location does not match the tenant\'s preference');
    }
  }

  // --- Move-in date proximity (10 points) ---
  try {
    const availableFrom = new Date(listing.availableFrom);
    const moveIn = new Date(tenantProfile.moveInDate);
    const diffDays = Math.abs((moveIn - availableFrom) / (1000 * 60 * 60 * 24));
    if (diffDays <= 14) {
      score += 10;
    } else if (diffDays <= 30) {
      score += 5;
    }
  } catch (_) {
    /* ignore date parsing issues */
  }

  score = Math.round(Math.max(0, Math.min(100, score)));

  return {
    score,
    explanation: `Rule-based estimate: ${reasons.join('; ')}.`,
    source: 'RULE_BASED',
  };
}

async function callAnthropic(prompt) {
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), LLM_TIMEOUT_MS);

  try {
    const response = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-api-key': process.env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model: process.env.LLM_MODEL || 'claude-sonnet-4-6',
        max_tokens: 300,
        messages: [{ role: 'user', content: prompt }],
      }),
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Anthropic API returned status ${response.status}`);
    }

    const data = await response.json();
    const textBlock = (data.content || []).find((c) => c.type === 'text');
    if (!textBlock) throw new Error('No text content in LLM response');

    const cleaned = textBlock.text.replace(/```json|```/g, '').trim();
    const parsed = JSON.parse(cleaned);

    if (
      typeof parsed.score !== 'number' ||
      typeof parsed.explanation !== 'string' ||
      parsed.score < 0 ||
      parsed.score > 100
    ) {
      throw new Error('LLM response failed shape validation');
    }

    return {
      score: Math.round(parsed.score),
      explanation: parsed.explanation,
      source: 'LLM',
    };
  } finally {
    clearTimeout(timeout);
  }
}

/**
 * Public entry point. Always resolves (never throws) — falls back internally.
 */
async function computeCompatibility(listing, tenantProfile) {
  if (!process.env.ANTHROPIC_API_KEY) {
    return ruleBasedScore(listing, tenantProfile);
  }

  try {
    const prompt = buildPrompt(listing, tenantProfile);
    return await callAnthropic(prompt);
  } catch (err) {
    console.warn('[llmService] LLM scoring failed, falling back to rule-based:', err.message);
    return ruleBasedScore(listing, tenantProfile);
  }
}

module.exports = { computeCompatibility, ruleBasedScore, buildPrompt };
