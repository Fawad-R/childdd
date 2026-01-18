const ActivityLog = require("../../models/Activity");
const ApiError = require("../../utils/ApiError");

const Child = require("../../models/Child");

// ======================== CREATE ========================

/**
 * Creates OR updates the activity log for a child on a specific day.
 * If log exists, it MERGES/APPENDS the new data to existing arrays.
 * This allows multiple meals, naps, activities per day in ONE document.
 */
exports.createActivityLog = async (req, res, next) => {
  try {
    console.log(">>>>>>>>> act", req.body);
    const { childId, ...rest } = req.body;

    // 1️⃣ Validate childId present
    if (!childId) {
      return next(new ApiError(400, "childId is required"));
    }

    // 2️⃣ Validate child belongs to this tenant
    const child = await Child.findOne({
      _id: childId,
      tenantId: req.tenantId,
      status: "active",
    });

    if (!child) {
      return next(new ApiError(404, "Child not found or not in tenant"));
    }

    // 3️⃣ Parse date range
    const start = new Date(rest.date || Date.now());
    start.setHours(0, 0, 0, 0);
    const end = new Date(start);
    end.setHours(23, 59, 59, 999);

    // 4️⃣ Check if log already exists
    const existing = await ActivityLog.findOne({
      tenantId: req.tenantId,
      childId,
      date: { $gte: start, $lte: end },
    });

    // 5️⃣ Parse and normalize data
    const parseIfString = (value) => {
      if (typeof value === 'string') {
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

    meals = Array.isArray(meals) ? meals : [];
    activities = Array.isArray(activities) ? activities : [];
    naps = Array.isArray(naps) ? naps : [];
    diaperChanges = Array.isArray(diaperChanges) ? diaperChanges : [];

    let mood = rest.mood;
    if (mood?.overall) {
      mood = {
        ...mood,
        overall: mood.overall.toLowerCase()
      };
    }

    // 6️⃣ IF LOG EXISTS → UPDATE (append to arrays)
    if (existing) {
      // Append new items to existing arrays
      const updates = {
        $push: {},
        $set: {}
      };

      // Add new meals
      if (meals.length > 0) {
        updates.$push.meals = { $each: meals };
      }

      // Add new activities
      if (activities.length > 0) {
        updates.$push.activities = { $each: activities };
      }

      // Add new naps
      if (naps.length > 0) {
        updates.$push.naps = { $each: naps };
      }

      // Add new diaper changes
      if (diaperChanges.length > 0) {
        updates.$push.diaperChanges = { $each: diaperChanges };
      }

      // Update mood (overwrite)
      if (mood) {
        updates.$set.mood = mood;
      }

      // Update notes (append if exists)
      if (rest.notes) {
        updates.$set.notes = existing.notes 
          ? `${existing.notes}\n${rest.notes}` 
          : rest.notes;
      }

      // Update milestones
      if (rest.milestones?.length > 0) {
        updates.$push.milestones = { $each: rest.milestones };
      }

      // Update supplies (merge/update)
      if (rest.supplies) {
        updates.$set.supplies = {
          ...existing.supplies?.toObject?.(),
          ...rest.supplies
        };
      }

      // Update health observations
      if (rest.healthObservations?.length > 0) {
        updates.$push.healthObservations = { $each: rest.healthObservations };
      }

      // Update photos
      if (rest.photos?.length > 0) {
        updates.$push.photos = { $each: rest.photos };
      }

      // Remove empty objects
      if (Object.keys(updates.$push).length === 0) delete updates.$push;
      if (Object.keys(updates.$set).length === 0) delete updates.$set;

      const updatedLog = await ActivityLog.findByIdAndUpdate(
        existing._id,
        updates,
        { new: true, runValidators: true }
      );

      return res.status(200).json({
        success: true,
        message: "Activity log updated successfully",
        data: updatedLog,
      });
    }

    // 7️⃣ IF NO LOG EXISTS → CREATE NEW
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
      recordedBy: req.user._id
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

/**
 * Updates the entire activity log (replaces arrays instead of appending)
 */
exports.updateActivityLog = async (req, res, next) => {
  try {
    const { id } = req.params;
    const { childId, ...rest } = req.body;

    if (!childId) return next(new ApiError(400, "childId is required"));

    const child = await Child.findOne({ 
      _id: childId, 
      tenantId: req.tenantId, 
      status: "active" 
    });
    
    if (!child) return next(new ApiError(404, "Child not found or not in tenant"));

    // Parse and normalize data
    const parseIfString = (value) => {
      if (typeof value === 'string') {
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

    meals = Array.isArray(meals) ? meals : [];
    activities = Array.isArray(activities) ? activities : [];
    naps = Array.isArray(naps) ? naps : [];
    diaperChanges = Array.isArray(diaperChanges) ? diaperChanges : [];

    let mood = rest.mood;
    if (mood?.overall) {
      mood = {
        ...mood,
        overall: mood.overall.toLowerCase()
      };
    }

    // REPLACE entire document (not append)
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
      mood
    };

    const updatedLog = await ActivityLog.findOneAndUpdate(
      { _id: id, tenantId: req.tenantId },
      payload,
      { new: true, runValidators: true }
    );

    if (!updatedLog) return next(new ApiError(404, "Activity log not found"));

    res.status(200).json({ success: true, data: updatedLog });
  } catch (err) {
    console.error(">>>>>>>>> Error updating activity log:", err);
    next(err);
  }
};

/**
 * Get activity logs for a classroom on a specific date
 */
exports.getActivityLogs = async (req, res, next) => {
  try {
    const { classroomId, date } = req.query;
    const tenantId = req.user.tenantId;
    
    if (!classroomId) {
      return next(new ApiError(400, "classroomId is required"));
    }
    
    const targetDate = date ? new Date(date) : new Date();
    const start = new Date(targetDate);
    start.setHours(0, 0, 0, 0);
    const end = new Date(targetDate);
    end.setHours(23, 59, 59, 999);
    
    const children = await Child.find({
      tenantId,
      status: "active",
      "classroom.current": classroomId,
    }).select("profile.firstName profile.lastName profile.avatar");
    
    if (!children.length) {
      return res.json({
        success: true,
        date: targetDate,
        classroomId,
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
          updatedAt: log.updatedAt
        })
      };
    });
    
    res.json({
      success: true,
      date: start,
      classroomId,
      logs: response,
    });
  } catch (err) {
    next(err);
  }
};

exports.getActivityLogsParent = async (req, res, next) => {
  try {
    const { classroomId, childId, date } = req.query
    const tenantId = req.user.tenantId

    if (!classroomId && !childId) {
      return next(
        new ApiError(400, "Either classroomId or childId is required")
      )
    }

    const targetDate = date ? new Date(date) : new Date()
    const start = new Date(targetDate)
    start.setHours(0, 0, 0, 0)
    const end = new Date(targetDate)
    end.setHours(23, 59, 59, 999)

    let children = []

    // ===============================
    // MODE 1: CHILD-BASED (PARENT)
    // ===============================
    if (childId) {
      const child = await Child.findOne({
        _id: childId,
        tenantId,
        status: "active",
      }).select("profile.firstName profile.lastName profile.avatar")

      if (!child) {
        return res.json({
          success: true,
          date: targetDate,
          logs: [],
        })
      }

      children = [child]
    }

    // ===============================
    // MODE 2: CLASSROOM-BASED (STAFF)
    // ===============================
    if (classroomId) {
      children = await Child.find({
        tenantId,
        status: "active",
        "classroom.current": classroomId,
      }).select("profile.firstName profile.lastName profile.avatar")
    }

    const childIds = children.map((c) => c._id)
    console.log('children >>',children)
    console.log('childIds >>',childIds)
    const logs = await ActivityLog.find({
      tenantId,
      childId: { $in: childIds },
      date: { $gte: start, $lte: end },
    })
    console.log('logs >>>',logs)
    const logMap = new Map()
    logs.forEach((log) => {
      logMap.set(log.childId.toString(), log)
    })

    console.log('logs are herrrr',logs)
    console.log('logMap herrrr',logMap)
    const response = children.map((child) => {
      const log = logMap.get(child._id.toString())
      console.log('log herrrr',log)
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
      }
    })

    res.json({
      success: true,
      date: start,
      classroomId: classroomId || null,
      childId: childId || null,
      logs: response,
    })
  } catch (err) {
    next(err)
  }
}


// ======================== GET BY ID ========================
exports.getActivityLogById = async (req, res, next) => {
  try {
    const log = await ActivityLog.findById(req.params.id)
      .populate("childId", "firstName lastName dateOfBirth")
      .populate("recordedBy", "profile");

    if (!log) {
      return next(new ApiError(404, "Log not found"));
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
    const log = await ActivityLog.findByIdAndDelete(req.params.id);

    if (!log) {
      return next(new ApiError(404, "Log not found"));
    }

    res.json({
      success: true,
      message: "Activity log deleted",
    });
  } catch (err) {
    next(err);
  }
};

//

exports.getActivityReportData = async ({
  tenantId,
  childIds,
  classroomIds,
  dateRange,
}) => {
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
    { totalDays: 0, meals: 0, naps: 0, activities: 0, diapers: 0 }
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
