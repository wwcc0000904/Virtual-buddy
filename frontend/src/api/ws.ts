import type {
  ClientFrame,
  ServerFrame,
  ConnectionStatus,
} from './types';

type OnMessage = (frame: ServerFrame) => void;
type OnStatusChange = (status: ConnectionStatus) => void;

const WS_URL = `ws://${window.location.host}/ws`;
const RECONNECT_DELAY = 2000;

export class WebSocketClient {
  private ws: WebSocket | null = null;
  private onMessage: OnMessage;
  private onStatusChange: OnStatusChange;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private _status: ConnectionStatus = 'disconnected';

  constructor(onMessage: OnMessage, onStatusChange: OnStatusChange) {
    this.onMessage = onMessage;
    this.onStatusChange = onStatusChange;
  }

  get status(): ConnectionStatus {
    return this._status;
  }

  connect(): void {
    this.setStatus('connecting');

    this.ws = new WebSocket(WS_URL);

    this.ws.onopen = () => {
      this.setStatus('connected');
      if (this.reconnectTimer) {
        clearTimeout(this.reconnectTimer);
        this.reconnectTimer = null;
      }
    };

    this.ws.onmessage = (event) => {
      try {
        const frame: ServerFrame = JSON.parse(event.data);
        this.onMessage(frame);
      } catch {
        console.error('Failed to parse WS message');
      }
    };

    this.ws.onclose = () => {
      this.setStatus('disconnected');
      this.scheduleReconnect();
    };

    this.ws.onerror = () => {
      // onclose will fire after onerror
    };
  }

  send(frame: ClientFrame): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(frame));
    }
  }

  sendBinary(data: ArrayBuffer | Uint8Array): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(data);
    }
  }

  disconnect(): void {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.ws) {
      this.ws.onclose = null; // prevent reconnect
      this.ws.close();
      this.ws = null;
    }
    this.setStatus('disconnected');
  }

  private setStatus(status: ConnectionStatus): void {
    this._status = status;
    this.onStatusChange(status);
  }

  private scheduleReconnect(): void {
    if (this.reconnectTimer) return;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, RECONNECT_DELAY);
  }
}
