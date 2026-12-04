import { Request, Response, NextFunction } from 'express';
import { SettingsService } from '../services/settingsService';
import { SSEService } from '../services/sseService';

/**
 * Controller handling global system settings.
 */
export class SettingsController {
  public static get = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const settings = await SettingsService.getSettings();
      res.json({ success: true, data: settings });
    } catch (error) {
      next(error);
    }
  };

  public static update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const {
        companyName,
        punchSuccessTimeoutSeconds,
        duplicatePunchThresholdSeconds,
        allowSelfPinChange,
        enablePunchRounding,
        operatingMode,
        lockDeviceRegistration,
        shiftStartTime,
        signInEarlyGraceMinutes,
        signInLateGraceMinutes,
        shiftEndTime,
        signOutEarlyGraceMinutes,
        signOutLateGraceMinutes,
        saturdayShiftStartTime,
        saturdayShiftEndTime,
        csvHourRounder,
        lastNameOrder,
        punchSound,
      } = req.body;

      await SettingsService.updateSettings({
        companyName,
        punchSuccessTimeoutSeconds:
          punchSuccessTimeoutSeconds !== undefined ? parseInt(punchSuccessTimeoutSeconds, 10) : undefined,
        duplicatePunchThresholdSeconds:
          duplicatePunchThresholdSeconds !== undefined ? parseInt(duplicatePunchThresholdSeconds, 10) : undefined,
        allowSelfPinChange,
        enablePunchRounding: enablePunchRounding !== undefined ? Boolean(enablePunchRounding) : undefined,
        operatingMode: operatingMode === 'admin' ? 'admin' : operatingMode === 'kiosk' ? 'kiosk' : undefined,
        lockDeviceRegistration: lockDeviceRegistration !== undefined ? Boolean(lockDeviceRegistration) : undefined,
        shiftStartTime,
        signInEarlyGraceMinutes:
          signInEarlyGraceMinutes !== undefined ? parseInt(signInEarlyGraceMinutes, 10) : undefined,
        signInLateGraceMinutes:
          signInLateGraceMinutes !== undefined ? parseInt(signInLateGraceMinutes, 10) : undefined,
        shiftEndTime,
        signOutEarlyGraceMinutes:
          signOutEarlyGraceMinutes !== undefined ? parseInt(signOutEarlyGraceMinutes, 10) : undefined,
        signOutLateGraceMinutes:
          signOutLateGraceMinutes !== undefined ? parseInt(signOutLateGraceMinutes, 10) : undefined,
        saturdayShiftStartTime,
        saturdayShiftEndTime,
        csvHourRounder: csvHourRounder !== undefined ? Boolean(csvHourRounder) : undefined,
        lastNameOrder: lastNameOrder !== undefined ? Boolean(lastNameOrder) : undefined,
        punchSound: punchSound !== undefined ? Boolean(punchSound) : undefined,
      });

      const updated = await SettingsService.getSettings();
      SSEService.broadcast('SETTINGS_UPDATED', updated);
      res.json({ success: true, data: updated, message: 'Settings updated successfully.' });
    } catch (error) {
      next(error);
    }
  };
}
