const nodemailer = require("nodemailer");
const dotenv = require('dotenv');
dotenv.config();

class EmailService {
  constructor() {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: process.env.SMTP_PORT == 465, // true for 465, false for others
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS,
      },
    });
    console.log({
  SMTP_HOST: process.env.SMTP_HOST,
  SMTP_PORT: process.env.SMTP_PORT,
  SMTP_USER: process.env.SMTP_USER,
});

  }

  async sendMail({ to, subject, html }) {
    return this.transporter.sendMail({
      from: `"${process.env.APP_NAME}" <${process.env.SMTP_FROM}>`,
      to,
      subject,
      html,
    });
  }

  async sendTempPasswordEmail({ name, email, tempPassword, role }) {
    const html = `
      <div style="font-family: Arial, sans-serif;">
        <h2>Welcome, ${name}</h2>

        <p>Your ${role} account has been created.</p>

        <p><strong>Login details:</strong></p>
        <p>
          Email: ${email}<br/>
          Temporary Password: <strong>${tempPassword}</strong>
        </p>

        <p style="color: #d00;">
          Please log in and change your password immediately.
        </p>

        <p>Regards,<br/>${process.env.APP_NAME} Team</p>
      </div>
    `;

    return this.sendMail({
      to: email,
      subject: "Your Account Access",
      html,
    });
  }
}

module.exports = new EmailService();
