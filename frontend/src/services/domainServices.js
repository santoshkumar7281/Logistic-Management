import api from './api';

// --- 1. Auth & Profile ---
export const authApi = {
  register: (payload) => api.post('/auth/register', payload).then((r) => r.data),
  login: (payload) => api.post('/auth/login', payload).then((r) => r.data),
  sendEmailOtp: (payload) => api.post('/auth/email-otp/send', payload).then((r) => r.data),
  verifyEmailOtp: (payload) => api.post('/auth/email-otp/verify', payload).then((r) => r.data),
  loginWithEmailOtp: (payload) => api.post('/auth/email-otp/login', payload).then((r) => r.data),
  sendOtp: (payload) => api.post('/auth/otp/send', payload).then((r) => r.data),
  verifyOtp: (payload) => api.post('/auth/otp/verify', payload).then((r) => r.data),
  loginWithOtp: (payload) => api.post('/auth/otp/login', payload).then((r) => r.data),
  resetPasswordWithMobileOtp: (payload) => api.post('/auth/otp/reset-password', payload).then((r) => r.data),
  logout: (refreshToken) => api.post('/auth/logout', { refreshToken }).then((r) => r.data),
  forgotPassword: (email) => api.post('/auth/forgot-password', { email }).then((r) => r.data),
  resetPassword: (payload) => api.post('/auth/reset-password', payload).then((r) => r.data),
  getMe: () => api.get('/auth/me').then((r) => r.data),
  updateProfile: (payload) => api.put('/auth/profile', payload).then((r) => r.data),
  changePassword: (payload) => api.put('/auth/change-password', payload).then((r) => r.data),
};

// --- 2. Admin Module ---
export const adminApi = {
  getDashboard: () => api.get('/admin/dashboard').then((r) => r.data),
  getUsers: (params) => api.get('/admin/users', { params }).then((r) => r.data),
  getUserById: (id) => api.get(`/admin/users/${id}`).then((r) => r.data),
  createManager: (payload) => api.post('/admin/managers', payload).then((r) => r.data),
  updateUser: (id, payload) => api.put(`/admin/users/${id}`, payload).then((r) => r.data),
  setUserStatus: (id, isActive) => api.patch(`/admin/users/${id}/status`, { isActive }).then((r) => r.data),

  getDrivers: () => api.get('/admin/drivers').then((r) => r.data),
  createDriver: (payload) => api.post('/admin/drivers', payload).then((r) => r.data),
  updateDriver: (id, payload) => api.put(`/admin/drivers/${id}`, payload).then((r) => r.data),
  getDriverHistory: (id) => api.get(`/admin/drivers/${id}/history`).then((r) => r.data),

  getVehicles: () => api.get('/admin/vehicles').then((r) => r.data),
  createVehicle: (payload) => api.post('/admin/vehicles', payload).then((r) => r.data),
  updateVehicle: (id, payload) => api.put(`/admin/vehicles/${id}`, payload).then((r) => r.data),

  getShipments: (params) => api.get('/admin/shipments', { params }).then((r) => r.data),
  getShipmentDetail: (id) => api.get(`/admin/shipments/${id}`).then((r) => r.data),
  decideCancellation: (id, payload) =>
    api.put(`/admin/shipments/${id}/cancel-decision`, payload).then((r) => r.data),

  getServiceAreas: () => api.get('/admin/service-areas').then((r) => r.data),
  createServiceArea: (payload) => api.post('/admin/service-areas', payload).then((r) => r.data),
  updateServiceArea: (id, payload) => api.put(`/admin/service-areas/${id}`, payload).then((r) => r.data),

  getSettings: () => api.get('/admin/settings').then((r) => r.data),
  updateSettings: (items) => api.put('/admin/settings', items).then((r) => r.data),

  getComplaints: (params) => api.get('/admin/complaints', { params }).then((r) => r.data),
  resolveComplaint: (id, payload) => api.put(`/admin/complaints/${id}`, payload).then((r) => r.data),

  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }).then((r) => r.data),
  getReports: (period = 'MONTHLY') => api.get('/admin/reports', { params: { period } }).then((r) => r.data),
  exportReport: (period = 'MONTHLY', format = 'CSV') =>
    api.get('/admin/reports/export', { params: { period, format }, responseType: 'blob' }).then((r) => r.data),
};

