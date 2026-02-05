// controllers/admin/feature.controller.js
const Feature = require('../../models/Feature');
const Tenant = require('../../models/Tenant');

// Get all features
exports.getFeatures = async (req, res) => {
  try {
    const { scope, enabled, category } = req.query;
    
    const filter = {};
    if (scope) filter.scope = scope;
    if (enabled !== undefined) filter.enabled = enabled === 'true';
    if (category) filter.category = category;
    
    const features = await Feature.find(filter)
      .sort({ displayOrder: 1, createdAt: -1 })
      .populate('dependencies', 'name key')
      .lean();
    
    // Get statistics
    const stats = {
      total: await Feature.countDocuments(),
      enabled: await Feature.countDocuments({ enabled: true }),
      disabled: await Feature.countDocuments({ enabled: false }),
      global: await Feature.countDocuments({ scope: 'global' }),
      perTenant: await Feature.countDocuments({ scope: 'per_tenant' }),
      byCategory: await Feature.aggregate([
        { $group: { _id: '$category', count: { $sum: 1 } } }
      ])
    };
    
    res.json({
      success: true,
      data: {
        features,
        stats
      }
    });
    
  } catch (error) {
    console.error('Get features error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching features',
      error: error.message
    });
  }
};

// Get feature by ID
exports.getFeatureById = async (req, res) => {
  try {
    const { id } = req.params;
    
    const feature = await Feature.findById(id)
      .populate('dependencies', 'name key description')
      .populate('createdBy', 'firstName lastName email')
      .populate('updatedBy', 'firstName lastName email');
    
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    // Get usage stats (how many tenants have this enabled)
    const usageStats = await Tenant.countDocuments({
      'features.name': feature.name,
      'features.enabled': true
    });
    
    res.json({
      success: true,
      data: {
        feature,
        usageStats
      }
    });
    
  } catch (error) {
    console.error('Get feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching feature',
      error: error.message
    });
  }
};

// Create new feature
exports.createFeature = async (req, res) => {
  try {
    const {
      name,
      key,
      description,
      enabled,
      scope,
      category,
      availableInPlans,
      config,
      dependencies,
      status,
      displayOrder,
      icon
    } = req.body;
    
    // Check if feature with same key already exists
    const existingFeature = await Feature.findOne({ key });
    if (existingFeature) {
      return res.status(400).json({
        success: false,
        message: 'Feature with this key already exists'
      });
    }
    
    const feature = new Feature({
      name,
      key,
      description,
      enabled: enabled || false,
      scope: scope || 'per_tenant',
      category: category || 'other',
      availableInPlans: availableInPlans || [],
      config: config || {},
      dependencies: dependencies || [],
      status: status || 'stable',
      displayOrder: displayOrder || 0,
      icon,
      createdBy: req.user._id,
      updatedBy: req.user._id
    });
    
    await feature.save();
    
    // If global feature is enabled, no need to update tenants
    // If per_tenant feature, you might want to add it to existing tenants based on their plan
    
    res.status(201).json({
      success: true,
      message: 'Feature created successfully',
      data: feature
    });
    
  } catch (error) {
    console.error('Create feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error creating feature',
      error: error.message
    });
  }
};

// Update feature
exports.updateFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const updateData = { ...req.body };
    
    // Add updatedBy
    updateData.updatedBy = req.user._id;
    
    const feature = await Feature.findByIdAndUpdate(
      id,
      updateData,
      { new: true, runValidators: true }
    );
    
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    res.json({
      success: true,
      message: 'Feature updated successfully',
      data: feature
    });
    
  } catch (error) {
    console.error('Update feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error updating feature',
      error: error.message
    });
  }
};

// Toggle feature (enable/disable)
exports.toggleFeature = async (req, res) => {
  try {
    const { id } = req.params;
    const { enabled } = req.body;
    
    const feature = await Feature.findById(id);
    
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    feature.enabled = enabled !== undefined ? enabled : !feature.enabled;
    feature.updatedBy = req.user._id;
    await feature.save();
    
    // If it's a global feature, you might want to trigger some action
    if (feature.scope === 'global') {
      // Implement global feature toggle logic here
      // For example, notify all tenants, update cache, etc.
    }
    
    res.json({
      success: true,
      message: `Feature ${feature.enabled ? 'enabled' : 'disabled'} successfully`,
      data: feature
    });
    
  } catch (error) {
    console.error('Toggle feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error toggling feature',
      error: error.message
    });
  }
};

