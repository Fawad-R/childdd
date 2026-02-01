const { default: mongoose } = require("mongoose");
const ParentInvoice = require("../../models/Billing");
const Child = require("../../models/Child");
const Classroom = require("../../models/Classroom");
const Plan = require("../../models/Plan");
const User = require("../../models/User");
const ApiError = require("../../utils/ApiError");

/**
 * @desc    Get all invoices for a tenant
 * @route   GET /api/admin/invoices
 * @access  Admin
 */
// exports.getAllInvoices = async (req, res, next) => {
//   try {
//     const tenantId = req.user.tenantId;
//     const {
//       status,
//       childId,
//       parentId,
//       startDate,
//       endDate,
//       page = 1,
//       limit = 10,
//     } = req.query;

//     // Build filter
//     const filter = { tenantId };
//     if (status) filter.status = status;
//     if (childId) filter.childId = childId;
//     if (parentId) filter.parentId = parentId;
//     if (startDate || endDate) {
//       filter.dueDate = {};
//       if (startDate) filter.dueDate.$gte = new Date(startDate);
//       if (endDate) filter.dueDate.$lte = new Date(endDate);
//     }

//     // Pagination
//     const skip = (page - 1) * limit;

//     const invoices = await ParentInvoice.find(filter)
//       .populate("childId", "profile.firstName profile.lastName classroom.current billingInfo")
//       .populate("parentId", "profile.firstName profile.lastName email")
//       .sort({ createdAt: -1 })
//       .skip(skip)
//       .limit(parseInt(limit));

//     // Populate classroom and plan from child
//     const populatedInvoices = await Promise.all(
//       invoices.map(async (invoice) => {
//         const invoiceObj = invoice.toObject();
        
//         // Get classroom info from child
//         if (invoice.childId?.classroom?.current) {
//           const classroom = await Classroom.findById(invoice.childId.classroom.current).select("grade");
//           invoiceObj.classroom = classroom;
//         }

//         // Get plan info from child
//         if (invoice.childId?.billingInfo?.planId) {
//           const plan = await Plan.findById(invoice.childId.billingInfo.planId).select("planName planType");
//           invoiceObj.plan = plan;
//         }

//         return invoiceObj;
//       })
//     );

//     const total = await ParentInvoice.countDocuments(filter);

//     res.status(200).json({
//       success: true,
//       data: populatedInvoices,
//       pagination: {
//         total,
//         page: parseInt(page),
//         pages: Math.ceil(total / limit),
//       },
//     });
//   } catch (error) {
//     next(error);
//   }
// };

/**
 * @desc    Get single invoice by ID
 * @route   GET /api/admin/invoices/:id
 * @access  Admin
 */
// exports.getInvoiceById = async (req, res, next) => {
//   try {
//     const tenantId = req.user.tenantId;
//     const invoiceId = req.params.id;

//     const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId })
//       .populate("childId", "profile.firstName profile.lastName profile.dateOfBirth classroom.current billingInfo")
//       .populate("parentId", "profile.firstName profile.lastName email profile.phone");

//     if (!invoice) {
//       return next(new ApiError(404, "Invoice not found"));
//     }

//     const invoiceObj = invoice.toObject();

//     // Get classroom info from child
//     if (invoice.childId?.classroom?.current) {
//       const classroom = await Classroom.findById(invoice.childId.classroom.current).select("name");
//       invoiceObj.classroom = classroom;
//     }

//     // Get plan info from child
//     if (invoice.childId?.billingInfo?.planId) {
//       const plan = await Plan.findById(invoice.childId.billingInfo.planId).select("planName planType feeAmount billingCycle");
//       invoiceObj.plan = plan;
//     }

//     res.status(200).json({
//       success: true,
//       data: invoiceObj,
//     });
//   } catch (error) {
//     next(error);
//   }
// };

/**
 * @desc    Get data for invoice creation modal
 * @route   GET /api/admin/invoices/modal-data
 * @access  Admin
 */
