// controllers/staff/activity.controller.js
const ActivityLog = require("../../models/Activity");
const ApiError = require("../../utils/ApiError");
const Child = require("../../models/Child");
const StaffProfile = require("../../models/Staff");

/**
 * Helper function to get staff's classroom
 */
const getStaffClassroom = async (userId, tenantId) => {
  const staffProfile = await StaffProfile.findOne({
    userId,
    tenantId,
    status: "active",
  });

  if (!staffProfile) {
    throw new ApiError(404, "Staff profile not found");
  }

  if (!staffProfile.classroom) {
    throw new ApiError(403, "No classroom assigned to this staff member");
  }

  return staffProfile.classroom;
};

/**
 * Verify child belongs to staff's classroom
 */
const verifyChildInClassroom = async (childId, staffClassroomId, tenantId) => {
  const child = await Child.findOne({
    _id: childId,
    tenantId,
    "classroom.current": staffClassroomId,
    status: "active",
  });

  if (!child) {
    throw new ApiError(404, "Child not found in your classroom or not active");
  }

  return child;
};

// ======================== CREATE ========================
/**
 * Creates OR updates the activity log for a child on a specific day.
 * Staff can only create logs for children in their classroom.
 */

const normalizeMealTime = (meal, baseDate) => {
  if (meal.time) return meal;

  return {
    ...meal,
    time: baseDate || new Date(),
  };
};

exports.createActivityLog = async (req, res, next) => {
  try {
    console.log(">>>>>>>>> act", req.body);
    const { childId, ...rest } = req.body;

    // 1️⃣ Validate childId present
    if (!childId) {
      return next(new ApiError(400, "childId is required"));
    }

    // 2️⃣ Get staff's classroom
    const staffClassroomId = await getStaffClassroom(
      req.user._id,
      req.tenantId,
    );

    // 3️⃣ Verify child belongs to staff's classroom
    const child = await verifyChildInClassroom(
      childId,
      staffClassroomId,
      req.tenantId,
    );

    // 4️⃣ Parse date range
    const start = new Date(rest.date || Date.now());
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);

    // 5️⃣ Check if log already exists
    const existing = await ActivityLog.findOne({
      tenantId: req.tenantId,
      childId,
      date: { $gte: start, $lte: end },
    });

    // 6️⃣ Parse and normalize data
    const parseIfString = (value) => {
      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch (e) {
          return value;
        }
      }
      return value;
    };

    let meals = parseIfString(rest.meals);
    let activities = parseIfString(rest.activities);
    let naps = parseIfString(rest.naps);
    let diaperChanges = parseIfString(rest.diaperChanges);

    // meals = Array.isArray(meals) ? meals : [];
    const baseDate = rest.date ? new Date(rest.date) : new Date();

    meals = Array.isArray(meals)
      ? meals.map((meal) => normalizeMealTime(meal, baseDate))
      : [];
    activities = Array.isArray(activities) ? activities : [];
    naps = Array.isArray(naps) ? naps : [];
    diaperChanges = Array.isArray(diaperChanges) ? diaperChanges : [];

    let mood = rest.mood;
    if (mood?.overall) {
      mood = {
        ...mood,
        overall: mood.overall.toLowerCase(),
      };
    }

    // 7️⃣ IF LOG EXISTS → UPDATE (append to arrays)
    if (existing) {
      const updates = {
        $push: {},
        $set: {},
      };

      if (meals.length > 0) {
        updates.$push.meals = { $each: meals };
      }

      if (activities.length > 0) {
        updates.$push.activities = { $each: activities };
      }

      if (naps.length > 0) {
        updates.$push.naps = { $each: naps };
      }

      if (diaperChanges.length > 0) {
        updates.$push.diaperChanges = { $each: diaperChanges };
      }

      if (mood) {
        updates.$set.mood = mood;
      }

      if (rest.notes) {
        updates.$set.notes = existing.notes
          ? `${existing.notes}\n${rest.notes}`
          : rest.notes;
      }

      if (rest.milestones?.length > 0) {
        updates.$push.milestones = { $each: rest.milestones };
      }

      if (rest.supplies) {
        updates.$set.supplies = {
          ...existing.supplies?.toObject?.(),
          ...rest.supplies,
        };
      }

      if (rest.healthObservations?.length > 0) {
        updates.$push.healthObservations = { $each: rest.healthObservations };
      }

      if (rest.photos?.length > 0) {
        updates.$push.photos = { $each: rest.photos };
      }

      if (Object.keys(updates.$push).length === 0) delete updates.$push;
      if (Object.keys(updates.$set).length === 0) delete updates.$set;

      const updatedLog = await ActivityLog.findByIdAndUpdate(
        existing._id,
        updates,
        { new: true, runValidators: true },
      );

      return res.status(200).json({
        success: true,
        message: "Activity log updated successfully",
        data: updatedLog,
      });
    }

    // 8️⃣ IF NO LOG EXISTS → CREATE NEW
    const payload = {
      date: rest.date || start,
      notes: rest.notes,
      milestones: rest.milestones,
      supplies: rest.supplies,
      healthObservations: rest.healthObservations,
      photos: rest.photos,
      meals,
      activities,
      naps,
      diaperChanges,
      mood,
      tenantId: req.tenantId,
      childId: child._id,
      recordedBy: req.user._id,
    };

    console.log(">>>>>>>>> Creating new log", JSON.stringify(payload, null, 2));

    const log = await ActivityLog.create(payload);

    res.status(201).json({
      success: true,
      message: "Activity log created successfully",
      data: log,
    });
  } catch (err) {
    console.error(">>>>>>>>> Error creating activity log:", err);
    next(err);
  }
};