// Delete feature
exports.deleteFeature = async (req, res) => {
  try {
    const { id } = req.params;
    
    const feature = await Feature.findByIdAndDelete(id);
    
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    // Remove feature from all tenants
    await Tenant.updateMany(
      {},
      { $pull: { features: { name: feature.name } } }
    );
    
    res.json({
      success: true,
      message: 'Feature deleted successfully'
    });
    
  } catch (error) {
    console.error('Delete feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error deleting feature',
      error: error.message
    });
  }
};

// Assign feature to tenant
exports.assignFeatureToTenant = async (req, res) => {
  try {
    const { tenantId, featureId } = req.params;
    const { enabled, limit } = req.body;
    
    const feature = await Feature.findById(featureId);
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Check if feature is available for tenant's plan
    if (feature.availableInPlans.length > 0 && 
        !feature.availableInPlans.includes(tenant.plan)) {
      return res.status(403).json({
        success: false,
        message: `Feature not available for ${tenant.plan} plan`
      });
    }
    
    // Check if feature already assigned
    const existingFeatureIndex = tenant.features.findIndex(
      f => f.name === feature.name
    );
    
    if (existingFeatureIndex >= 0) {
      // Update existing
      tenant.features[existingFeatureIndex].enabled = enabled !== undefined ? enabled : true;
      if (limit) tenant.features[existingFeatureIndex].limit = limit;
    } else {
      // Add new
      tenant.features.push({
        name: feature.name,
        enabled: enabled !== undefined ? enabled : true,
        limit: limit || null
      });
    }
    
    await tenant.save();
    
    res.json({
      success: true,
      message: 'Feature assigned to tenant successfully',
      data: tenant.features
    });
    
  } catch (error) {
    console.error('Assign feature error:', error);
    res.status(500).json({
      success: false,
      message: 'Error assigning feature to tenant',
      error: error.message
    });
  }
};

// Get tenant features
exports.getTenantFeatures = async (req, res) => {
  try {
    const { tenantId } = req.params;
    
    const tenant = await Tenant.findById(tenantId);
    if (!tenant) {
      return res.status(404).json({
        success: false,
        message: 'Tenant not found'
      });
    }
    
    // Get all available features for this tenant's plan
    const availableFeatures = await Feature.find({
      $or: [
        { scope: 'global', enabled: true },
        { 
          scope: 'per_tenant',
          availableInPlans: tenant.plan 
        }
      ]
    });
    
    res.json({
      success: true,
      data: {
        assignedFeatures: tenant.features,
        availableFeatures,
        plan: tenant.plan
      }
    });
    
  } catch (error) {
    console.error('Get tenant features error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching tenant features',
      error: error.message
    });
  }
};

// Bulk update features for multiple tenants
exports.bulkAssignFeatures = async (req, res) => {
  try {
    const { tenantIds, featureId, enabled } = req.body;
    
    const feature = await Feature.findById(featureId);
    if (!feature) {
      return res.status(404).json({
        success: false,
        message: 'Feature not found'
      });
    }
    
    const results = {
      success: [],
      failed: []
    };
    
    for (const tenantId of tenantIds) {
      try {
        const tenant = await Tenant.findById(tenantId);
        if (!tenant) {
          results.failed.push({ tenantId, reason: 'Tenant not found' });
          continue;
        }
        
        // Check plan compatibility
        if (feature.availableInPlans.length > 0 && 
            !feature.availableInPlans.includes(tenant.plan)) {
          results.failed.push({ 
            tenantId, 
            reason: `Feature not available for ${tenant.plan} plan` 
          });
          continue;
        }
        
        const existingFeatureIndex = tenant.features.findIndex(
          f => f.name === feature.name
        );
        
        if (existingFeatureIndex >= 0) {
          tenant.features[existingFeatureIndex].enabled = enabled;
        } else {
          tenant.features.push({
            name: feature.name,
            enabled: enabled
          });
        }
        
        await tenant.save();
        results.success.push(tenantId);
        
      } catch (error) {
        results.failed.push({ tenantId, reason: error.message });
      }
    }
    
    res.json({
      success: true,
      message: 'Bulk feature assignment completed',
      data: results
    });
    
  } catch (error) {
    console.error('Bulk assign features error:', error);
    res.status(500).json({
      success: false,
      message: 'Error in bulk feature assignment',
      error: error.message
    });
  }
};