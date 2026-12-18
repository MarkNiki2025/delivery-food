import { io, type Socket } from 'socket.io-client';
import { getAccessToken } from '@/shared/api/token-store';

const socketURL =
  process.env.NODE_ENV === 'development' && typeof window !== 'undefined'
    ? `${window.location.protocol}//${window.location.hostname}:4000`
    : process.env.NEXT_PUBLIC_API_URL;

let socket: Socket | null = null;

export function getSocket(): Socket {
  if (socket) return socket;
  socket = io(socketURL, {
    autoConnect: false,
    transports: ['websocket'],
    auth: (callback) => callback({ token: getAccessToken() }),
  });
  return socket;
}

export function connectSocket(): Socket {
  const client = getSocket();
  if (!client.connected) client.connect();
  return client;
}