// ======================== UPDATE ========================
/**
 * Updates the entire activity log (staff can only update their classroom logs)
 */
exports.updateActivityLog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { childId, ...rest } = req.body;

    if (!childId) return next(new ApiError(400, "childId is required"));

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(
      req.user._id,
      req.tenantId,
    );

    // Verify child belongs to staff's classroom
    const child = await verifyChildInClassroom(
      childId,
      staffClassroomId,
      req.tenantId,
    );

    // Parse and normalize data
    const parseIfString = (value) => {
      if (typeof value === "string") {
        try {
          return JSON.parse(value);
        } catch (e) {
          return value;
        }
      }
      return value;
    };

    let meals = parseIfString(rest.meals);
    let activities = parseIfString(rest.activities);
    let naps = parseIfString(rest.naps);
    let diaperChanges = parseIfString(rest.diaperChanges);

    // meals = Array.isArray(meals) ? meals : [];
    const baseDate = rest.date ? new Date(rest.date) : new Date();

    meals = Array.isArray(meals)
      ? meals.map((meal) => normalizeMealTime(meal, baseDate))
      : [];
    activities = Array.isArray(activities) ? activities : [];
    naps = Array.isArray(naps) ? naps : [];
    diaperChanges = Array.isArray(diaperChanges) ? diaperChanges : [];

    let mood = rest.mood;
    if (mood?.overall) {
      mood = {
        ...mood,
        overall: mood.overall.toLowerCase(),
      };
    }

    const payload = {
      date: rest.date,
      notes: rest.notes,
      milestones: rest.milestones,
      supplies: rest.supplies,
      healthObservations: rest.healthObservations,
      photos: rest.photos,
      meals,
      activities,
      naps,
      diaperChanges,
      mood,
    };

    const updatedLog = await ActivityLog.findOneAndUpdate(
      { _id: id, tenantId: req.tenantId, childId: child._id },
      payload,
      { new: true, runValidators: true },
    );

    if (!updatedLog) return next(new ApiError(404, "Activity log not found"));

    res.status(200).json({ success: true, data: updatedLog });
  } catch (err) {
    console.error(">>>>>>>>> Error updating activity log:", err);
    next(err);
  }
};

// ======================== GET LOGS ========================
/**
 * Get activity logs for staff's classroom on a specific date
 */
