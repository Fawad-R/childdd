// src/jobs/billing.cron.js
const cron = require('node-cron');
const billingService = require('../services/billing.service');
const logger = require('../utils/logger');

class BillingCronJobs {
  /**
   * Generate monthly tenant billings
   * Runs on 1st of every month at 00:00
   */
  startTenantBillingJob() {
    cron.schedule('0 0 1 * *', async () => {
      try {
        const now = new Date();
        const month = now.getMonth(); // Previous month (0-11)
        const year = now.getFullYear();

        logger.info(`Starting tenant billing generation for ${month}/${year}`);

        const billings = await billingService.generateAllTenantBillings(month, year);

        logger.info(`Generated ${billings.length} tenant billings`);
      } catch (error) {
        logger.error('Error in tenant billing cron job:', error);
      }
    });

    logger.info('Tenant billing cron job started');
  }

  /**
   * Check for overdue invoices
   * Runs daily at 00:00
   */
  startOverdueCheckJob() {
    cron.schedule('0 0 * * *', async () => {
      try {
        logger.info('Checking for overdue invoices');
        await billingService.checkOverdueInvoices();
        logger.info('Overdue invoices check completed');
      } catch (error) {
        logger.error('Error in overdue check cron job:', error);
      }
    });

    logger.info('Overdue invoice check cron job started');
  }

  /**
   * Send payment reminders
   * Runs daily at 09:00
   */
  startPaymentReminderJob() {
    cron.schedule('0 9 * * *', async () => {
      try {
        logger.info('Sending payment reminders');

        const ParentInvoice = require('../models/Billing');
        
        // Find invoices due in 3 days
        const threeDaysFromNow = new Date();
        threeDaysFromNow.setDate(threeDaysFromNow.getDate() + 3);

        // const upcomingInvoices = await ParentInvoice.find({
        //   status: 'pending',
        //   dueDate: {
        //     $gte: new Date(),
        //     $lte: threeDaysFromNow
        //   }
        // });
        const batchSize = 50;

for (let i = 0; i < upcomingInvoices.length; i += batchSize) {
  const batch = upcomingInvoices.slice(i, i + batchSize);

  await Promise.all(
    batch.map((invoice) =>
      billingService.sendInvoiceReminder(invoice._id)
    )
  );
}

        await Promise.all(
  upcomingInvoices.map((invoice) =>
    billingService.sendInvoiceReminder(invoice._id)
  )
);
        logger.info(`Sent ${upcomingInvoices.length} payment reminders`);
      } catch (error) {
        logger.error('Error in payment reminder cron job:', error);
      }
    });

    logger.info('Payment reminder cron job started');
  }

  /**
   * Start all billing cron jobs
   */
  startAll() {
    this.startTenantBillingJob();
    this.startOverdueCheckJob();
    this.startPaymentReminderJob();
  }
}

module.exports = new BillingCronJobs();

// To use in server.js:
// const billingCronJobs = require('./src/jobs/billing.cron');
// billingCronJobs.startAll();