import { Request, Response, NextFunction } from 'express';
import { DeviceService } from '../services/deviceService';

/**
 * Controller handling Device Pairing, Verification, and Revocation endpoints.
 */
export class DeviceController {
  public static verify = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const deviceId = (req.headers['x-device-id'] as string) || (req.body.deviceId as string) || '';
      const requiredRole = req.query.role as any;

      const result = await DeviceService.verifyDevice(deviceId, requiredRole);
      res.json({ success: true, data: result });
    } catch (error) {
      next(error);
    }
  };

  public static register = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { pairingCode, deviceName, deviceRole } = req.body;
      const ipAddress = (req.headers['x-forwarded-for'] as string) || req.socket.remoteAddress || '';
      const userAgent = req.headers['user-agent'] || '';

      if (!pairingCode) {
        res.status(400).json({ success: false, message: 'Pairing code is required.' });
        return;
      }

      const result = await DeviceService.registerDevice(
        pairingCode,
        deviceName,
        deviceRole || 'KIOSK',
        ipAddress,
        userAgent
      );

      res.status(201).json({
        success: true,
        data: result,
        message: `Device "${result.device.deviceName}" authorized successfully!`,
      });
    } catch (error: any) {
      next(error);
    }
  };

  public static getAll = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const [devices, isAuthRequired, isRegistrationLocked, pairingCode] = await Promise.all([
        DeviceService.getAll(),
        DeviceService.isAuthRequired(),
        DeviceService.isRegistrationLocked(),
        DeviceService.getPairingCode(),
      ]);

      res.json({
        success: true,
        data: {
          devices,
          isAuthRequired,
          isRegistrationLocked,
          pairingCode,
        },
      });
    } catch (error) {
      next(error);
    }
  };

  public static assignBranch = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid device ID.' });
        return;
      }

      const rawBranchId = req.body.branchId;
      const branchId =
        rawBranchId === null || rawBranchId === undefined || rawBranchId === ''
          ? null
          : parseInt(String(rawBranchId), 10);

      if (branchId !== null && isNaN(branchId)) {
        res.status(400).json({ success: false, message: 'Invalid branch ID.' });
        return;
      }

      const device = await DeviceService.assignBranch(id, branchId);
      res.json({
        success: true,
        data: device,
        message: 'Device branch assignment updated successfully.',
      });
    } catch (error) {
      next(error);
    }
  };

  public static revoke = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const id = parseInt(req.params.id, 10);
      if (isNaN(id)) {
        res.status(400).json({ success: false, message: 'Invalid device ID.' });
        return;
      }

      const revoked = await DeviceService.revoke(id);
      if (!revoked) {
        res.status(404).json({ success: false, message: 'Device not found.' });
        return;
      }

      res.json({ success: true, message: 'Device authorization revoked.' });
    } catch (error) {
      next(error);
    }
  };

  public static updateSettings = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const { requireDeviceAuthorization, pairingCode, lockDeviceRegistration } = req.body;
      await DeviceService.updateSettings(
        Boolean(requireDeviceAuthorization),
        pairingCode,
        lockDeviceRegistration !== undefined ? Boolean(lockDeviceRegistration) : undefined
      );

      res.json({
        success: true,
        message: 'Device security settings updated successfully.',
      });
    } catch (error) {
      next(error);
    }
  };
}
