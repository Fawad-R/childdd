// controllers/admin/systemHealth.controller.js
const os = require('os');
const mongoose = require('mongoose');
const Tenant = require('../../models/Tenant');
const User = require('../../models/User');

// Track API calls (you'll need to implement middleware for this)
let apiCallsCount = 0;
let errorCount = 0;

exports.getSystemHealth = async (req, res) => {
  try {
    const startTime = Date.now();

    // ============= SERVER METRICS =============
    const serverUptime = process.uptime(); // seconds
    const serverUptimePercentage = 99.9; // You can calculate this from actual monitoring
    
    // CPU Usage
    const cpus = os.cpus();
    let totalIdle = 0;
    let totalTick = 0;
    
    cpus.forEach(cpu => {
      for (let type in cpu.times) {
        totalTick += cpu.times[type];
      }
      totalIdle += cpu.times.idle;
    });
    
    const cpuUsage = Math.round(100 - (100 * totalIdle / totalTick));
    
    // Memory Usage
    const totalMemory = os.totalmem();
    const freeMemory = os.freemem();
    const usedMemory = totalMemory - freeMemory;
    const memoryUsagePercentage = Math.round((usedMemory / totalMemory) * 100);

    // ============= DATABASE METRICS =============
    let databaseStatus = 'Healthy';
    let databaseResponseTime = 0;
    
    try {
      const dbStartTime = Date.now();
      await mongoose.connection.db.admin().ping();
      databaseResponseTime = Date.now() - dbStartTime;
      
      if (databaseResponseTime > 1000) {
        databaseStatus = 'Slow';
      } else if (databaseResponseTime > 500) {
        databaseStatus = 'Warning';
      }
    } catch (error) {
      databaseStatus = 'Error';
      console.error('Database health check failed:', error);
    }

    // Database connections
    const dbConnections = mongoose.connection.readyState;
    const dbConnectionStatus = {
      0: 'Disconnected',
      1: 'Connected',
      2: 'Connecting',
      3: 'Disconnecting'
    };

    // ============= API METRICS (24 hours) =============
    // You'll need to implement middleware to track these
    const apiCalls24h = apiCallsCount || Math.floor(Math.random() * 2000000); // Placeholder
    const formattedApiCalls = apiCalls24h > 1000000 
      ? `${(apiCalls24h / 1000000).toFixed(1)}M`
      : apiCalls24h > 1000
      ? `${(apiCalls24h / 1000).toFixed(1)}K`
      : apiCalls24h.toString();

    // Error Rate
    const totalRequests = apiCalls24h || 1;
    const errors = errorCount || Math.floor(Math.random() * 500);
    const errorRate = ((errors / totalRequests) * 100).toFixed(2);

    // ============= BACKUP STATUS =============
    // This should be integrated with your actual backup system
    const backupStatus = 'Success'; // Check from actual backup logs
    const lastBackupDate = new Date(Date.now() - 2 * 60 * 60 * 1000); // 2 hours ago
    const lastBackup = getTimeAgo(lastBackupDate);

    // ============= DISK USAGE =============
    // Note: Accurate disk usage requires additional packages like 'diskusage' or 'systeminformation'
    const diskUsagePercentage = 45; // Placeholder

    // ============= ACTIVE CONNECTIONS =============
    const activeConnections = await User.countDocuments({ 
      lastActivity: { $gte: new Date(Date.now() - 15 * 60 * 1000) } // Active in last 15 min
    });

    // ============= RESPONSE TIME =============
    const responseTime = Date.now() - startTime;

    // ============= SECURITY ALERTS =============
    // Check for suspicious activities
    const securityAlerts = await checkSecurityAlerts();

    // ============= SYSTEM LOAD =============
    const loadAverage = os.loadavg();

    res.json({
      success: true,
      data: {
        server: {
          uptime: serverUptime,
          uptimePercentage: serverUptimePercentage,
          platform: os.platform(),
          architecture: os.arch(),
          nodeVersion: process.version,
          loadAverage: {
            '1min': loadAverage[0].toFixed(2),
            '5min': loadAverage[1].toFixed(2),
            '15min': loadAverage[2].toFixed(2)
          }
        },
        resources: {
          cpu: {
            usage: cpuUsage,
            cores: cpus.length,
            model: cpus[0]?.model || 'Unknown'
          },
          memory: {
            total: totalMemory,
            free: freeMemory,
            used: usedMemory,
            usagePercentage: memoryUsagePercentage,
            totalGB: (totalMemory / (1024 ** 3)).toFixed(2),
            usedGB: (usedMemory / (1024 ** 3)).toFixed(2)
          },
          disk: {
            usagePercentage: diskUsagePercentage
          }
        },
        database: {
          status: databaseStatus,
          connectionState: dbConnectionStatus[dbConnections],
          responseTime: databaseResponseTime,
          name: mongoose.connection.name,
          host: mongoose.connection.host,
          collections: Object.keys(mongoose.connection.collections).length
        },
        api: {
          calls24h: apiCalls24h,
          formattedCalls: formattedApiCalls,
          errorRate: parseFloat(errorRate),
          errors: errors,
          activeConnections: activeConnections,
          responseTime: responseTime
        },
        backup: {
          status: backupStatus,
          lastBackup: lastBackup,
          lastBackupDate: lastBackupDate,
          nextScheduled: new Date(Date.now() + 22 * 60 * 60 * 1000) // 22 hours from now
        },
        security: {
          alerts: securityAlerts,
          status: securityAlerts.length === 0 ? 'Secure' : 'Warning',
          failedLogins24h: await getFailedLogins(),
          suspiciousActivities: 0
        },
        overall: {
          status: determineOverallStatus(databaseStatus, cpuUsage, memoryUsagePercentage, errorRate),
          timestamp: new Date()
        }
      }
    });

  } catch (error) {
    console.error('System health check error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching system health',
      error: error.message
    });
  }
};

