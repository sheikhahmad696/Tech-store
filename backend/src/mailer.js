const { SMTP } = require('./config');

/** Sends mail through SMTP when configured; otherwise prints it to the server console (development). */
async function sendMail({ to, subject, text }) {
  if (!SMTP.host) {
    console.log(`\n[mail not configured] To: ${to}\nSubject: ${subject}\n${text}\n`);
    return false;
  }
  const nodemailer = require('nodemailer');
  const transport = nodemailer.createTransport({ host: SMTP.host, port: SMTP.port, secure: SMTP.port === 465, auth: SMTP.user ? { user: SMTP.user, pass: SMTP.pass } : undefined });
  await transport.sendMail({ from: SMTP.from, to, subject, text });
  return true;
}

module.exports = { sendMail };