exports.getActivityLogs = async (req, res, next) => {
  try {
    const { classroomId, date } = req.query;
    const tenantId = req.tenantId;

    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(req.user._id, tenantId);

    // Verify requested classroom matches staff's classroom
    if (classroomId && classroomId !== staffClassroomId.toString()) {
      return next(
        new ApiError(
          403,
          "You can only access logs for your assigned classroom",
        ),
      );
    }

    const targetDate = date ? new Date(date) : new Date();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);

    const children = await Child.find({
      tenantId,
      status: "active",
      "classroom.current": staffClassroomId,
    }).select("profile.firstName profile.lastName profile.avatar");

    if (!children.length) {
      return res.json({
        success: true,
        date: targetDate,
        classroomId: staffClassroomId,
        logs: [],
      });
    }

    const childIds = children.map((c) => c._id);

    const logs = await ActivityLog.find({
      tenantId,
      childId: { $in: childIds },
      date: { $gte: start, $lte: end },
    });

    const logMap = new Map();
    logs.forEach((log) => {
      logMap.set(log.childId.toString(), log);
    });

    const response = children.map((child) => {
      const log = logMap.get(child._id.toString());

      return {
        _id: log?._id || null,
        childId: child._id,
        childName: `${child.profile.firstName} ${child.profile.lastName}`,
        childAvatar: child.profile.avatar || null,
        hasLog: !!log,
        ...(log && {
          date: log.date,
          meals: log.meals || [],
          naps: log.naps || [],
          diaperChanges: log.diaperChanges || [],
          activities: log.activities || [],
          mood: log.mood || {},
          milestones: log.milestones || [],
          supplies: log.supplies || {},
          healthObservations: log.healthObservations || [],
          photos: log.photos || [],
          notes: log.notes || "",
          recordedBy: log.recordedBy,
          createdAt: log.createdAt,
          updatedAt: log.updatedAt,
        }),
      };
    });

    res.json({
      success: true,
      date: start,
      classroomId: staffClassroomId,
      logs: response,
    });
  } catch (err) {
    next(err);
  }
};

// ======================== GET BY ID ========================
exports.getActivityLogById = async (req, res, next) => {
  try {
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(
      req.user._id,
      req.tenantId,
    );

    const log = await ActivityLog.findById(req.params.id)
      .populate("childId", "firstName lastName dateOfBirth classroom")
      .populate("recordedBy", "profile");

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    // Verify log's child is in staff's classroom
    if (
      log.childId?.classroom?.current?.toString() !==
      staffClassroomId.toString()
    ) {
      return next(
        new ApiError(403, "You don't have access to this activity log"),
      );
    }

    res.json({
      success: true,
      data: log,
    });
  } catch (err) {
    next(err);
  }
};

// ======================== DELETE ========================
exports.deleteActivityLog = async (req, res, next) => {
  try {
    // Get staff's classroom
    const staffClassroomId = await getStaffClassroom(
      req.user._id,
      req.tenantId,
    );

    const log = await ActivityLog.findById(req.params.id).populate(
      "childId",
      "classroom",
    );

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    // Verify log's child is in staff's classroom
    if (
      log.childId?.classroom?.current?.toString() !==
      staffClassroomId.toString()
    ) {
      return next(
        new ApiError(403, "You don't have access to delete this activity log"),
      );
    }

    await ActivityLog.findByIdAndDelete(req.params.id);

    res.json({
      success: true,
      message: "Activity log deleted",
    });
  } catch (err) {
    next(err);
  }
};

// ======================== REPORT DATA ========================
exports.getActivityReportData = async ({
  tenantId,
  childIds,
  classroomIds,
  dateRange,
  staffUserId, // ✅ Pass staff userId to verify access
}) => {
  // Verify staff has access to the requested classroom
  if (staffUserId) {
    const staffClassroomId = await getStaffClassroom(staffUserId, tenantId);

    // If classroomIds provided, verify staff owns it
    if (classroomIds?.length) {
      const hasAccess = classroomIds.some(
        (id) => id.toString() === staffClassroomId.toString(),
      );
      if (!hasAccess) {
        throw new ApiError(
          403,
          "You don't have access to this classroom's data",
        );
      }
    }
  }

  const query = {
    tenantId,
    date: {
      $gte: new Date(dateRange.startDate),
      $lte: new Date(dateRange.endDate),
    },
  };

  if (childIds?.length) {
    query.childId = { $in: childIds };
  } else if (classroomIds?.length) {
    const children = await Child.find({
      tenantId,
      "classroom.current": { $in: classroomIds },
    }).select("_id");

    query.childId = { $in: children.map((c) => c._id) };
  }

  const logs = await ActivityLog.find(query)
    .populate({
      path: "childId",
      select: "profile.firstName profile.lastName classroom.current",
      populate: {
        path: "classroom.current",
        select: "name",
      },
    })
    .populate("recordedBy", "firstName lastName role")
    .sort({ date: 1 });

  const stats = logs.reduce(
    (acc, log) => {
      acc.totalDays++;
      acc.meals += log.meals?.length || 0;
      acc.naps += log.naps?.length || 0;
      acc.activities += log.activities?.length || 0;
      acc.diapers += log.diaperChanges?.length || 0;
      return acc;
    },
    { totalDays: 0, meals: 0, naps: 0, activities: 0, diapers: 0 },
  );

  return {
    logs,
    stats,
    summary: {
      avgActivitiesPerDay: stats.totalDays
        ? (stats.activities / stats.totalDays).toFixed(1)
        : 0,
    },
  };
};

