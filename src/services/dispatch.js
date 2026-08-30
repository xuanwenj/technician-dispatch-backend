const { z } = require("zod");
const Anthropic = require("@anthropic-ai/sdk");
const { betaZodOutputFormat } = require("@anthropic-ai/sdk/helpers/beta/zod");
const Schedule = require("../models/Schedule");

const anthropic = new Anthropic();

const RankingSchema = z.object({
  chosen_technician_id: z.string(),
  reasoning: z.string(),
});

// Hard filter (rule-based, no LLM): must be free at this date/slot, must
// cover the customer's suburb, and must not be the technician who just
// declined this same booking.
async function findCandidates(booking) {
  const rows = await Schedule.find({
    date: booking.date,
    slot: booking.slot,
    status: "available",
  }).populate("technician");

  const suburb = booking.customer.suburb.trim().toLowerCase();
  const excluded = new Set((booking.declined_by || []).map((id) => id.toString()));

  const matches = [];
  for (const row of rows) {
    const tech = row.technician;
    if (!tech) continue;
    if (excluded.has(tech._id.toString())) continue;
    if (!tech.suburbs.some((s) => s.toLowerCase() === suburb)) continue;
    matches.push({ scheduleRow: row, technician: tech });
  }
  return matches;
}

// Soft ranking (needs LLM): weighing same-day workload against each
// technician's free-text status_note (e.g. "prefers fewer jobs this month",
// "prefers Kelburn over other suburbs").
async function rankWithLLM(booking, candidates) {
  const withWorkload = await Promise.all(
    candidates.map(async (c) => ({
      ...c,
      dailyWorkload: await Schedule.countDocuments({
        technician: c.technician._id,
        date: booking.date,
        status: "booked",
      }),
    }))
  );

  const candidateSummaries = withWorkload.map((c) => ({
    id: c.technician._id.toString(),
    name: c.technician.name,
    suburbs: c.technician.suburbs,
    rating: c.technician.rating,
    daily_workload: c.dailyWorkload,
    notes: c.technician.status_note || "",
  }));

  try {
    const response = await anthropic.beta.messages.parse({
      model: "claude-opus-5",
      max_tokens: 1024,
      system:
        "You are a dispatch assistant for a repair-technician booking service. " +
        "Given a list of technicians who all cover the customer's suburb and are " +
        "free at the requested date/slot, pick the single best one to reassign the " +
        "job to. Prioritize lower daily_workload. Also read each technician's " +
        "free-text notes carefully - e.g. a note saying they prefer fewer jobs this " +
        "month, or that they prefer a different suburb than the customer's, should " +
        "count against choosing them even if their workload looks low. Explain your " +
        "reasoning in one or two sentences.",
      messages: [
        {
          role: "user",
          content: `Customer suburb: ${booking.customer.suburb}\nDate: ${booking.date
            .toISOString()
            .slice(0, 10)}\nSlot: ${booking.slot}\n\nCandidates:\n${JSON.stringify(
            candidateSummaries,
            null,
            2
          )}`,
        },
      ],
      output_format: betaZodOutputFormat(RankingSchema),
    });

    const parsed = response.parsed_output;
    if (parsed) {
      const chosen = withWorkload.find(
        (c) => c.technician._id.toString() === parsed.chosen_technician_id
      );
      if (chosen) {
        return { chosen, reasoning: parsed.reasoning };
      }
    }
  } catch (err) {
    console.error("LLM ranking failed, falling back to lowest workload:", err.message);
  }

  withWorkload.sort((a, b) => a.dailyWorkload - b.dailyWorkload);
  return {
    chosen: withWorkload[0],
    reasoning: "Fallback: lowest same-day workload (LLM ranking unavailable).",
  };
}

async function reassignBooking(booking) {
  const candidates = await findCandidates(booking);

  if (candidates.length === 0) {
    return { outcome: "no_candidates" };
  }

  if (candidates.length === 1) {
    return {
      outcome: "reassigned",
      chosen: candidates[0],
      reasoning: "Only available technician covering this suburb/slot.",
    };
  }

  const { chosen, reasoning } = await rankWithLLM(booking, candidates);
  return { outcome: "reassigned", chosen, reasoning };
}

module.exports = { reassignBooking };
