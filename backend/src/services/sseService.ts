import { Request, Response } from 'express';

/**
 * Service managing Server-Sent Events (SSE) for zero-latency real-time updates.
 * Allows the Admin Portal and connected dashboards to receive live events whenever
 * an employee clocks in/out, or administrative changes occur.
 */
export class SSEService {
  private static clients: Set<Response> = new Set();
  private static heartbeatInterval: NodeJS.Timeout | null = null;

  /**
   * Initializes client SSE stream connection.
   */
  public static addClient(req: Request, res: Response): void {
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache, no-transform',
      'Connection': 'keep-alive',
      'X-Accel-Buffering': 'no',
      'Access-Control-Allow-Origin': '*',
    });

    // Send initial handshake
    res.write(`event: CONNECTED\ndata: ${JSON.stringify({ status: 'connected', timestamp: new Date().toISOString() })}\n\n`);

    SSEService.clients.add(res);

    // Start global heartbeat if not already running
    if (!SSEService.heartbeatInterval) {
      SSEService.startHeartbeat();
    }

    // Clean up when client disconnects
    req.on('close', () => {
      SSEService.clients.delete(res);
      if (SSEService.clients.size === 0 && SSEService.heartbeatInterval) {
        clearInterval(SSEService.heartbeatInterval);
        SSEService.heartbeatInterval = null;
      }
    });
  }

  /**
   * Broadcasts a real-time event payload to all active SSE subscribers.
   */
  public static broadcast(event: string, data: any = {}): void {
    const payload = `event: ${event}\ndata: ${JSON.stringify({ ...data, timestamp: new Date().toISOString() })}\n\n`;
    for (const client of SSEService.clients) {
      try {
        client.write(payload);
      } catch (err) {
        SSEService.clients.delete(client);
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
        } catch (err) {
          SSEService.clients.delete(client);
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
    SSEService.clients.clear();
  }
}
