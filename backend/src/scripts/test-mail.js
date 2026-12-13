// Envía un correo de prueba con la configuración SMTP actual.
// Uso: node src/scripts/test-mail.js destino@correo.com
import { sendMail, mailConfigured } from "../services/mailer.js";

const to = process.argv[2];
if (!to) {
  console.error("Uso: node src/scripts/test-mail.js destino@correo.com");
  process.exit(1);
}
if (!mailConfigured()) {
  console.error("Falta SMTP_HOST o MAIL_FROM en el entorno.");
  process.exit(1);
}
try {
  await sendMail({ to, subject: "RailBoard: correo de prueba", text: "Si lees esto, el SMTP funciona." });
  console.log(`Correo de prueba enviado a ${to}.`);
} catch (err) {
  console.error("Error al enviar:", err.message);
  process.exit(1);
}
