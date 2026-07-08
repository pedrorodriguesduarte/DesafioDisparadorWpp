import { Router } from 'express';
import { ContactController } from '../controllers/ContactController';
import { CampaignController } from '../controllers/CampaignController';
import { FlowController } from '../controllers/FlowController';
import { QueueController } from '../controllers/QueueController';
import { LogController } from '../controllers/LogController';
import { AdminController } from '../controllers/AdminController';
import { WhatsAppController } from '../controllers/WhatsAppController';

const router = Router();

// WhatsApp Client Endpoints
router.get('/whatsapp/status', WhatsAppController.getStatus);
router.post('/whatsapp/connect', WhatsAppController.connect);
router.post('/whatsapp/disconnect', WhatsAppController.disconnect);

// Contacts CRUD Endpoints
router.get('/contacts', ContactController.list);
router.post('/contacts', ContactController.create);
router.put('/contacts/:id', ContactController.update);
router.delete('/contacts/:id', ContactController.delete);
router.post('/contacts/delete-many', ContactController.deleteMany);
router.post('/contacts/import', ContactController.importCsv);

// Campaigns Endpoints
router.get('/campaigns', CampaignController.list);
router.post('/campaigns', CampaignController.create);
router.post('/campaigns/:id/pause', CampaignController.pause);
router.post('/campaigns/:id/resume', CampaignController.resume);
router.post('/campaigns/:id/cancel', CampaignController.cancel);
router.post('/campaigns/:id/reschedule', CampaignController.reschedule);
router.post('/campaigns/:id/duplicate', CampaignController.duplicate);
router.delete('/campaigns/:id', CampaignController.delete);

// Automation Flows Endpoints
router.get('/flows', FlowController.list);
router.get('/flows/:id', FlowController.getById);
router.post('/flows', FlowController.create);
router.put('/flows/:id', FlowController.update);
router.post('/flows/:id/duplicate', FlowController.duplicate);
router.delete('/flows/:id', FlowController.delete);
router.get('/flows/:id/executions', FlowController.listExecutions);
router.post('/flows/:id/enroll', FlowController.enrollContact);
router.post('/flows/:id/enroll-bulk', FlowController.enrollContactsBulk);
router.post('/flows/executions/:id/cancel', FlowController.cancelExecution);
router.post('/flows/executions/:id/restart', FlowController.restartExecution);

// Outbox Queue Endpoints
router.get('/queue', QueueController.list);
router.get('/queue/stats', QueueController.getStats);
router.post('/queue/:id/resend', QueueController.resend);
router.post('/queue/campaign/:campaignId/resend', QueueController.resendCampaign);
router.post('/queue/:id/cancel', QueueController.cancel);
router.delete('/queue/:id', QueueController.delete);

// System Logs Endpoints
router.get('/logs', LogController.list);

// Administrative Controls Endpoints
router.post('/admin/clear-queue', AdminController.clearQueue);
router.post('/admin/clear-history', AdminController.clearHistory);
router.post('/admin/delete-contacts', AdminController.deleteContacts);
router.post('/admin/delete-campaigns', AdminController.deleteCampaigns);
router.post('/admin/delete-flows', AdminController.deleteFlows);
router.post('/admin/clear-logs', AdminController.clearLogs);
router.post('/admin/disconnect-whatsapp', AdminController.disconnectWhatsApp);
router.post('/admin/generate-qr', AdminController.generateQr);
router.post('/admin/restart-system', AdminController.restartSystem);
router.get('/admin/export-contacts', AdminController.exportContacts);
router.get('/admin/export-logs', AdminController.exportLogs);

export default router;