// --- 3. Manager Module ---
export const managerApi = {
  getDashboard: () => api.get('/manager/dashboard').then((r) => r.data),
  getShipments: (params) => api.get('/manager/shipments', { params }).then((r) => r.data),
  getShipmentDetail: (id) => api.get(`/manager/shipments/${id}`).then((r) => r.data),
  createShipment: (payload) => api.post('/manager/shipments', payload).then((r) => r.data),
  updateShipment: (id, payload) => api.put(`/manager/shipments/${id}`, payload).then((r) => r.data),
  updateShipmentStatus: (id, payload) => api.put(`/manager/shipments/${id}/status`, payload).then((r) => r.data),
  decideCancellation: (id, payload) =>
    api.put(`/manager/shipments/${id}/cancel-decision`, payload).then((r) => r.data),

  getDrivers: () => api.get('/manager/drivers').then((r) => r.data),
  getVehicles: () => api.get('/manager/vehicles').then((r) => r.data),
  getCustomers: () => api.get('/manager/customers').then((r) => r.data),
  getAddresses: (userId) => api.get('/manager/addresses', { params: { userId } }).then((r) => r.data),

  assignDriver: (payload) => api.post('/manager/assignments', payload).then((r) => r.data),
  reassignDriver: (assignmentId, payload) =>
    api.put(`/manager/assignments/${assignmentId}`, payload).then((r) => r.data),

  getActiveDeliveries: () => api.get('/manager/deliveries').then((r) => r.data),
  getRecommendations: (status) =>
    api.get('/manager/recommendations', { params: status ? { status } : {} }).then((r) => r.data),
  generateRecommendations: () => api.post('/manager/recommendations/generate').then((r) => r.data),
  approveRecommendation: (id, remarks = '') =>
    api.post(`/manager/recommendations/${id}/approve`, { remarks }).then((r) => r.data),
  rejectRecommendation: (id, remarks = '') =>
    api.post(`/manager/recommendations/${id}/reject`, { remarks }).then((r) => r.data),
  getComplaints: (params) => api.get('/manager/complaints', { params }).then((r) => r.data),
  resolveComplaint: (id, payload) => api.put(`/manager/complaints/${id}`, payload).then((r) => r.data),
  getReports: (period = 'WEEKLY') => api.get('/manager/reports', { params: { period } }).then((r) => r.data),
};

// --- 4. Driver Module ---
export const driverApi = {
  getDashboard: () => api.get('/driver/dashboard').then((r) => r.data),
  getProfile: () => api.get('/driver/profile').then((r) => r.data),
  updateAvailability: (payload) => api.patch('/driver/availability', payload).then((r) => r.data),
  getAssignments: (activeOnly = false) =>
    api.get('/driver/assignments', { params: { activeOnly } }).then((r) => r.data),
  getShipmentDetail: (id) => api.get(`/driver/shipments/${id}`).then((r) => r.data),
  acceptAssignment: (id) => api.put(`/driver/assignments/${id}/accept`).then((r) => r.data),
  rejectAssignment: (id, reason) => api.put(`/driver/assignments/${id}/reject`, { reason }).then((r) => r.data),
  updateShipmentStatus: (id, newStatus, remarks) =>
    api.put(`/driver/shipments/${id}/status`, { newStatus, remarks }).then((r) => r.data),
  pushLocation: (payload) => api.post('/driver/location', payload).then((r) => r.data),
  simulateGpsStep: (payload) => api.post('/driver/location/simulate-step', payload || {}).then((r) => r.data),
  submitMultipartProof: (formData) =>
    api
      .post('/driver/delivery-proof', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      })
      .then((r) => r.data),
  submitJsonProof: (payload) => api.post('/driver/delivery-proof', payload).then((r) => r.data),
  getHistory: () => api.get('/driver/history').then((r) => r.data),
};

