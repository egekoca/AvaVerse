import { Router } from 'express';
import { checkOwnership, purchaseCostume, getCostumeInfo } from '../controllers/CostumeController.js';

const router = Router();

router.get('/check', checkOwnership);
router.post('/purchase', purchaseCostume);
router.get('/info', getCostumeInfo);

export const costumeRoutes = router;