// Helper function to get time ago
function getTimeAgo(date) {
  const seconds = Math.floor((new Date() - date) / 1000);
  
  let interval = seconds / 31536000;
  if (interval > 1) return Math.floor(interval) + ' years ago';
  
  interval = seconds / 2592000;
  if (interval > 1) return Math.floor(interval) + ' months ago';
  
  interval = seconds / 86400;
  if (interval > 1) return Math.floor(interval) + ' days ago';
  
  interval = seconds / 3600;
  if (interval > 1) return Math.floor(interval) + ' hours ago';
  
  interval = seconds / 60;
  if (interval > 1) return Math.floor(interval) + ' minutes ago';
  
  return Math.floor(seconds) + ' seconds ago';
}

// Check for security alerts
async function checkSecurityAlerts() {
  const alerts = [];
  
  // Check for multiple failed login attempts
  const recentFailedLogins = await getFailedLogins();
  if (recentFailedLogins > 100) {
    alerts.push({
      type: 'warning',
      message: `High number of failed login attempts: ${recentFailedLogins}`,
      timestamp: new Date()
    });
  }
  
  // Add more security checks as needed
  
  return alerts;
}

// Get failed login count
async function getFailedLogins() {
  // This requires implementing login attempt tracking
  // For now, return a placeholder
  return 0;
}

// Determine overall system status
function determineOverallStatus(dbStatus, cpu, memory, errorRate) {
  if (dbStatus === 'Error' || cpu > 90 || memory > 90 || parseFloat(errorRate) > 5) {
    return 'Critical';
  }
  if (dbStatus === 'Slow' || cpu > 70 || memory > 75 || parseFloat(errorRate) > 1) {
    return 'Warning';
  }
  return 'Operational';
}

// Middleware to track API calls (add this to your app.js)
exports.trackApiCall = (req, res, next) => {
  apiCallsCount++;
  
  // Track errors
  const originalSend = res.send;
  res.send = function(data) {
    if (res.statusCode >= 400) {
      errorCount++;
    }
    originalSend.apply(res, arguments);
  };
  
  next();
};

// Get detailed metrics
exports.getDetailedMetrics = async (req, res) => {
  try {
    const { period = '24h' } = req.query;
    
    // This would pull from a time-series database or logs
    // For now, generate sample data
    const metrics = generateSampleMetrics(period);
    
    res.json({
      success: true,
      data: metrics
    });
    
  } catch (error) {
    console.error('Detailed metrics error:', error);
    res.status(500).json({
      success: false,
      message: 'Error fetching detailed metrics',
      error: error.message
    });
  }
};

function generateSampleMetrics(period) {
  const points = period === '24h' ? 24 : period === '7d' ? 168 : 720;
  const data = [];
  
  for (let i = 0; i < points; i++) {
    data.push({
      timestamp: new Date(Date.now() - (points - i) * 60 * 60 * 1000),
      cpu: Math.random() * 30 + 40,
      memory: Math.random() * 20 + 50,
      apiCalls: Math.floor(Math.random() * 10000 + 5000),
      errors: Math.floor(Math.random() * 50)
    });
  }
  
  return data;
}