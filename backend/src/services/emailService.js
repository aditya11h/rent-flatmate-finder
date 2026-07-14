const nodemailer = require('nodemailer');

let transporterPromise = null;

/**
 * Lazily creates (and caches) the nodemailer transporter.
 * Supports either real SMTP creds (e.g. Gmail app password) or, if
 * USE_ETHEREAL=true, an auto-generated Ethereal test account so the whole
 * flow is runnable with zero email-provider setup.
 */
async function getTransporter() {
  if (transporterPromise) return transporterPromise;

  transporterPromise = (async () => {
    if (process.env.USE_ETHEREAL === 'true' || !process.env.SMTP_USER) {
      const testAccount = await nodemailer.createTestAccount();
      console.log('[emailService] Using Ethereal test inbox:', testAccount.user);
      return nodemailer.createTransport({
        host: 'smtp.ethereal.email',
        port: 587,
        secure: false,
        auth: { user: testAccount.user, pass: testAccount.pass },
      });
    }

    return nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 587),
      secure: false,
      auth: { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  })();

  return transporterPromise;
}

async function sendEmail({ to, subject, html }) {
  try {
    const transporter = await getTransporter();
    const info = await transporter.sendMail({
      from: process.env.EMAIL_FROM || '"Rent & Flatmate Finder" <no-reply@rentfinder.com>',
      to,
      subject,
      html,
    });

    const preview = nodemailer.getTestMessageUrl(info);
    if (preview) console.log(`[emailService] Preview URL: ${preview}`);
    return { success: true, previewUrl: preview || null };
  } catch (err) {
    // Email failures should never crash the request flow that triggered them.
    console.error('[emailService] Failed to send email:', err.message);
    return { success: false, error: err.message };
  }
}

async function notifyOwnerHighMatchInterest({ ownerEmail, ownerName, tenantName, listingTitle, score, explanation }) {
  return sendEmail({
    to: ownerEmail,
    subject: `🔥 Strong match (${score}%) interested in "${listingTitle}"`,
    html: `
      <p>Hi ${ownerName},</p>
      <p><strong>${tenantName}</strong> has expressed interest in your listing <strong>${listingTitle}</strong>
      with a high AI compatibility score of <strong>${score}/100</strong>.</p>
      <p><em>${explanation}</em></p>
      <p>Log in to your dashboard to review and respond.</p>
    `,
  });
}

async function notifyTenantInterestUpdate({ tenantEmail, tenantName, listingTitle, status }) {
  const verb = status === 'ACCEPTED' ? 'accepted' : 'declined';
  return sendEmail({
    to: tenantEmail,
    subject: `Your interest in "${listingTitle}" was ${verb}`,
    html: `
      <p>Hi ${tenantName},</p>
      <p>The owner has <strong>${verb}</strong> your interest request for <strong>${listingTitle}</strong>.</p>
      ${status === 'ACCEPTED' ? '<p>You can now chat with the owner in real time from your dashboard.</p>' : ''}
    `,
  });
}

module.exports = { sendEmail, notifyOwnerHighMatchInterest, notifyTenantInterestUpdate };
