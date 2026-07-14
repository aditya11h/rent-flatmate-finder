import { io } from 'socket.io-client';
import { api, getToken } from './api';

let socket = null;

export function getSocket() {
  if (socket) return socket;
  socket = io(api.API_URL, {
    auth: { token: getToken() },
    autoConnect: true,
  });
  return socket;
}

export function disconnectSocket() {
  if (socket) {
    socket.disconnect();
    socket = null;
  }
}
