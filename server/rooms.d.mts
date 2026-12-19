import type { EventEmitter } from 'node:events';
export function attachRooms(server: EventEmitter): { close(): void };
