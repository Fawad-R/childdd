
// controllers/superadmin/billing.controller.js
const  TenantBilling  = require('../../models/TenantBilling');
const billingService = require('../../services/billing.service');

exports.getAllBillings = async (req, res, next) => {
  try {
    const { status, page = 1, limit = 10 } = req.query;
    
    const query = {};
    if (status) query.status = status;
    
    const billings = await TenantBilling.find(query)
      .populate('tenantId', 'name contact')
      .limit(limit * 1)
      .skip((page - 1) * limit)
      .sort({ createdAt: -1 });
    
    const count = await TenantBilling.countDocuments(query);
    
    res.json({
      success: true,
      data: {
        billings,
        totalPages: Math.ceil(count / limit),
        currentPage: page,
        total: count
      }
    });
  } catch (error) {
    next(error);
  }
};
// exports.getAllBillings = async (req, res) => {
//     try {
//       console.log('Fikrmda Fetching all billings with query:', req.query);
//         const { page = 1, limit = 50, status } = req.query;
 
//         const matchStage = {};
//         if (status) matchStage.status = status;
 
//         // For each tenant keep only their most recent billing record
//         const billings = await TenantBilling.aggregate([
//             { $match: matchStage },
//             { $sort: { createdAt: -1 } },
//             {
//                 $group: {
//                     _id: '$tenantId',
//                     billingId:      { $first: '$_id' },
//                     invoiceNumber:  { $first: '$invoiceNumber' },
//                     status:         { $first: '$status' },
//                     total:          { $first: '$total' },
//                     subtotal:       { $first: '$subtotal' },
//                     breakdown:      { $first: '$breakdown' },
//                     billingPeriod:  { $first: '$billingPeriod' },
//                     dueDate:        { $first: '$dueDate' },
//                     paidAt:         { $first: '$paidAt' },
//                     paidAmount:     { $first: '$paidAmount' },
//                     paymentMethod:  { $first: '$paymentMethod' },
//                     createdAt:      { $first: '$createdAt' },
//                     updatedAt:      { $first: '$updatedAt' },
//                 }
//             },
//             {
//                 $lookup: {
//                     from: 'tenants',
//                     localField: '_id',
//                     foreignField: '_id',
//                     as: 'tenantId'
//                 }
//             },
//             { $unwind: '$tenantId' },
//             { $sort: { createdAt: -1 } },
//             { $skip: (page - 1) * limit },
//             { $limit: Number(limit) }
//         ]);
 
//         // Reshape to match TenantBilling document structure the frontend expects
//         const shaped = billings.map(b => ({
//             _id:           b.billingId,
//             tenantId:      b.tenantId,      // fully populated tenant object
//             invoiceNumber: b.invoiceNumber,
//             status:        b.status,        // 'paid' | 'pending' | 'overdue' — source of truth
//             total:         b.total,
//             subtotal:      b.subtotal,
//             breakdown:     b.breakdown,
//             billingPeriod: b.billingPeriod,
//             dueDate:       b.dueDate,
//             paidAt:        b.paidAt,
//             paidAmount:    b.paidAmount,
//             paymentMethod: b.paymentMethod,
//             createdAt:     b.createdAt,
//             updatedAt:     b.updatedAt,
//         }));
 
//         const total = await TenantBilling.distinct('tenantId').then(ids => ids.length);
 
//         res.json({
//             success: true,
//             data: {
//                 billings: shaped,
//                 pagination: {
//                     total,
//                     page: Number(page),
//                     pages: Math.ceil(total / limit)
//                 }
//             }
//         });
 
//     } catch (error) {
//         console.error('Error fetching all billings:', error);
//         res.status(500).json({
//             success: false,
//             message: 'Error fetching billings',
//             error: error.message
//         });
//     }
// };
exports.getTenantBillings = async (req, res, next) => {
  try {
    const billings = await TenantBilling.find().sort({ 'billingPeriod.year': -1, 'billingPeriod.month': -1 });
    
    res.json({
      success: true,
      data: billings
    });
  } catch (error) {
    next(error);
  }
};

exports.generateBilling = async (req, res, next) => {
  try {
    const { tenantId, month, year } = req.body;
    
    const billing = await billingService.generateTenantBilling(
      tenantId,
      month,
      year,
      req.user._id
    );
    
    res.status(201).json({
      success: true,
      message: 'Billing generated successfully',
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.getBillingById = async (req, res, next) => {
  try {
    const billing = await TenantBilling.findById(req.params.id)
      .populate('tenantId');
    
    res.json({
      success: true,
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.updateBillingStatus = async (req, res, next) => {
  try {
    const { status } = req.body;
    
    const billing = await TenantBilling.findByIdAndUpdate(
      req.params.id,
      { 
        status,
        ...(status === 'paid' && { paidAt: new Date() })
      },
      { new: true }
    );
    
    res.json({
      success: true,
      message: 'Billing status updated',
      data: billing
    });
  } catch (error) {
    next(error);
  }
};

exports.sendInvoice = async (req, res, next) => {
  try {
    const billing = await TenantBilling.findById(req.params.id)
      .populate('tenantId');
    
    await billingService.sendTenantInvoice(billing);
    
    res.json({
      success: true,
      message: 'Invoice sent successfully'
    });
  } catch (error) {
    next(error);
  }
};