exports.getInvoiceModalData = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;

    // Get all active classrooms
    const classrooms = await Classroom.find({
      tenantId,
      // status: "active",
    });

    res.status(200).json({
      success: true,
      data: {
        classrooms,
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get children by classroom
 * @route   GET /api/admin/invoices/children/:classroomId
 * @access  Admin
 */
exports.getChildrenByClassroom = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const classroomId = req.params.classroomId;

    const children = await Child.find({
      tenantId,
      "classroom.current": classroomId,
      status: "active",
    })
      .populate("parents.userId", "profile.firstName profile.lastName email")
      .populate("billingInfo.planId", "planName planType feeAmount billingCycle")
      .select("profile.firstName profile.lastName parents billingInfo");

    res.status(200).json({
      success: true,
      data: children,
    });
  } catch (error) {
    next(error);
  }
};

// ============================================================================
// UPDATED CREATE INVOICE CONTROLLER
// ============================================================================
/**
 * @desc    Create a new invoice
 * @route   POST /api/admin/invoices
 * @access  Admin
 */
exports.createInvoice = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const userId = req.user._id;

    const {
      childId,
      parentId,
      planId, // ✅ NEW: Accept planId from request
      amount,
      dueDate,
      status,
      notes,
      billingPeriod,
      lineItems,
      discount,
      tax,
    } = req.body;

    // ✅ UPDATED: Validation includes planId
    if (!childId || !parentId || !planId || !amount || !dueDate) {
      return next(
        new ApiError(400, "Child, parent, plan, amount, and due date are required")
      );
    }

    // Verify child exists and belongs to tenant
    const child = await Child.findOne({ _id: childId, tenantId })
      .populate("billingInfo.planId", "planName feeAmount");

    if (!child) {
      return next(new ApiError(404, "Child not found"));
    }

    // ✅ NEW: Verify plan exists and belongs to tenant
    const plan = await Plan.findOne({ _id: planId, tenantId });
    if (!plan) {
      return next(new ApiError(404, "Plan not found"));
    }

    // Verify parent exists and is linked to child
    const isParentLinked = child.parents.some(
      (p) => p.userId.toString() === parentId
    );
    if (!isParentLinked) {
      return next(new ApiError(400, "Parent is not linked to this child"));
    }

    // Create line items if not provided
    let invoiceLineItems = lineItems;
    if (!invoiceLineItems || invoiceLineItems.length === 0) {
      invoiceLineItems = [
        {
          description: plan.planName || "Tuition Fee",
          quantity: 1,
          rate: amount,
          amount: amount,
          category: "tuition",
        },
      ];
    }

    // Set billing period if not provided
    let invoiceBillingPeriod = billingPeriod;
    if (!invoiceBillingPeriod) {
      const startDate = new Date();
      const endDate = new Date(startDate);
      endDate.setMonth(endDate.getMonth() + 1);
      invoiceBillingPeriod = { startDate, endDate };
    }

    // ✅ UPDATED: Create invoice with planId
    const newInvoice = await ParentInvoice.create({
      tenantId,
      childId,
      parentId,
      planId, // ✅ NEW: Store plan reference
      billingPeriod: invoiceBillingPeriod,
      lineItems: invoiceLineItems,
      subtotal: amount,
      tax: tax || { rate: 0, amount: 0 },
      discount: discount || { amount: 0 },
      total: amount,
      dueDate: new Date(dueDate),
      status: status || "pending",
      notes,
      generatedBy: userId,
    });
    
    console.log('newInvoice >>>>>>>> ', newInvoice);

    // ✅ UPDATED: Populate includes planId
    const populatedInvoice = await ParentInvoice.findById(newInvoice._id)
      .populate("childId", "profile.firstName profile.lastName classroom.current billingInfo")
      .populate("parentId", "profile.firstName profile.lastName email")
      .populate("planId", "planName planType feeAmount billingCycle"); // ✅ NEW

    const invoiceObj = populatedInvoice.toObject();

    // Get classroom info
    if (populatedInvoice.childId?.classroom?.current) {
      const classroom = await Classroom.findById(populatedInvoice.childId.classroom.current).select("name");
      invoiceObj.classroom = classroom;
    }

    // ✅ REMOVED: No need to fetch plan separately - already populated
    // Plan info is now directly available via invoiceObj.planId

    res.status(201).json({
      success: true,
      message: "Invoice created successfully",
      data: invoiceObj,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get all invoices for a tenant
 * @route   GET /api/admin/invoices
 * @access  Admin
 */
exports.getAllInvoices = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const {
      status,
      childId,
      parentId,
      startDate,
      endDate,
      page = 1,
      limit = 10,
    } = req.query;

    // Build filter
    const filter = { tenantId };
    if (status) filter.status = status;
    if (childId) filter.childId = childId;
    if (parentId) filter.parentId = parentId;
    if (startDate || endDate) {
      filter.dueDate = {};
      if (startDate) filter.dueDate.$gte = new Date(startDate);
      if (endDate) filter.dueDate.$lte = new Date(endDate);
    }

    // Pagination
    const skip = (page - 1) * limit;

    // ✅ UPDATED: Add planId population
    const invoices = await ParentInvoice.find(filter)
      .populate("childId", "profile.firstName profile.lastName classroom.current billingInfo")
      .populate("parentId", "profile.firstName profile.lastName email")
      .populate("planId", "planName planType feeAmount billingCycle") // ✅ NEW
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(parseInt(limit));

    // Populate classroom from child
    const populatedInvoices = await Promise.all(
      invoices.map(async (invoice) => {
        const invoiceObj = invoice.toObject();
        
        // Get classroom info from child
        if (invoice.childId?.classroom?.current) {
          const classroom = await Classroom.findById(invoice.childId.classroom.current).select("grade");
          invoiceObj.classroom = classroom;
        }

        // ✅ REMOVED: No need to fetch plan separately - already populated
        // Plan is now available directly at invoiceObj.planId

        return invoiceObj;
      })
    );

    const total = await ParentInvoice.countDocuments(filter);

    res.status(200).json({
      success: true,
      data: populatedInvoices,
      pagination: {
        total,
        page: parseInt(page),
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single invoice by ID
 * @route   GET /api/admin/invoices/:id
 * @access  Admin
 */
exports.getInvoiceById = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const invoiceId = req.params.id;

    // ✅ UPDATED: Add planId population
    const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId })
      .populate("childId", "profile.firstName profile.lastName profile.dateOfBirth classroom.current billingInfo")
      .populate("parentId", "profile.firstName profile.lastName email profile.phone")
      .populate("planId", "planName planType feeAmount billingCycle"); // ✅ NEW

    if (!invoice) {
      return next(new ApiError(404, "Invoice not found"));
    }

    const invoiceObj = invoice.toObject();

    // Get classroom info from child
    if (invoice.childId?.classroom?.current) {
      const classroom = await Classroom.findById(invoice.childId.classroom.current).select("name");
      invoiceObj.classroom = classroom;
    }

    // ✅ REMOVED: No need to fetch plan separately - already populated
    // Plan is now available directly at invoiceObj.planId

    res.status(200).json({
      success: true,
      data: invoiceObj,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an invoice
 * @route   PUT /api/admin/invoices/:id
 * @access  Admin
 */
exports.updateInvoice = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const invoiceId = req.params.id;

    const {
      planId, // ✅ NEW: Allow updating planId
      amount,
      dueDate,
      status,
      paidAt,
      paymentMethod,
      notes,
      lineItems,
      discount,
      tax,
      billingPeriod,
    } = req.body;

    // Find invoice
    const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId });

    if (!invoice) {
      return next(new ApiError(404, "Invoice not found"));
    }

    // ✅ NEW: Verify plan if being updated
    if (planId) {
      const plan = await Plan.findOne({ _id: planId, tenantId });
      if (!plan) {
        return next(new ApiError(404, "Plan not found"));
      }
      invoice.planId = planId;
    }

    // Update fields
    if (amount !== undefined) {
      invoice.subtotal = parseFloat(amount);
      invoice.total = parseFloat(amount);
    }
    if (dueDate) invoice.dueDate = new Date(dueDate);
    if (status) invoice.status = status;
    if (paidAt) invoice.paidAt = new Date(paidAt);
    if (paymentMethod) invoice.paymentMethod = paymentMethod;
    if (notes !== undefined) invoice.notes = notes;
    if (lineItems) invoice.lineItems = lineItems;
    if (discount) invoice.discount = discount;
    if (tax) invoice.tax = tax;
    if (billingPeriod) invoice.billingPeriod = billingPeriod;

    await invoice.save();

    // ✅ UPDATED: Populate includes planId
    const populatedInvoice = await ParentInvoice.findById(invoice._id)
      .populate("childId", "profile.firstName profile.lastName classroom.current billingInfo")
      .populate("parentId", "profile.firstName profile.lastName email")
      .populate("planId", "planName planType feeAmount billingCycle"); // ✅ NEW

    const invoiceObj = populatedInvoice.toObject();

    // Get classroom info
    if (populatedInvoice.childId?.classroom?.current) {
      const classroom = await Classroom.findById(populatedInvoice.childId.classroom.current).select("name");
      invoiceObj.classroom = classroom;
    }

    // ✅ REMOVED: No need to fetch plan separately - already populated
    // Plan is now available directly at invoiceObj.planId

    res.status(200).json({
      success: true,
      message: "Invoice updated successfully",
      data: invoiceObj,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update an invoice
 * @route   PUT /api/admin/invoices/:id
 * @access  Admin
 */
// exports.updateInvoice = async (req, res, next) => {
//   try {
//     const tenantId = req.user.tenantId;
//     const invoiceId = req.params.id;

//     const {
//       amount,
//       dueDate,
//       status,
//       paidAt,
//       paymentMethod,
//       notes,
//       lineItems,
//       discount,
//       tax,
//       billingPeriod,
//     } = req.body;

//     // Find invoice
//     const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId });

//     if (!invoice) {
//       return next(new ApiError(404, "Invoice not found"));
//     }

//     // Update fields
//     if (amount !== undefined) {
//       invoice.subtotal = parseFloat(amount);
//       invoice.total = parseFloat(amount);
//     }
//     if (dueDate) invoice.dueDate = new Date(dueDate);
//     if (status) invoice.status = status;
//     if (paidAt) invoice.paidAt = new Date(paidAt);
//     if (paymentMethod) invoice.paymentMethod = paymentMethod;
//     if (notes !== undefined) invoice.notes = notes;
//     if (lineItems) invoice.lineItems = lineItems;
//     if (discount) invoice.discount = discount;
//     if (tax) invoice.tax = tax;
//     if (billingPeriod) invoice.billingPeriod = billingPeriod;

//     await invoice.save();

//     // Populate the response
//     const populatedInvoice = await ParentInvoice.findById(invoice._id)
//       .populate("childId", "profile.firstName profile.lastName classroom.current billingInfo")
//       .populate("parentId", "profile.firstName profile.lastName email");

//     const invoiceObj = populatedInvoice.toObject();

//     // Get classroom info
//     if (populatedInvoice.childId?.classroom?.current) {
//       const classroom = await Classroom.findById(populatedInvoice.childId.classroom.current).select("name");
//       invoiceObj.classroom = classroom;
//     }

//     // Get plan info
//     if (populatedInvoice.childId?.billingInfo?.planId) {
//       const plan = await Plan.findById(populatedInvoice.childId.billingInfo.planId).select("planName planType");
//       invoiceObj.plan = plan;
//     }

//     res.status(200).json({
//       success: true,
//       message: "Invoice updated successfully",
//       data: invoiceObj,
//     });
//   } catch (error) {
//     next(error);
//   }
// };

/**
 * @desc    Delete an invoice
 * @route   DELETE /api/admin/invoices/:id
 * @access  Admin
 */
exports.deleteInvoice = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const invoiceId = req.params.id;

    // Find invoice
    const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId });

    if (!invoice) {
      return next(new ApiError(404, "Invoice not found"));
    }

    // Don't allow deletion of paid invoices
    if (invoice.status === "paid") {
      return next(
        new ApiError(400, "Cannot delete paid invoices. Please cancel instead.")
      );
    }

    // Delete invoice
    await ParentInvoice.deleteOne({ _id: invoiceId });

    res.status(200).json({
      success: true,
      message: "Invoice deleted successfully",
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Mark invoice as paid
 * @route   PATCH /api/admin/invoices/:id/mark-paid
 * @access  Admin
 */
exports.markInvoiceAsPaid = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;
    const invoiceId = req.params.id;
    const { paymentMethod, transactionId, paymentDate } = req.body;

    const invoice = await ParentInvoice.findOne({ _id: invoiceId, tenantId });

    if (!invoice) {
      return next(new ApiError(404, "Invoice not found"));
    }

    invoice.status = "paid";
    invoice.paidAt = paymentDate ? new Date(paymentDate) : new Date();
    invoice.paidAmount = invoice.total;
    invoice.paymentMethod = paymentMethod || "cash";
    if (transactionId) {
      invoice.stripePaymentIntentId = transactionId;
    }

    await invoice.save();

    res.status(200).json({
      success: true,
      message: "Invoice marked as paid",
      data: invoice,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get invoice statistics
 * @route   GET /api/admin/invoices/stats
 * @access  Admin
 */
exports.getInvoiceStats = async (req, res, next) => {
  try {
    const tenantId = req.user.tenantId;

    const stats = await ParentInvoice.aggregate([
      { $match: { tenantId: new mongoose.Types.ObjectId(tenantId) } },
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
          totalAmount: { $sum: "$total" },
        },
      },
    ]);

    const totalInvoices = await ParentInvoice.countDocuments({ tenantId });
    const totalRevenue = await ParentInvoice.aggregate([
      {
        $match: {
          tenantId: new mongoose.Types.ObjectId(tenantId),
          status: "paid",
        },
      },
      { $group: { _id: null, total: { $sum: "$total" } } },
    ]);

    const overdueInvoices = await ParentInvoice.countDocuments({
      tenantId,
      status: "overdue",
    });

    res.status(200).json({
      success: true,
      data: {
        totalInvoices,
        overdueInvoices,
        totalRevenue: totalRevenue[0]?.total || 0,
        stats,
      },
    });
  } catch (error) {
    next(error);
  }
};

module.exports = exports;