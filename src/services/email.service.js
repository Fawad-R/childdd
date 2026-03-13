
// ============================================================================
// EMAIL SERVICE
// ============================================================================

// services/email.service.js
const nodemailer = require('nodemailer');
const dotenv = require('dotenv');
dotenv.config();
class EmailService {
  constructor() {
    console.log("SMTP CONFIG dux:", {
  host: process.env.SMTP_HOST,
  port: process.env.SMTP_PORT,
  user: process.env.SMTP_USER,
});
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST,
      port: process.env.SMTP_PORT,
      secure: false,
      auth: {
        user: process.env.SMTP_USER,
        pass: process.env.SMTP_PASS
      }
    });
  }
  
  async sendEmail(to, subject, html) {
    try {
      await this.transporter.sendMail({
        from: process.env.EMAIL_FROM,
        to,
        subject,
        html
      });
    } catch (error) {
      console.error('Email sending failed:', error);
      throw error;
    }
  }
  
  async sendVerificationEmail(email, token) {
    const verificationUrl = `${process.env.FRONTEND_URL}/verify-email/${token}`;
    
    const html = `
      <h1>Verify Your Email</h1>
      <p>Please click the link below to verify your email address:</p>
      <a href="${verificationUrl}">Verify Email</a>
      <p>This link will expire in 24 hours.</p>
    `;
    
    await this.sendEmail(email, 'Verify Your Email', html);
  }
  
  async sendPasswordResetEmail(email, token) {
    const resetUrl = `${process.env.FRONTEND_URL}/reset-password/${token}`;
    
    const html = `
      <h1>Reset Your Password</h1>
      <p>You requested to reset your password. Click the link below:</p>
      <a href="${resetUrl}">Reset Password</a>
      <p>This link will expire in 1 hour.</p>
      <p>If you didn't request this, please ignore this email.</p>
    `;
    
    await this.sendEmail(email, 'Reset Your Password', html);
  }
  
  async sendTenantInvoice(email, invoiceData) {
    const html = `
      <h1>Invoice from Solara Care</h1>
      <p>Invoice Number: ${invoiceData.invoiceNumber}</p>
      <p>Total Amount: $${invoiceData.total.toFixed(2)}</p>
      <p>Due Date: ${invoiceData.dueDate.toLocaleDateString()}</p>
      <h3>Breakdown:</h3>
      <ul>
        <li>Staff: ${invoiceData.breakdown.staffCount} x $${invoiceData.breakdown.staffRate} = $${invoiceData.breakdown.staffTotal}</li>
        <li>Children: ${invoiceData.breakdown.childrenCount} x $${invoiceData.breakdown.childrenRate} = $${invoiceData.breakdown.childrenTotal}</li>
        <li>Admins: ${invoiceData.breakdown.adminCount} x $${invoiceData.breakdown.adminRate} = $${invoiceData.breakdown.adminTotal}</li>
      </ul>
    `;
    
    await this.sendEmail(email, `Invoice ${invoiceData.invoiceNumber}`, html);
  }
  
  async sendParentInvoice(email, invoiceData) {
    const html = `
      <h1>Daycare Invoice</h1>
      <p>Invoice Number: ${invoiceData.invoiceNumber}</p>
      <p>Child: ${invoiceData.childName}</p>
      <p>Total Amount: $${invoiceData.total.toFixed(2)}</p>
      <p>Due Date: ${invoiceData.dueDate.toLocaleDateString()}</p>
      <h3>Items:</h3>
      <ul>
        ${invoiceData.lineItems.map(item => 
          `<li>${item.description}: $${item.amount.toFixed(2)}</li>`
        ).join('')}
      </ul>
    `;
    
    await this.sendEmail(email, `Invoice ${invoiceData.invoiceNumber}`, html);
  }
  
  async sendIncidentNotification(email, incidentData) {
    const html = `
      <h1>Incident Report Notification</h1>
      <p>An incident has been reported for your child.</p>
      <p><strong>Type:</strong> ${incidentData.type}</p>
      <p><strong>Date:</strong> ${incidentData.date}</p>
      <p><strong>Description:</strong> ${incidentData.description}</p>
      <p>Please log in to view the complete report.</p>
    `;
    
    await this.sendEmail(email, 'Incident Report Notification', html);
  }
  
  async sendDailyReport(email, reportData) {
    const html = `
      <h1>Daily Report - ${reportData.childName}</h1>
      <p><strong>Date:</strong> ${reportData.date}</p>
      
      <h3>Meals:</h3>
      <ul>
        ${reportData.meals.map(meal => 
          `<li>${meal.type} at ${meal.time}: ${meal.amount} consumed</li>`
        ).join('')}
      </ul>
      
      <h3>Naps:</h3>
      <ul>
        ${reportData.naps.map(nap => 
          `<li>${nap.duration} minutes - Quality: ${nap.quality}</li>`
        ).join('')}
      </ul>
      
      <h3>Mood:</h3>
      <p>${reportData.mood}</p>
      
      <h3>Activities:</h3>
      <ul>
        ${reportData.activities.map(activity => 
          `<li>${activity.type}: ${activity.description}</li>`
        ).join('')}
      </ul>
    `;
    
    await this.sendEmail(email, `Daily Report - ${reportData.childName}`, html);
  }
}

module.exports = new EmailService();
