import nodemailer from "nodemailer";

// Configuración SMTP desde el entorno. Con Gmail: smtp.gmail.com, puerto 465, SMTP_SECURE=true,
// SMTP_USER = la cuenta, SMTP_PASS = una «contraseña de aplicación» (requiere verificación en dos pasos).
let transporter = null;

export function mailConfigured() {
  return Boolean(process.env.SMTP_HOST && process.env.MAIL_FROM);
}

function getTransporter() {
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: Number(process.env.SMTP_PORT || 465),
      secure: String(process.env.SMTP_SECURE ?? "true") === "true",
      auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
    });
  }
  return transporter;
}

/** Envía un correo. Lanza si el envío falla; los llamadores deciden qué responder al usuario. */
export async function sendMail({ to, subject, text, html }) {
  if (!mailConfigured()) throw new Error("Correo no configurado (SMTP_HOST y MAIL_FROM).");
  await getTransporter().sendMail({ from: process.env.MAIL_FROM, to, subject, text, html });
}

/** Reinicia el transportador (útil en tests o si cambian las variables). */
export function resetMailer() {
  transporter = null;
}
