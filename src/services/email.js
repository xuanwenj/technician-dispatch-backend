const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY);
const FROM_EMAIL = process.env.EMAIL_FROM || "onboarding@resend.dev";

// Railway sets RAILWAY_PUBLIC_DOMAIN automatically; APP_BASE_URL is only
// needed to override that (e.g. for local dev pointed at the deployed API).
const BASE_URL =
  process.env.APP_BASE_URL ||
  (process.env.RAILWAY_PUBLIC_DOMAIN ? `https://${process.env.RAILWAY_PUBLIC_DOMAIN}` : null);

function respondUrl(booking, action) {
  if (!BASE_URL) {
    throw new Error("Cannot build dispatch email links: no APP_BASE_URL or RAILWAY_PUBLIC_DOMAIN set.");
  }
  return `${BASE_URL}/api/bookings/${booking._id}/respond?token=${booking.response_token}&action=${action}`;
}

async function sendAssignmentEmail(technician, booking) {
  if (!technician.email) {
    console.error(`Technician ${technician.name} has no email on file; skipping notification.`);
    return;
  }

  const dateStr = booking.date.toISOString().slice(0, 10);
  const acceptUrl = respondUrl(booking, "accept");
  const refuseUrl = respondUrl(booking, "refuse");

  try {
    await resend.emails.send({
      from: FROM_EMAIL,
      to: technician.email,
      subject: `New job: ${booking.customer.suburb} on ${dateStr}`,
      html: `
        <p>Hi ${technician.name},</p>
        <p>You've been assigned a new job:</p>
        <ul>
          <li><strong>Customer:</strong> ${booking.customer.name}</li>
          <li><strong>Suburb:</strong> ${booking.customer.suburb}</li>
          <li><strong>Date:</strong> ${dateStr}</li>
          <li><strong>Time:</strong> ${booking.slot}</li>
        </ul>
        <p>
          <a href="${acceptUrl}" style="display:inline-block;padding:10px 20px;background:#2e7d32;color:#fff;text-decoration:none;border-radius:4px;margin-right:10px;">Accept</a>
          <a href="${refuseUrl}" style="display:inline-block;padding:10px 20px;background:#c62828;color:#fff;text-decoration:none;border-radius:4px;">Refuse</a>
        </p>
      `,
    });
  } catch (err) {
    console.error(`Failed to send assignment email to ${technician.email}:`, err.message);
  }
}

module.exports = { sendAssignmentEmail };
