const LessonPlan = require('../../models/LessonPlan');

exports.createLessonPlan = async (req, res, next) => {
  try {
    const lesson = await LessonPlan.create({
      ...req.body,
      tenantId: req.tenantId,
      createdBy: req.user._id
    });
    res.status(201).json({ success: true, data: lesson });
  } catch (err) {
    next(err);
  }
};

exports.getLessonPlans = async (req, res, next) => {
  try {
    const { status, search } = req.query;
    const query = { tenantId: req.tenantId };

    if (status) query.status = status;
    if (search) query.title = { $regex: search, $options: 'i' };

    const lessons = await LessonPlan.find(query)
      .populate('classrooms', 'title grade')
      .sort({ createdAt: -1 });

    res.json({ success: true, data: lessons });
  } catch (err) { next(err); }
};

exports.getLessonPlanById = async (req, res, next) => {
  try {
    const lesson = await LessonPlan.findById(req.params.id).populate('classrooms', 'title grade');
    if (!lesson) return res.status(404).json({ success: false, message: 'Lesson Plan not found' });
    res.json({ success: true, data: lesson });
  } catch (err) { next(err); }
};

exports.updateLessonPlan = async (req, res, next) => {
  try {
    const lesson = await LessonPlan.findByIdAndUpdate(req.params.id, req.body, { new: true });
    res.json({ success: true, data: lesson });
  } catch (err) { next(err); }
};

exports.deleteLessonPlan = async (req, res, next) => {
  try {
    await LessonPlan.findByIdAndDelete(req.params.id);
    res.json({ success: true, message: 'Lesson Plan deleted' });
  } catch (err) { next(err); }
};