// --- 5. Customer Module ---
export const customerApi = {
  getDashboard: () => api.get('/customer/dashboard').then((r) => r.data),
  lookupPincode: (pincode) =>
    api.get(`/customer/geo/pincode/${encodeURIComponent(pincode)}`).then((r) => r.data),
  reverseGeocode: (lat, lng) =>
    api.get('/customer/geo/reverse', { params: { lat, lng } }).then((r) => r.data),
  autocompleteAddress: (q, countryCode = 'IN') =>
    api.get('/customer/geo/autocomplete', { params: { q, countryCode } }).then((r) => r.data),
  validateAddress: (payload) => api.post('/customer/geo/validate-address', payload).then((r) => r.data),

  getAddresses: () => api.get('/customer/addresses').then((r) => r.data),
  createAddress: (payload) => api.post('/customer/addresses', payload).then((r) => r.data),
  savePickupAddress: (payload) => api.post('/customer/addresses/pickup', payload).then((r) => r.data),
  saveDestinationAddress: (payload) => api.post('/customer/addresses/destination', payload).then((r) => r.data),
  updateAddress: (id, payload) => api.put(`/customer/addresses/${id}`, payload).then((r) => r.data),
  setDefaultAddress: (id) => api.patch(`/customer/addresses/${id}/default`).then((r) => r.data),
  deleteAddress: (id) => api.delete(`/customer/addresses/${id}`).then((r) => r.data),

  getQuote: (payload) => api.post('/customer/shipments/quote', payload).then((r) => r.data),
  createShipment: (payload) => api.post('/customer/shipments', payload).then((r) => r.data),
  getShipments: (params) => api.get('/customer/shipments', { params }).then((r) => r.data),
  getShipmentDetail: (id) => api.get(`/customer/shipments/${id}`).then((r) => r.data),
  getLiveTracking: (id) => api.get(`/customer/shipments/${id}/live-tracking`).then((r) => r.data),
  downloadReceipt: (id) =>
    api.get(`/customer/shipments/${id}/receipt`, { responseType: 'blob' }).then((r) => r.data),
  cancelOrReturn: (id, reason) => api.post(`/customer/shipments/${id}/cancel`, { reason }).then((r) => r.data),
  trackShipment: (trackingNumber) => api.get(`/customer/tracking/${trackingNumber}`).then((r) => r.data),

  getComplaints: () => api.get('/customer/complaints').then((r) => r.data),
  createComplaint: (payload) => api.post('/customer/complaints', payload).then((r) => r.data),
  getReviews: () => api.get('/customer/reviews').then((r) => r.data),
  createReview: (payload) => api.post('/customer/reviews', payload).then((r) => r.data),
};

// --- 6. Public Tracking, Routes, AI, Payments & Notifications ---
export const trackingApi = {
  trackPublic: (trackingNumber) => api.get(`/tracking/${trackingNumber}`).then((r) => r.data),
  trackHistory: (trackingNumber) => api.get(`/tracking/${trackingNumber}/history`).then((r) => r.data),
};

export const routeApi = {
  optimizeAndSave: (payload) => api.post('/routes/optimize', payload).then((r) => r.data),
  listRoutes: () => api.get('/routes').then((r) => r.data),
  getRoute: (id) => api.get(`/routes/${id}`).then((r) => r.data),
};

export const aiApi = {
  predictEta: (payload) => api.post('/ai/predict-eta', payload).then((r) => r.data),
  predictRisk: (payload) => api.post('/ai/predict-risk', payload).then((r) => r.data),
  evaluateShipmentRisk: (shipmentId) =>
    api.post(`/ai/shipments/${shipmentId}/evaluate-risk`).then((r) => r.data),
  getRiskOverview: () => api.get('/ai/shipments/risk-overview').then((r) => r.data),
  getRiskMetrics: () => api.get('/ai/risk-metrics').then((r) => r.data),
  retrainFromHistory: () => api.post('/ai/retrain-from-history').then((r) => r.data),
  optimizePreview: (payload) => api.post('/ai/optimize-route', payload).then((r) => r.data),
  detectDelay: (payload) => api.post('/ai/detect-delay', payload).then((r) => r.data),
  recommendDriver: (shipmentId) => api.post('/ai/recommend-driver', { shipmentId }).then((r) => r.data),
};

export const paymentApi = {
  confirm: (payload) => api.post('/payments/confirm', payload).then((r) => r.data),
  getByShipment: (shipmentId) => api.get(`/payments/shipment/${shipmentId}`).then((r) => r.data),
  createRazorpayOrder: (payload) => api.post('/payments/create-order', payload).then((r) => r.data),
  verifyRazorpayPayment: (payload) => api.post('/payments/verify', payload).then((r) => r.data),
  recordRazorpayFailure: (payload) => api.post('/payments/failure', payload).then((r) => r.data),
  selectCod: (shipmentId) => api.post(`/payments/cod/${shipmentId}`).then((r) => r.data),
  collectCod: (paymentId) => api.post(`/payments/${paymentId}/cod-collect`).then((r) => r.data),
  refundPayment: (paymentId, payload) => api.post(`/payments/${paymentId}/refund`, payload).then((r) => r.data),
  getMyPayments: () => api.get('/payments/my').then((r) => r.data),
  monitorPayments: (params) => api.get('/payments/monitor', { params }).then((r) => r.data),
  getSummary: () => api.get('/payments/summary').then((r) => r.data),
};

export const notificationApi = {
  list: (page = 0, size = 15) => api.get('/notifications', { params: { page, size } }).then((r) => r.data),
  unreadCount: () => api.get('/notifications/unread-count').then((r) => r.data),
  markRead: (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data),
  markAllRead: () => api.patch('/notifications/read-all').then((r) => r.data),
};

