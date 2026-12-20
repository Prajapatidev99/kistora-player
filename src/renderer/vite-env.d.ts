/// <reference types="vite/client" />
import type { PlayerBridgeAPI } from '../shared/types';

declare global {
  interface Window {
    ump: PlayerBridgeAPI;
  }
}

export {};