exports.getActivityLogsParent = async (req, res, next) => {
  try {
    const { classroomId, childId, date } = req.query;
    const tenantId = req.user.tenantId;

    if (!classroomId && !childId) {
      return next(
        new ApiError(400, "Either classroomId or childId is required"),
      );
    }

    const targetDate = date ? new Date(date) : new Date();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);

    let children = [];

    // ===============================
    // MODE 1: CHILD-BASED (PARENT)
    // ===============================
    if (childId) {
      const child = await Child.findOne({
        _id: childId,
        tenantId,
        status: "active",
      }).select("profile.firstName profile.lastName profile.avatar");

      if (!child) {
        return res.json({
          success: true,
          date: targetDate,
          logs: [],
        });
      }

      children = [child];
    }

    // ===============================
    // MODE 2: CLASSROOM-BASED (STAFF)
    // ===============================
    if (classroomId) {
      children = await Child.find({
        tenantId,
        status: "active",
        "classroom.current": classroomId,
      }).select("profile.firstName profile.lastName profile.avatar");
    }

    const childIds = children.map((c) => c._id);
    console.log("children >>", children);
    console.log("childIds >>", childIds);
    const logs = await ActivityLog.find({
      tenantId,
      childId: { $in: childIds },
      date: { $gte: start, $lte: end },
    });
    console.log("logs >>>", logs);
    const logMap = new Map();
    logs.forEach((log) => {
      logMap.set(log.childId.toString(), log);
    });

    console.log("logs are herrrr", logs);
    console.log("logMap herrrr", logMap);
    const response = children.map((child) => {
      const log = logMap.get(child._id.toString());
      console.log("log herrrr", log);
      return {
        _id: log?._id || null,
        childId: child._id,
        childName: `${child.profile.firstName} ${child.profile.lastName}`,
        childAvatar: child.profile.avatar || null,
        hasLog: !!log,
        ...(log && {
          date: log.date,
          meals: log.meals || [],
          naps: log.naps || [],
          diaperChanges: log.diaperChanges || [],
          activities: log.activities || [],
          mood: log.mood || {},
          milestones: log.milestones || [],
          supplies: log.supplies || {},
          healthObservations: log.healthObservations || [],
          photos: log.photos || [],
          notes: log.notes || "",
          recordedBy: log.recordedBy,
          createdAt: log.createdAt,
          updatedAt: log.updatedAt,
        }),
      };
    });

    res.json({
      success: true,
      date: start,
      classroomId: classroomId || null,
      childId: childId || null,
      logs: response,
    });
  } catch (err) {
    next(err);
  }
};

exports.getActivityLogsParentDashboard = async (req, res, next) => {
  try {
    const { childId } = req.query;
    const tenantId = req.user.tenantId;

    if (!childId) {
      return next(
        new ApiError(400, "childId is required"),
      );
    }

    // Use today's date
    const targetDate = new Date();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);

    // Fetch the child
    const child = await Child.findOne({
      _id: childId,
      tenantId,
      status: "active",
    }).select("profile.firstName profile.lastName profile.avatar");

    if (!child) {
      return res.json({
        success: true,
        date: targetDate,
        logs: [],
      });
    }

    // Fetch logs for this child today
    const logs = await ActivityLog.find({
      tenantId,
      childId: child._id,
      // date: { $gte: start },
    });
    console.log("child herrrrrrrrrr >>>", child);  
    console.log("logs herrrrrrrrrr >>>", logs);  
    const log = logs[0]; // Assuming one log per day per child

    const response = {
      _id: log?._id || null,
      childId: child._id,
      childName: `${child.profile.firstName} ${child.profile.lastName}`,
      childAvatar: child.profile.avatar || null,
      hasLog: !!log,
      ...(log && {
        date: log.date,
        meals: log.meals || [],
        naps: log.naps || [],
        diaperChanges: log.diaperChanges || [],
        activities: log.activities || [],
        mood: log.mood || {},
        milestones: log.milestones || [],
        supplies: log.supplies || {},
        healthObservations: log.healthObservations || [],
        photos: log.photos || [],
        notes: log.notes || "",
        recordedBy: log.recordedBy,
        createdAt: log.createdAt,
        updatedAt: log.updatedAt,
      }),
    };

    res.json({
      success: true,
      date: start,
      childId: childId,
      logs: [response],
    });
  } catch (err) {
    next(err);
  }
};
