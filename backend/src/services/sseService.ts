import { Request, Response } from 'express';

/**
 * Service managing Server-Sent Events (SSE) for zero-latency real-time updates.
 * Supports:
 * - Admin/Kiosk broadcast subscribers (all events)
 * - Authenticated Mobile PWA subscribers scoped strictly to their own employeeId
 */
export class SSEService {
  private static clients: Set<Response> = new Set();
  private static employeeClients: Map<Response, number> = new Map();
  private static heartbeatInterval: NodeJS.Timeout | null = null;

  /**
   * Configures standard SSE HTTP headers and sends initial handshake.
   */
  private static initStream(res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    res.write(
      `event: CONNECTED\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`
    );

    if (!SSEService.heartbeatInterval) {
      SSEService.startHeartbeat();
    }
  }

  /**
   * Stops the global heartbeat timer when no clients remain connected.
   */
  private static stopHeartbeatIfIdle(): void {
    if (
      SSEService.clients.size === 0 &&
      SSEService.employeeClients.size === 0 &&
      SSEService.heartbeatInterval
    ) {
      clearInterval(SSEService.heartbeatInterval);
      SSEService.heartbeatInterval = null;
    }
  }

  /**
   * Initializes an Admin/Kiosk SSE stream connection.
   */
  public static addClient(req: Request, res: Response): void {
    SSEService.initStream(res);
    SSEService.clients.add(res);

    req.on('close', () => {
      SSEService.clients.delete(res);
      SSEService.stopHeartbeatIfIdle();
    });
  }

  /**
   * Initializes a Mobile PWA SSE stream scoped strictly to a single authenticated employee.
   */
  public static addEmployeeClient(req: Request, res: Response, employeeId: number): void {
    SSEService.initStream(res);
    SSEService.employeeClients.set(res, employeeId);

    req.on('close', () => {
      SSEService.employeeClients.delete(res);
      SSEService.stopHeartbeatIfIdle();
    });
  }

  /**
   * Extracts the target employeeId from an event payload if the event belongs to a specific worker.
   */
  private static extractEmployeeId(data: any): number | null {
    if (!data || typeof data !== 'object') return null;
    if (typeof data.employeeId === 'number') return data.employeeId;
    if (typeof data.punch?.employeeId === 'number') return data.punch.employeeId;
    if (typeof data.shift?.employeeId === 'number') return data.shift.employeeId;
    if (typeof data.employee?.id === 'number') return data.employee.id;
    return null;
  }

  /**
   * Broadcasts a real-time event payload to Admin/Kiosk clients and only to matching Mobile PWA employees.
   */
  public static broadcast(event: string, data: any = {}): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify({ ...data, timestamp: new Date().toISOString() })}\n\n`;

    // 1. Broadcast to Admin/Kiosk clients
    for (const client of SSEService.clients) {
      try {
        client.write(payload);
      } catch {
        SSEService.clients.delete(client);
      }
    }

    // 2. Deliver to authenticated Mobile PWA clients only if event is global or matches their employeeId
    const isGlobalMobileEvent = event === 'SETTINGS_UPDATED' || event === 'PUNCH_RESET';
    const targetEmployeeId = SSEService.extractEmployeeId(data);

    for (const [client, empId] of SSEService.employeeClients.entries()) {
      if (!isGlobalMobileEvent && targetEmployeeId !== empId) {
        continue;
      }
      try {
        client.write(payload);
      } catch {
        SSEService.employeeClients.delete(client);
      }
    }
  }

  /**
   * Sends a comment keepalive every 25 seconds to prevent proxy/firewall timeouts.
   */
  private static startHeartbeat(): void {
    SSEService.heartbeatInterval = setInterval(() => {
      for (const client of SSEService.clients) {
        try {
          client.write(': heartbeat\n\n');
        } catch {
          SSEService.clients.delete(client);
        }
      }
      for (const client of SSEService.employeeClients.keys()) {
        try {
          client.write(': heartbeat\n\n');
        } catch {
          SSEService.employeeClients.delete(client);
        }
      }
    }, 25000);
  }

  /**
   * Gracefully closes all active SSE streams during server shutdown.
   */
  public static closeAllClients(): void {
    if (SSEService.heartbeatInterval) {
      clearInterval(SSEService.heartbeatInterval);
      SSEService.heartbeatInterval = null;
    }
    for (const client of SSEService.clients) {
      try {
        client.end();
      } catch {
        // Ignore already closed streams
      }
    }
    for (const client of SSEService.employeeClients.keys()) {
      try {
        client.end();
      } catch {
        // Ignore already closed streams
      }
    }
    SSEService.clients.clear();
    SSEService.employeeClients.clear();
  }
}
