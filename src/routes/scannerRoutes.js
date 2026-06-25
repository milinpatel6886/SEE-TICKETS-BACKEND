const express = require('express');
const scannerController = require('../controllers/scanner/scannerController');
const { protectScanner } = require('../middleware/auth');
const validate = require('../middleware/validate');
const { activateScannerValidator, scannerLoginValidator } = require('../validators/scannerValidators');

const router = express.Router();

// ---- Public (invitation/activation/login) ----
router.get('/invitation/:token', scannerController.getInvitationDetails);
router.post('/activate', activateScannerValidator, validate, scannerController.activateScanner);
router.post('/login', scannerLoginValidator, validate, scannerController.scannerLogin);

// ---- Protected (scanner dashboard) ----
router.use(protectScanner);
router.post('/validate-ticket', scannerController.validateTicket);
router.post('/scan-ticket', scannerController.scanTicket);
router.get('/my-events', scannerController.listAssignedEvents);
router.get('/entry-logs', scannerController.getMyEntryLogs);
router.get('/reports', scannerController.getMyEntryLogs); // alias matching spec's GET /scanner/reports

module.exports = router;
