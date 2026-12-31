#!/usr/bin/env node
/**
 * Standalone Zero-Dependency Node.js JT/T 808 TCP 6688 Gateway + WebSocket Bridge
 * Designed for BSJ HW-EG01G GPS Trackers (Hong Kong Plant Department Asset Platform)
 *
 * Usage:
 *   npm run gateway:jt808
 *   JT808_TCP_PORT=6688 JT808_WS_PORT=6689 node server/jt808-gateway.mjs
 */

import net from 'node:net';
import http from 'node:http';
import crypto from 'node:crypto';

const TCP_PORT = Number(process.env.JT808_TCP_PORT || 6688);
const WS_PORT = Number(process.env.JT808_WS_PORT || 6689);
const WS_GUID = '258EAFA5-E914-47DA-95CA-C5AB0DC85B11';

/** @type {Set<net.Socket>} */
const wsClients = new Set();
let serverSeq = 1;

function nextSeq() {
  serverSeq = (serverSeq + 1) & 0xffff;
  return serverSeq;
}

function unescapeJt808(buf) {
  const out = [];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x7d && i + 1 < buf.length) {
      if (buf[i + 1] === 0x02) {
        out.push(0x7e);
        i++;
        continue;
      }
      if (buf[i + 1] === 0x01) {
        out.push(0x7d);
        i++;
        continue;
      }
    }
    out.push(buf[i]);
  }
  return Buffer.from(out);
}

function escapeJt808(buf) {
  const out = [0x7e];
  for (let i = 0; i < buf.length; i++) {
    if (buf[i] === 0x7e) {
      out.push(0x7d, 0x02);
    } else if (buf[i] === 0x7d) {
      out.push(0x7d, 0x01);
    } else {
      out.push(buf[i]);
    }
  }
  out.push(0x7e);
  return Buffer.from(out);
}

function xorChecksum(buf) {
  let cs = 0;
  for (let i = 0; i < buf.length; i++) cs ^= buf[i];
  return cs & 0xff;
}

function bcdToString(buf) {
  let str = '';
  for (const byte of buf) {
    str += ((byte >> 4) & 0x0f).toString(10);
    str += (byte & 0x0f).toString(10);
  }
  return str.replace(/^0+/, '') || str;
}

function buildJt808Packet(msgId, phoneBcd, body) {
  const header = Buffer.alloc(12);
  header.writeUInt16BE(msgId, 0);
  header.writeUInt16BE(body.length & 0x03ff, 2);
  phoneBcd.copy(header, 4, 0, 6);
  header.writeUInt16BE(nextSeq(), 10);
  const raw = Buffer.concat([header, body]);
  const cs = Buffer.from([xorChecksum(raw)]);
  return escapeJt808(Buffer.concat([raw, cs]));
}

function buildGeneralResponse(phoneBcd, replySeq, replyMsgId, result = 0) {
  const body = Buffer.alloc(5);
  body.writeUInt16BE(replySeq, 0);
  body.writeUInt16BE(replyMsgId, 2);
  body.writeUInt8(result, 4);
  return buildJt808Packet(0x8001, phoneBcd, body);
}

function buildRegisterResponse(phoneBcd, replySeq, authCode = 'HKPLANT2026') {
  const authBuf = Buffer.from(authCode, 'ascii');
  const body = Buffer.alloc(3 + authBuf.length);
  body.writeUInt16BE(replySeq, 0);
  body.writeUInt8(0, 2); // 0 = success
  authBuf.copy(body, 3);
  return buildJt808Packet(0x8100, phoneBcd, body);
}

function sendWsText(socket, text) {
  const payload = Buffer.from(text, 'utf8');
  let header;
  if (payload.length < 126) {
    header = Buffer.from([0x81, payload.length]);
  } else if (payload.length < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(payload.length, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(payload.length), 2);
  }
  try {
    socket.write(Buffer.concat([header, payload]));
  } catch {
    wsClients.delete(socket);
  }
}

function broadcastJson(obj) {
  const text = JSON.stringify(obj);
  for (const sock of wsClients) {
    if (!sock.destroyed) sendWsText(sock, text);
    else wsClients.delete(sock);
  }
}

function parseLocationBody(body, ident) {
  if (body.length < 28) return null;
  const alarmFlags = body.readUInt32BE(0);
  const statusFlags = body.readUInt32BE(4);
  let lat = body.readUInt32BE(8) / 1_000_000;
  let lng = body.readUInt32BE(12) / 1_000_000;
  if (statusFlags & 0x04) lat = -lat; // South latitude bit
  if (statusFlags & 0x08) lng = -lng; // West longitude bit
  const speedKmh = Math.round(body.readUInt16BE(18) / 10);

  // Light-sensor / tamper / power-cut bits commonly used by BSJ HW-EG01G
  // Bit 8 = main power disconnected, Bit 28 = illegal removal / light-sensor tamper
  let tamperAlert = Boolean((alarmFlags & (1 << 8)) || (alarmFlags & (1 << 28)) || (alarmFlags & (1 << 27)));
  let batteryPct = 92;

  // Scan optional TLV extension items starting at offset 28
  let offset = 28;
  while (offset + 2 <= body.length) {
    const extId = body[offset];
    const extLen = body[offset + 1];
    offset += 2;
    if (offset + extLen > body.length) break;
    const extVal = body.subarray(offset, offset + extLen);
    if (extId === 0xe4 && extLen >= 1) {
      // BSJ battery percentage extension
      batteryPct = Math.min(100, Math.max(0, extVal[0]));
    } else if (extId === 0x2b && extLen >= 2) {
      const mv = extVal.readUInt16BE(0);
      if (mv > 3000 && mv <= 4300) {
        batteryPct = Math.min(100, Math.max(0, Math.round(((mv - 3300) / 900) * 100)));
      }
    } else if (extId === 0xeb && extLen >= 1 && extVal[0] === 0x01) {
      tamperAlert = true;
    }
    offset += extLen;
  }

  return {
    type: 'telemetry',
    ident,
    lat: Number(lat.toFixed(6)),
    lng: Number(lng.toFixed(6)),
    speedKmh,
    batteryPct,
    tamperAlert,
    connected: true,
    timestamp: new Date().toISOString().replace('T', ' ').slice(0, 19),
  };
}

