import { Router } from 'express';
import { checkOwnership, purchaseCostume, getCostumeInfo, syncCostumeXP } from '../controllers/CostumeController.js';

const router = Router();

router.get('/check', checkOwnership);
router.post('/purchase', purchaseCostume);
router.get('/info', getCostumeInfo);
router.get('/sync-xp', syncCostumeXP);

export const costumeRoutes = router;
