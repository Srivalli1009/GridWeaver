import axios from 'axios';

const API_BASE = import.meta.env.VITE_API_BASE_URL || '';

const api = axios.create({
  baseURL: API_BASE,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export function extractErrorMessage(err) {
  if (err?.response?.data?.message) return err.response.data.message;
  if (err?.response?.data?.error) return err.response.data.error;
  if (err?.message) return err.message;
  return 'Unexpected network error communicating with GridWeaver backend';
}

export const gridApi = {
  getOverview: () => api.get('/api/dashboard/overview').then((r) => r.data),
  getDevices: (params = {}) => api.get('/api/devices', { params }).then((r) => r.data),
  getDeviceDetails: (deviceId) =>
    api.get(`/api/devices/${encodeURIComponent(deviceId)}/details`).then((r) => r.data),
  registerDevice: (payload) => api.post('/api/devices/register', payload).then((r) => r.data),
  updateDeviceStatus: (deviceId, payload) =>
    api.patch(`/api/devices/${encodeURIComponent(deviceId)}/status`, payload).then((r) => r.data),
  getBatteries: (zoneId) =>
    api.get('/api/batteries', { params: zoneId ? { zoneId } : {} }).then((r) => r.data),
  getBatteryDetails: (batteryId) =>
    api.get(`/api/batteries/${encodeURIComponent(batteryId)}/details`).then((r) => r.data),
  transitionBattery: (batteryId, event, reason) =>
    api
      .post(`/api/batteries/${encodeURIComponent(batteryId)}/transition`, { event, reason })
      .then((r) => r.data),
  getZones: () => api.get('/api/zones').then((r) => r.data),
  getEvents: (limit = 200) => api.get('/api/events', { params: { limit } }).then((r) => r.data),
  getEventSummary: () => api.get('/api/events/summary').then((r) => r.data),
  acknowledgeEvent: (eventId, operator = 'GridOperator') =>
    api
      .post(`/api/events/${encodeURIComponent(eventId)}/acknowledge`, null, { params: { operator } })
      .then((r) => r.data),
  resolveEvent: (eventId, operator = 'GridOperator') =>
    api
      .post(`/api/events/${encodeURIComponent(eventId)}/resolve`, null, { params: { operator } })
      .then((r) => r.data),
  getEventsExportUrl: (limit = 500) => `${API_BASE}/api/events/export?limit=${limit}`,
  getAlerts: (activeOnly = false) =>
    api.get('/api/alerts', { params: { activeOnly } }).then((r) => r.data),
  getAnalytics: (range = '1h') =>
    api.get('/api/analytics', { params: { range } }).then((r) => r.data),
  getPerformanceMetrics: () => api.get('/api/metrics/performance').then((r) => r.data),
  getSystemHealth: () => api.get('/api/health/system').then((r) => r.data),
  getThresholds: () => api.get('/api/config/thresholds').then((r) => r.data),
  updateThresholds: (payload) => api.put('/api/config/thresholds', payload).then((r) => r.data),
  getSimulationStatus: () => api.get('/api/simulation/status').then((r) => r.data),
  startSimulation: () => api.post('/api/simulation/start').then((r) => r.data),
  stopSimulation: () => api.post('/api/simulation/stop').then((r) => r.data),
  triggerStorm: () => api.post('/api/simulation/storm').then((r) => r.data),
  increaseDemand: () => api.post('/api/simulation/demand').then((r) => r.data),
  restoreNormal: () => api.post('/api/simulation/restore').then((r) => r.data),
  simulateFailure: (deviceId) =>
    api.post('/api/simulation/failure', null, { params: deviceId ? { deviceId } : {} }).then((r) => r.data),
  runStressTest: (deviceCount, messagesPerDevice = 1) =>
    api.post('/api/simulation/stress-test', { deviceCount, messagesPerDevice }).then((r) => r.data),
};
