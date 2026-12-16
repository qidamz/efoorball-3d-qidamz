const ICE_CONFIG = {
  iceServers: [
    { urls: 'stun:stun.l.google.com:19302' },
    { urls: 'stun:stun1.l.google.com:19302' }
  ]
};

export function createLiveShareController({ onStatusChange, onViewerStream }) {
  let ws = null;
  let role = null; // 'broadcaster' | 'viewer' | null
  let currentEventId = null;
  let localStream = null;
  const peerMap = new Map(); // viewerId -> RTCPeerConnection (broadcaster)
  let viewerPc = null; // viewer RTCPeerConnection
  let reconnectTimer = null;

  let wsSupportedCache = null;

  async function checkWsSupport() {
    if (wsSupportedCache !== null) return wsSupportedCache;
    try {
      const res = await fetch('/api/health', { cache: 'no-store' });
      if (res.ok) {
        const json = await res.json();
        wsSupportedCache = json.wsSupported !== false;
        return wsSupportedCache;
      }
    } catch {}
    wsSupportedCache = true;
    return wsSupportedCache;
  }

  function getWsUrl() {
    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${window.location.host}/ws/live`;
  }

  function closePeerConnections() {
    peerMap.forEach(pc => {
      try { pc.close(); } catch {}
    });
    peerMap.clear();
    if (viewerPc) {
      try { viewerPc.close(); } catch {}
      viewerPc = null;
    }
  }

  function stopLocalMedia() {
    if (localStream) {
      localStream.getTracks().forEach(t => t.stop());
      localStream = null;
    }
  }

  function disconnect() {
    clearTimeout(reconnectTimer);
    if (ws && role === 'broadcaster' && ws.readyState === 1) {
      ws.send(JSON.stringify({ type: 'stop-broadcast', eventId: currentEventId }));
    }
    stopLocalMedia();
    closePeerConnections();
    if (ws) {
      try { ws.close(); } catch {}
      ws = null;
    }
    role = null;
  }

  async function connectSocket(eventId, targetRole) {
    clearTimeout(reconnectTimer);
    if (ws) {
      try { ws.close(); } catch {}
    }
    currentEventId = eventId;
    role = targetRole;

    const supported = await checkWsSupport();
    if (!supported) {
      role = null;
      onStatusChange?.({
        broadcasting: false,
        online: false,
        viewerCount: 0,
        message: 'Server Vercel memakai mode serverless (WebSocket share layar HP tidak aktif). Gunakan Link Live TikTok / Instagram di bawah, atau jalankan server Node.'
      });
      return;
    }

    let didOpen = false;
    ws = new WebSocket(getWsUrl());

    ws.onopen = () => {
      didOpen = true;
      if (role === 'broadcaster') {
        ws.send(JSON.stringify({ type: 'join-broadcaster', eventId: currentEventId }));
        onStatusChange?.({ broadcasting: true, online: true, viewerCount: 0, message: 'Siaran langsung aktif! Penonton dapat langsung menonton.' });
      } else if (role === 'viewer') {
        ws.send(JSON.stringify({ type: 'join-viewer', eventId: currentEventId }));
      }
    };

    ws.onerror = () => {
      if (!didOpen) {
        wsSupportedCache = false;
      }
    };

    ws.onmessage = async (evt) => {
      let msg;
      try {
        msg = JSON.parse(evt.data);
      } catch {
        return;
      }

      if (msg.type === 'room-status') {
        onStatusChange?.({
          broadcasting: role === 'broadcaster',
          online: msg.broadcasterOnline,
          viewerCount: msg.viewerCount || 0
        });
      }

      if (msg.type === 'joined-as-viewer') {
        onStatusChange?.({
          broadcasting: false,
          online: msg.broadcasterOnline,
          viewerCount: msg.viewerCount || 0,
          message: msg.broadcasterOnline ? 'Menghubungkan ke stream HP host...' : 'Menunggu host memulai share layar / kamera HP...'
        });
      }

      if (msg.type === 'broadcaster-ready') {
        onStatusChange?.({ broadcasting: false, online: true, message: 'Host memulai siaran! Memuat video...' });
      }

      if (msg.type === 'broadcaster-stopped') {
        if (viewerPc) {
          try { viewerPc.close(); } catch {}
          viewerPc = null;
        }
        onViewerStream?.(null);
        onStatusChange?.({ broadcasting: false, online: false, message: 'Siaran langsung dari HP host telah berakhir.' });
      }

      if (msg.type === 'broadcaster-replaced') {
        stopLocalMedia();
        closePeerConnections();
        role = null;
        onStatusChange?.({ broadcasting: false, online: true, message: 'Perangkat lain mengambil alih siaran event ini.' });
      }

      // Broadcaster handles incoming viewer
      if (role === 'broadcaster' && msg.type === 'viewer-joined' && msg.viewerId && localStream) {
        const vId = msg.viewerId;
        if (peerMap.has(vId)) {
          try { peerMap.get(vId).close(); } catch {}
        }
        const pc = new RTCPeerConnection(ICE_CONFIG);
        peerMap.set(vId, pc);
        localStream.getTracks().forEach(track => pc.addTrack(track, localStream));

        pc.onicecandidate = (e) => {
          if (e.candidate && ws && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'webrtc-ice', targetId: vId, candidate: e.candidate, eventId: currentEventId }));
          }
        };

        const offer = await pc.createOffer();
        await pc.setLocalDescription(offer);
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'webrtc-offer', targetId: vId, sdp: offer, eventId: currentEventId }));
        }
      }

      if (role === 'broadcaster' && msg.type === 'viewer-left' && msg.viewerId) {
        const pc = peerMap.get(msg.viewerId);
        if (pc) {
          try { pc.close(); } catch {}
          peerMap.delete(msg.viewerId);
        }
      }

      if (role === 'broadcaster' && msg.type === 'webrtc-answer' && msg.viewerId) {
        const pc = peerMap.get(msg.viewerId);
        if (pc && msg.sdp) {
          await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        }
      }

      if (role === 'broadcaster' && msg.type === 'webrtc-ice' && msg.viewerId && msg.candidate) {
        const pc = peerMap.get(msg.viewerId);
        if (pc) {
          try { await pc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
        }
      }

      // Viewer handles offer from broadcaster
      if (role === 'viewer' && msg.type === 'webrtc-offer' && msg.sdp) {
        if (viewerPc) {
          try { viewerPc.close(); } catch {}
        }
        viewerPc = new RTCPeerConnection(ICE_CONFIG);
        viewerPc.ontrack = (e) => {
          if (e.streams && e.streams[0]) {
            onViewerStream?.(e.streams[0]);
            onStatusChange?.({ broadcasting: false, online: true, message: 'Live stream langsung dari HP terhubung!' });
          }
        };
        viewerPc.onicecandidate = (e) => {
          if (e.candidate && ws && ws.readyState === 1) {
            ws.send(JSON.stringify({ type: 'webrtc-ice', candidate: e.candidate, eventId: currentEventId }));
          }
        };
        await viewerPc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
        const answer = await viewerPc.createAnswer();
        await viewerPc.setLocalDescription(answer);
        if (ws && ws.readyState === 1) {
          ws.send(JSON.stringify({ type: 'webrtc-answer', sdp: answer, eventId: currentEventId }));
        }
      }

      if (role === 'viewer' && msg.type === 'webrtc-ice' && msg.candidate && viewerPc) {
        try { await viewerPc.addIceCandidate(new RTCIceCandidate(msg.candidate)); } catch {}
      }
    };

    ws.onclose = () => {
      if (!didOpen) {
        wsSupportedCache = false;
        role = null;
        onStatusChange?.({
          broadcasting: false,
          online: false,
          viewerCount: 0,
          message: 'Koneksi WebSocket Live tidak tersedia di mode serverless. Gunakan Link Live TikTok / Instagram.'
        });
        return;
      }
      if (role === 'viewer' && currentEventId) {
        reconnectTimer = setTimeout(() => {
          if (role === 'viewer') connectSocket(currentEventId, 'viewer');
        }, 3000);
      }
    };
  }

  async function startBroadcast(eventId, mode = 'screen', previewVideoEl = null) {
    disconnect();
    const supported = await checkWsSupport();
    if (!supported) {
      throw new Error('Share layar WebRTC butuh server Node aktif. Di Vercel gunakan Link Live TikTok / Instagram.');
    }
    if (!navigator.mediaDevices) {
      throw new Error('Browser ini tidak mendukung akses media live.');
    }

    if (mode === 'screen') {
      if (typeof navigator.mediaDevices.getDisplayMedia !== 'function') {
        throw new Error('Share layar tidak didukung di browser HP ini. Gunakan mode "Kamera HP" atau masukkan link Live TikTok / IG.');
      }
      localStream = await navigator.mediaDevices.getDisplayMedia({
        video: { frameRate: { ideal: 30, max: 60 } },
        audio: true
      });
    } else {
      try {
        localStream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
          audio: true
        });
      } catch {
        localStream = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      }
    }

    if (previewVideoEl) {
      previewVideoEl.srcObject = localStream;
      previewVideoEl.muted = true;
      previewVideoEl.play().catch(() => {});
    }

    const videoTrack = localStream.getVideoTracks()[0];
    if (videoTrack) {
      videoTrack.onended = () => {
        disconnect();
        onViewerStream?.(null);
        onStatusChange?.({ broadcasting: false, online: false, message: 'Share layar / kamera dihentikan.' });
      };
    }

    connectSocket(eventId, 'broadcaster');
    return localStream;
  }

  function joinAsViewer(eventId) {
    if (role === 'broadcaster' && currentEventId === eventId) return;
    disconnect();
    connectSocket(eventId, 'viewer');
  }

  return {
    startBroadcast,
    joinAsViewer,
    disconnect,
    isBroadcasting: () => role === 'broadcaster'
  };
}
