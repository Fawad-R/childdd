// controllers/superadmin/platform.controller.js
const PlatformSettings = require('../../models/PlatformSettings');
const ApiError = require('../../utils/ApiError');

// ==============================
// GET PLATFORM SETTINGS
// ==============================
exports.getPlatformSettings = async (req, res, next) => {
  try {
    let settings = await PlatformSettings.findOne();
    if (!settings) {
      // Create default if not exists
      settings = await PlatformSettings.create({});
    }
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
};

// ==============================
// UPDATE BASE PRICING
// ==============================
exports.updateBasePricing = async (req, res, next) => {
  try {
    const { pricePerStaff, pricePerChild, pricePerAdmin } = req.body;

    const settings = await PlatformSettings.findOne();
    if (!settings) return next(new ApiError(404, 'Platform settings not found'));

    if (pricePerStaff !== undefined) settings.basePricing.pricePerStaff = pricePerStaff;
    if (pricePerChild !== undefined) settings.basePricing.pricePerChild = pricePerChild;
    if (pricePerAdmin !== undefined) settings.basePricing.pricePerAdmin = pricePerAdmin;

    await settings.save();

    res.json({ success: true, message: 'Base pricing updated', data: settings });
  } catch (err) {
    next(err);
  }
};

// ==============================
// ADD CUSTOM PRICING OPTION
// ==============================
exports.addCustomPricing = async (req, res, next) => {
  try {
    const { name, pricePerStaff, pricePerChild, pricePerAdmin, applicableTo } = req.body;
    console.log(req.body,'req.body ehe')
    const settings = await PlatformSettings.findOne();
    console.log(settings,'settings ehe')
    if (!settings) return next(new ApiError(404, 'Platform settings not found'));

    settings.customPricingOptions.push({ name, pricePerStaff, pricePerChild, pricePerAdmin, applicableTo });
    await settings.save();

    res.status(201).json({ success: true, message: 'Custom pricing added', data: settings });
  } catch (err) {
    console.log('errrrr',err)
    next(err);
  }
};

// ==============================
// UPDATE SUBSCRIPTION TIERS
// ==============================
exports.updateSubscriptionTiers = async (req, res, next) => {
  try {
    const { subscriptionTiers } = req.body; // full array

    const settings = await PlatformSettings.findOne();
    if (!settings) return next(new ApiError(404, 'Platform settings not found'));

    settings.subscriptionTiers = subscriptionTiers;
    await settings.save();

    res.json({ success: true, message: 'Subscription tiers updated', data: settings });
  } catch (err) {
    next(err);
  }
};

// ==============================
// UPDATE PAYMENT SETTINGS
// ==============================
exports.updatePaymentSettings = async (req, res, next) => {
  try {
    const { billingCycle, gracePeriodDays, acceptedPaymentMethods } = req.body;

    const settings = await PlatformSettings.findOne();
    if (!settings) return next(new ApiError(404, 'Platform settings not found'));

    if (billingCycle) settings.paymentSettings.billingCycle = billingCycle;
    if (gracePeriodDays !== undefined) settings.paymentSettings.gracePeriodDays = gracePeriodDays;
    if (acceptedPaymentMethods) settings.paymentSettings.acceptedPaymentMethods = acceptedPaymentMethods;

    await settings.save();

    res.json({ success: true, message: 'Payment settings updated', data: settings });
  } catch (err) {
    next(err);
  }
};
