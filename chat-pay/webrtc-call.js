/*
 * CHAT-Pay free app-to-app voice calls (WebRTC, browser <-> browser).
 *
 * No carrier, no server cost: media flows peer-to-peer in the browser;
 * only SDP/ICE signaling messages travel through Supabase Realtime
 * broadcast channels (publishable browser key — safe to expose with RLS,
 * this is NOT the service_role secret).
 *
 * Each browser gets a persistent CHAT-Pay ID (localStorage `chatpay_peer_id`,
 * e.g. CP-7K2QX9). Both users must have the site open; the callee's browser
 * must be subscribed to its own channel `chatpay-call-<id>` (init() does that).
 * PSTN calls to mobile numbers still go through FreeSWITCH (see sip-call.js
 * and freeswitch/README.md) — this module is the free app-to-app path that
 * eFon-style apps offer as "free app-to-app calls".
 */
(function () {
  'use strict';
  var SUPABASE_URL = 'https://yeympzoyaukrpzlvvndk.supabase.co';
  var PUBLISHABLE_KEY = 'sb_publishable_dO6tK3UXNn9FHpHPoa2h4Q_6-73ChMg'; // browser-safe public key

  var peerId = null;
  try {
    peerId = localStorage.getItem('chatpay_peer_id');
    if (!peerId) {
      var alphabet = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
      var code = '';
      for (var i = 0; i < 6; i++) code += alphabet[Math.floor(Math.random() * alphabet.length)];
      peerId = 'CP-' + code;
      localStorage.setItem('chatpay_peer_id', peerId);
    }
  } catch (e) { peerId = 'CP-DEMO00'; }

  var sb = null, myChannel = null, pc = null, localStream = null;
  var hooks = {}, pendingOffer = null, remotePeer = null, iceQueue = [];
  var suppressHangupSignal = false;

  function myId() { return peerId; }
  function topicFor(id) { return 'chatpay-call-' + String(id || '').toLowerCase().replace(/[^a-z0-9-]/g, ''); }

  async function ensureClient() {
    if (sb) return sb;
    var mod = await import(window.CHATPAY_SUPABASE_CDN || 'https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm');
    sb = mod.createClient(SUPABASE_URL, PUBLISHABLE_KEY);
    return sb;
  }

  async function joinMyChannel() {
    var client = await ensureClient();
    if (myChannel) return myChannel;
    myChannel = client.channel(topicFor(peerId), { config: { broadcast: { self: false } } });
    myChannel.on('broadcast', { event: 'signal' }, function (msg) { onSignal(msg.payload || {}); });
    await new Promise(function (resolve, reject) {
      var timer = setTimeout(function () { reject(new Error('Signaling timeout — internet connection সমস্যা?')); }, 12000);
      myChannel.subscribe(function (status) {
        if (status === 'SUBSCRIBED') { clearTimeout(timer); resolve(); }
        if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') { clearTimeout(timer); reject(new Error('Signaling channel error: ' + status)); }
      });
    });
    return myChannel;
  }

  /** Send a signal to another peer's channel via the Realtime HTTP broadcast API. */
  async function send(toPeer, payload) {
    try {
      var res = await fetch(SUPABASE_URL + '/realtime/v1/api/broadcast', {
        method: 'POST',
        headers: {
          'apikey': PUBLISHABLE_KEY,
          'Authorization': 'Bearer ' + PUBLISHABLE_KEY,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ messages: [{ topic: topicFor(toPeer), event: 'signal', payload: payload }] }),
      });
      if (res.ok) return true;
      console.warn('[webrtc] HTTP broadcast failed', res.status);
    } catch (e) { console.warn('[webrtc] HTTP broadcast error', e); }
    // Fallback: temporary channel join + send.
    try {
      var client = await ensureClient();
      var ch = client.channel(topicFor(toPeer), { config: { broadcast: { self: false } } });
      await new Promise(function (resolve) {
        var done = false;
        var timer = setTimeout(function () { if (!done) { done = true; resolve(); } }, 4000);
        ch.subscribe(function (status) {
          if (status === 'SUBSCRIBED' && !done) {
            done = true; clearTimeout(timer);
            ch.send({ type: 'broadcast', event: 'signal', payload: payload })
              .finally(function () { setTimeout(function () { client.removeChannel(ch); }, 300); resolve(); });
          }
        });
      });
      return true;
    } catch (e) { console.error('[webrtc] fallback send failed', e); return false; }
  }

  function createPC() {
    var conn = new RTCPeerConnection({
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
      ],
    });
    conn.onicecandidate = function (e) {
      if (e.candidate && remotePeer) send(remotePeer, { type: 'ice', from: peerId, candidate: e.candidate });
    };
    conn.ontrack = function (e) {
      var audio = document.createElement('audio');
      audio.autoplay = true;
      audio.srcObject = e.streams[0];
      audio.id = 'chatpay-remote-audio';
      var old = document.getElementById('chatpay-remote-audio');
      if (old) old.remove();
      document.body.appendChild(audio);
    };
    conn.onconnectionstatechange = function () {
      if (conn.connectionState === 'connected' && hooks.onConnected) hooks.onConnected();
      if (conn.connectionState === 'failed') {
        fail(new Error('Connection failed — দুজনের internet/NAT সমস্যা হতে পারে'));
      }
    };
    return conn;
  }

  async function getMedia() {
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      throw new Error('এই browser-এ microphone support নেই');
    }
    localStream = await navigator.mediaDevices.getUserMedia({ audio: true });
    return localStream;
  }

  function flushIceQueue() {
    if (!pc) return;
    while (iceQueue.length) {
      var c = iceQueue.shift();
      pc.addIceCandidate(c).catch(function () { /* stale candidate */ });
    }
  }

  async function onSignal(p) {
    if (!p || p.from === peerId) return;
    try {
      if (p.type === 'offer') {
        if (pc || pendingOffer) { await send(p.from, { type: 'decline', from: peerId }); return; }
        pendingOffer = p; remotePeer = p.from;
        if (hooks.onIncoming) hooks.onIncoming(p.from);
      } else if (p.type === 'answer') {
        if (pc && p.sdp) { await pc.setRemoteDescription(new RTCSessionDescription(p.sdp)); flushIceQueue(); }
      } else if (p.type === 'ice') {
        if (!p.candidate) return;
        var cand = new RTCIceCandidate(p.candidate);
        if (pc && pc.remoteDescription) pc.addIceCandidate(cand).catch(function () {});
        else iceQueue.push(cand);
      } else if (p.type === 'hangup' || p.type === 'decline') {
        suppressHangupSignal = true;
        cleanupLocal();
        if (hooks.onRemoteEnd) hooks.onRemoteEnd(p.type);
      }
    } catch (e) { console.error('[webrtc] signal error', e); }
  }

  function fail(e) {
    if (hooks.onFailed) hooks.onFailed(e);
    cleanupLocal();
  }

  function cleanupLocal() {
    try { if (localStream) localStream.getTracks().forEach(function (t) { t.stop(); }); } catch (e) {}
    try { if (pc) pc.close(); } catch (e) {}
    var a = document.getElementById('chatpay-remote-audio');
    if (a) a.remove();
    pc = null; localStream = null; pendingOffer = null; iceQueue = [];
  }

  async function init(h) {
    hooks = h || hooks;
    await joinMyChannel();
    return true;
  }

  async function call(toPeer, h) {
    hooks = h || hooks;
    try {
      await joinMyChannel();
      await getMedia();
      remotePeer = String(toPeer || '').toUpperCase();
      pc = createPC();
      localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
      var offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      await send(remotePeer, { type: 'offer', from: peerId, sdp: pc.localDescription });
      if (hooks.onCalling) hooks.onCalling();
    } catch (e) { fail(e); }
  }

  async function accept(h) {
    hooks = h || hooks;
    if (!pendingOffer) return;
    try {
      await getMedia();
      remotePeer = pendingOffer.from;
      pc = createPC();
      localStream.getTracks().forEach(function (t) { pc.addTrack(t, localStream); });
      await pc.setRemoteDescription(new RTCSessionDescription(pendingOffer.sdp));
      flushIceQueue();
      var answer = await pc.createAnswer();
      await pc.setLocalDescription(answer);
      await send(remotePeer, { type: 'answer', from: peerId, sdp: pc.localDescription });
      pendingOffer = null;
    } catch (e) { fail(e); }
  }

  async function decline() {
    if (pendingOffer) await send(pendingOffer.from, { type: 'decline', from: peerId });
    pendingOffer = null; remotePeer = null;
  }

  async function hangup() {
    var peer = remotePeer;
    if (pc && peer && !suppressHangupSignal) {
      send(peer, { type: 'hangup', from: peerId }).catch(function () {});
    }
    suppressHangupSignal = false;
    cleanupLocal();
    remotePeer = null;
  }

  function setMuted(muted) {
    if (localStream) localStream.getAudioTracks().forEach(function (t) { t.enabled = !muted; });
  }

  function isBusy() { return !!pc || !!pendingOffer; }

  window.ChatPayWebRTC = {
    myId: myId, init: init, call: call, accept: accept,
    decline: decline, hangup: hangup, setMuted: setMuted, isBusy: isBusy,
  };
})();