function handleJt808Frame(frame, socket) {
  const unescaped = unescapeJt808(frame);
  if (unescaped.length < 13) return;
  const payload = unescaped.subarray(0, unescaped.length - 1);
  const checksum = unescaped[unescaped.length - 1];
  if (xorChecksum(payload) !== checksum) {
    console.warn('[JT808] Checksum mismatch, packet dropped');
    return;
  }

  const msgId = payload.readUInt16BE(0);
  const props = payload.readUInt16BE(2);
  const isSubPackage = Boolean(props & 0x2000);
  const phoneBcd = payload.subarray(4, 10);
  const ident = bcdToString(phoneBcd);
  const seq = payload.readUInt16BE(10);
  const bodyOffset = isSubPackage ? 16 : 12;
  const body = payload.subarray(bodyOffset);

  if (msgId === 0x0100) {
    console.log(`[JT808] Register (0x0100) ident=${ident}`);
    socket.write(buildRegisterResponse(phoneBcd, seq));
    broadcastJson({ type: 'register', ident, connected: true, timestamp: new Date().toISOString() });
  } else if (msgId === 0x0102) {
    console.log(`[JT808] Auth (0x0102) ident=${ident}`);
    socket.write(buildGeneralResponse(phoneBcd, seq, msgId, 0));
  } else if (msgId === 0x0002) {
    socket.write(buildGeneralResponse(phoneBcd, seq, msgId, 0));
    broadcastJson({ type: 'heartbeat', ident, connected: true, timestamp: new Date().toISOString() });
  } else if (msgId === 0x0200) {
    socket.write(buildGeneralResponse(phoneBcd, seq, msgId, 0));
    const telemetry = parseLocationBody(body, ident);
    if (telemetry) {
      console.log(
        `[JT808] Location (0x0200) ident=${ident} lat=${telemetry.lat} lng=${telemetry.lng} speed=${telemetry.speedKmh}km/h bat=${telemetry.batteryPct}% tamper=${telemetry.tamperAlert}`
      );
      broadcastJson(telemetry);
    }
  } else {
    socket.write(buildGeneralResponse(phoneBcd, seq, msgId, 0));
  }
}

// 1. Start JT808 TCP Server (Port 6688)
const tcpServer = net.createServer((socket) => {
  let buffer = Buffer.alloc(0);
  const peer = `${socket.remoteAddress}:${socket.remotePort}`;
  console.log(`[JT808] Tracker connected: ${peer}`);

  socket.on('data', (chunk) => {
    buffer = Buffer.concat([buffer, chunk]);
    while (true) {
      const start = buffer.indexOf(0x7e);
      if (start === -1) {
        buffer = Buffer.alloc(0);
        break;
      }
      if (start > 0) buffer = buffer.subarray(start);
      const end = buffer.indexOf(0x7e, 1);
      if (end === -1) break;
      const frame = buffer.subarray(1, end);
      buffer = buffer.subarray(end + 1);
      if (frame.length > 0) {
        handleJt808Frame(frame, socket);
      }
    }
  });

  socket.on('error', (err) => console.warn(`[JT808] Socket error (${peer}):`, err.message));
  socket.on('close', () => console.log(`[JT808] Tracker disconnected: ${peer}`));
});

// 2. Start RFC6455 WebSocket Bridge Server (Port 6689)
const httpServer = http.createServer((_req, res) => {
  res.writeHead(200, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(
    JSON.stringify({
      service: 'HK Plant Portal BSJ HW-EG01G JT808 Gateway',
      tcpPort: TCP_PORT,
      wsPort: WS_PORT,
      wsClients: wsClients.size,
      status: 'running',
    })
  );
});

httpServer.on('upgrade', (req, socket) => {
  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }
  const accept = crypto.createHash('sha1').update(key + WS_GUID).digest('base64');
  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n')
  );
  wsClients.add(socket);
  sendWsText(
    socket,
    JSON.stringify({
      type: 'status',
      connected: true,
      message: `已連線至 JT808 TCP ${TCP_PORT} 閘道，等待 HW-EG01G 封包…`,
    })
  );
  socket.on('close', () => wsClients.delete(socket));
  socket.on('error', () => wsClients.delete(socket));
});

tcpServer.listen(TCP_PORT, '0.0.0.0', () => {
  console.log(`[JT808] Listening for BSJ HW-EG01G trackers on TCP 0.0.0.0:${TCP_PORT}`);
});

httpServer.listen(WS_PORT, '0.0.0.0', () => {
  console.log(`[WS]    WebSocket telemetry bridge ready at ws://localhost:${WS_PORT}`);
});
