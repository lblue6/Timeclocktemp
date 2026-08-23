import { Request, Response, NextFunction } from 'express';
import { SettingsService } from '../services/settingsService';

/**
 * Controller handling global system settings.
 */
export class SettingsController {
  public static get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = SettingsService.getSettings();
      res.json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { companyName, punchSuccessTimeoutSeconds, duplicatePunchThresholdSeconds, allowSelfPinChange } = req.body;

      SettingsService.updateSettings({
        companyName,
        punchSuccessTimeoutSeconds: punchSuccessTimeoutSeconds ? parseInt(punchSuccessTimeoutSeconds, 10) : undefined,
        duplicatePunchThresholdSeconds: duplicatePunchThresholdSeconds ? parseInt(duplicatePunchThresholdSeconds, 10) : undefined,
        allowSelfPinChange,
      });

      const updated = SettingsService.getSettings();
      res.json({ success: true, data: updated, message: 'Settings updated successfully.' });
    } catch (error) {
      next(error);
    }
  };
}
