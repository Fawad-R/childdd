const Settings = require('../../models/Settings');

// Create or Initialize Settings for a Tenant
exports.createSettings = async (req, res, next) => {
  try {
    // Ensure tenant doesn't already have settings
    const existing = await Settings.findOne({ tenantId: req.tenantId });
    if (existing) {
      return res.status(400).json({ success: false, message: 'Settings already exist for this tenant' });
    }

    const settings = await Settings.create({
      ...req.body,
      tenantId: req.tenantId
    });

    res.status(201).json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
};

// Get Settings for Current Tenant
exports.getSettings = async (req, res, next) => {
  try {
    const settings = await Settings.findOne({ tenantId: req.tenantId });
    if (!settings) return res.status(404).json({ success: false, message: 'Settings not found' });
    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
};

// Update Settings for Current Tenant
exports.updateSettings = async (req, res, next) => {
  try {
    const settings = await Settings.findOneAndUpdate(
      { tenantId: req.tenantId },
      req.body,
      { new: true, runValidators: true }
    );

    if (!settings) return res.status(404).json({ success: false, message: 'Settings not found' });

    res.json({ success: true, data: settings });
  } catch (err) {
    next(err);
  }
};

// Delete Settings (optional, admin only)
exports.deleteSettings = async (req, res, next) => {
  try {
    await Settings.findOneAndDelete({ tenantId: req.tenantId });
    res.json({ success: true, message: 'Settings deleted' });
  } catch (err) {
    next(err);
  }
};
