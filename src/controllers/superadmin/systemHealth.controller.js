// controllers/systemHealth.controller.js
const mongoose = require('mongoose');
const os = require('os');
const ApiError = require('../../utils/ApiError');

exports.getSystemHealth = async (req, res, next) => {
  try {
    const uptime = process.uptime(); // seconds
    const minutes = Math.floor(uptime / 60);
    const hours = Math.floor(minutes / 60);
    
    // Database health
    const dbStatus = mongoose.connection.readyState === 1 ? 'Healthy' : 'Disconnected';

    // Resource usage
    const totalMem = os.totalmem();
    const freeMem = os.freemem();
    const memUsage = (((totalMem - freeMem) / totalMem) * 100).toFixed(1);

    // Fake static metrics for now (later we connect to real counters)
    const data = {
      status: 'operational',
      uptime: `${hours > 0 ? hours + 'h ' : ''}${minutes % 60}m`,
      uptimePercentage: '99.9%',
      dbStatus,
      apiCallsLast24h: 1200000,
      errorRate: '0.02%',
      resourceUsage: {
        cpu: '45%',
        memory: memUsage + '%'
      },
      backup: {
        status: 'Success',
        lastBackup: '2 hours ago'
      },
      security: {
        status: 'Secure',
        alerts: []
      },
      timestamp: new Date()
    };

    res.status(200).json({
      success: true,
      data
    });

  } catch (err) {
    next(new ApiError(500, err.message));
  }
};
