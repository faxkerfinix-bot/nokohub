import type { Response } from 'express';

interface SseClient {
  id: string;
  userId: string;
  role: 'client' | 'admin';
  res: Response;
}

const clients = new Map<string, SseClient>();

export function registerSseClient(id: string, userId: string, role: 'client' | 'admin', res: Response) {
  clients.set(id, { id, userId, role, res });
  res.on('close', () => {
    clients.delete(id);
  });
}

export function emitToUser(userId: string, eventName: string, payload: unknown) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients.values()) {
    if (client.userId === userId) {
      try {
        client.res.write(data);
      } catch {
        clients.delete(client.id);
      }
    }
  }
}

export function emitToAdmins(eventName: string, payload: unknown) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients.values()) {
    if (client.role === 'admin') {
      try {
        client.res.write(data);
      } catch {
        clients.delete(client.id);
      }
    }
  }
}

export function emitToAll(eventName: string, payload: unknown) {
  const data = `event: ${eventName}\ndata: ${JSON.stringify(payload)}\n\n`;
  for (const client of clients.values()) {
    try {
      client.res.write(data);
    } catch {
      clients.delete(client.id);
    }
  }
}
