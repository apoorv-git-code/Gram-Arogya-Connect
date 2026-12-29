const express = require('express');
const router = express.Router();

const authController = require('../controllers/authController');
const userAuth = require('../controllers/userAuthController');
const recovery = require('../controllers/recoveryController');
const ashaController = require('../controllers/ashaController');
const facilityController = require('../controllers/facilityController');
const queueController = require('../controllers/queueController');
const syncController = require('../controllers/syncController');
const sosController = require('../controllers/sosController');
const recordShareController = require('../controllers/recordShareController');

const { validateProfile } = require('../validators/profileValidator');
const { validateProfileBatch } = require('../validators/profileBatchValidator');
const { validateAppointment } = require('../validators/appointmentValidator');
const { validateSyncBatch } = require('../validators/syncValidator');
const { validateSos } = require('../validators/sosValidator');
const { sosLimiter } = require('../middleware/security');

router.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

// Account authentication
router.post('/auth/register', userAuth.register);
router.post('/auth/login', userAuth.login);
router.post('/auth/forgot-password', recovery.requestLimit, recovery.requestCode);
router.post('/auth/reset-password', recovery.resetLimit, recovery.resetPassword);
router.get('/auth/me', userAuth.requireAuth, userAuth.me);
router.post('/auth/logout', userAuth.requireAuth, userAuth.logout);
router.post('/auth/location', userAuth.requireAuth, userAuth.saveLocation);
router.get('/maps/config', userAuth.requireAuth, (req, res) => {
  const embedKey = process.env.GOOGLE_MAPS_EMBED_KEY?.trim() || '';
  // Fail closed if the server credential was accidentally reused.
  const serverKey = process.env.GOOGLE_MAPS_SERVER_KEY?.trim();
  res.json({embedKey: embedKey === serverKey ? '' : embedKey, searchEnabled:Boolean(serverKey)});
});
router.get('/facilities/nearby', userAuth.requireAuth, facilityController.nearby);

const desk = require('../controllers/partnerController');
router.get('/facilities/partners', userAuth.requireAuth, desk.directory);
router.post('/desk/visit', desk.authorize, desk.visit);
router.get('/desk/schedule', desk.authorize, desk.schedule);
router.put('/desk/check-in', desk.authorize, desk.checkIn);
router.put('/desk/visit', desk.authorize, desk.visit);

// Profile / ABHA
router.get('/profile', userAuth.requireAuth, authController.getProfile);
router.post('/profile', userAuth.requireAuth, validateProfile, authController.saveProfile);
router.post('/profile/batch', userAuth.requireAuth, validateProfileBatch, authController.saveProfileBatch);
router.post('/profile/share', userAuth.requireAuth, recordShareController.createShare);
router.get('/profile/share', userAuth.requireAuth, recordShareController.shareStatus);
router.delete('/profile/share', userAuth.requireAuth, recordShareController.revokeShares);
router.get('/shared-record/:token', recordShareController.readShare);

// Appointments & live queue
router.get('/queue', userAuth.requireAuth, queueController.getQueue);
router.get('/appointments', userAuth.requireAuth, queueController.listAppointments);
router.post('/appointments', userAuth.requireAuth, validateAppointment, queueController.bookAppointment);

router.delete('/appointments/:tokenNumber', userAuth.requireAuth, queueController.cancelAppointment);

// ASHA workspace (role protected)
router.post('/asha/application', userAuth.requireAuth, ashaController.apply);
router.get('/asha/patients', userAuth.requireAuth, ashaController.requireAsha, ashaController.patients);

// Offline ASHA sync
router.post('/sync/asha', userAuth.requireAuth, ashaController.requireAsha, validateSyncBatch, syncController.syncAshaRecords);
router.get('/sync/asha', userAuth.requireAuth, ashaController.requireAsha, syncController.getSyncHistory);

// Emergency — extra rate limiter on top of the cooldown validator
router.post('/sos', sosLimiter, validateSos, sosController.dispatch);

router.get('/health', (req, res) => res.json({ ok: true, service: 'gram-arogya-connect-api' }));

module.exports = router;
