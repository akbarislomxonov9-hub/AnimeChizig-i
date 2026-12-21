import {
  ClientToServerMsg,
  ServerToClientMsg,
} from './arenaTypes';

export class ArenaClient {
  private ws: WebSocket | null = null;
  private onMessage: (msg: ServerToClientMsg) => void;
  private onStatus: (connected: boolean) => void;
  private closedManually = false;
  private reconnectTimer: number | null = null;

  constructor(
    onMessage: (msg: ServerToClientMsg) => void,
    onStatus: (connected: boolean) => void,
  ) {
    this.onMessage = onMessage;
    this.onStatus = onStatus;
  }

  public connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }
    this.closedManually = false;
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws`;
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.onStatus(true);
      this.send({ type: 'list_rooms' });
    };

    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(String(evt.data)) as ServerToClientMsg;
        this.onMessage(msg);
      } catch {
        // ignore malformed packet
      }
    };

    ws.onclose = () => {
      this.onStatus(false);
      this.ws = null;
      if (!this.closedManually) {
        this.reconnectTimer = window.setTimeout(() => this.connect(), 2000);
      }
    };

    ws.onerror = () => {
      ws.close();
    };
  }

  public send(msg: ClientToServerMsg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  public disconnect() {
    this.closedManually = true;
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    this.ws?.close();
    this.ws = null;
  }
}
