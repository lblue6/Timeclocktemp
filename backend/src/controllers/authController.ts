import { Request, Response, NextFunction } from 'express';
import { EmployeeService } from '../services/employeeService';
import { SettingsService } from '../services/settingsService';

/**
 * Controller handling PIN changes, validations, and administrative access checks.
 */
export class AuthController {
  /**
   * Endpoint for employees to change their own PIN (Change PIN Screen).
   */
  public static changePin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { badgeNumber, currentPin, newPin, verifyPin } = req.body;

      if (!badgeNumber || !currentPin || !newPin || !verifyPin) {
        res.status(400).json({
          success: false,
          message: 'Badge Number, Current PIN, New PIN, and Verify PIN are all required.',
        });
        return;
      }

      if (newPin !== verifyPin) {
        res.status(400).json({
          success: false,
          message: 'New PIN and Verify PIN do not match.',
        });
        return;
      }

      EmployeeService.changePin(String(badgeNumber), String(currentPin), String(newPin));

      res.json({
        success: true,
        message: 'Your PIN has been changed successfully. You can now use your new PIN.',
      });
    } catch (error: any) {
      next(error);
    }
  };

  /**
   * Validates the administrator access PIN.
   */
  public static verifyAdmin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { pin } = req.body;
      if (!pin) {
        res.status(400).json({ success: false, message: 'Admin PIN is required.' });
        return;
      }

      const isValid = SettingsService.verifyAdminPin(String(pin));
      if (!isValid) {
        res.status(401).json({ success: false, message: 'Incorrect Admin PIN.' });
        return;
      }

      res.json({
        success: true,
        message: 'Admin access granted.',
      });
    } catch (error) {
      next(error);
    }
  };

  /**
   * Updates Admin PIN.
   */
  public static updateAdminPin = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { currentPin, newPin } = req.body;
      if (!currentPin || !newPin) {
        res.status(400).json({ success: false, message: 'Current and New Admin PIN are required.' });
        return;
      }

      SettingsService.updateAdminPin(String(currentPin), String(newPin));
      res.json({ success: true, message: 'Admin PIN updated successfully.' });
    } catch (error: any) {
      next(error);
    }
  };
}
