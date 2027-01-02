/*
 * CHAT-Pay real SIP calling via FreeSWITCH WebRTC (browser <-> FreeSWITCH <-> wholesale carrier).
 *
 * GATED OFF by default — the landing demo dialer is untouched unless BOTH are set:
 *   localStorage.chatpay_sip_real = '1'
 *   localStorage.chatpay_api_token = <real API JWT from /api/auth/verify-otp>
 * Flow: GET /api/calls/sip-config -> POST /api/calls/session (server balance check)
 *       -> SIP.js REGISTER (extension password from config)
 *       -> INVITE destination with header X-ChatPay-CallId
 *       -> FreeSWITCH bridges to carrier; cdr-watcher bills server-side on hangup.
 * Server setup: chat-pay/freeswitch/README.md. SIP.js is loaded lazily from CDN.
 */
(function () {
  'use strict';
  let ua = null, session = null, registerer = null;

  const apiToken = () => { try { return localStorage.getItem('chatpay_api_token'); } catch (e) { return null; } };
  function enabled() {
    try { return localStorage.getItem('chatpay_sip_real') === '1' && !!apiToken(); }
    catch (e) { return false; }
  }

  async function hangup() {
    try { if (session) await session.bye(); } catch (e) { /* already gone */ }
    try { if (registerer) await registerer.unregister(); } catch (e) { /* noop */ }
    try { if (session) session.dispose(); } catch (e) { /* noop */ }
    try { if (ua) await ua.stop(); } catch (e) { /* noop */ }
    session = null; registerer = null; ua = null;
  }

  async function start(number, hooks) {
    hooks = hooks || {};
    const fail = e => { console.error('[sip] real call failed:', e); hooks.onFailed && hooks.onFailed(e); };
    try {
      const SIP = await import(window.CHATPAY_SIP_CDN || 'https://cdn.jsdelivr.net/npm/sip.js@0.21.0/+esm');
      const headers = { 'Authorization': 'Bearer ' + apiToken(), 'Content-Type': 'application/json' };

      const cfgRes = await fetch('/api/calls/sip-config', { headers });
      const cfg = await cfgRes.json();
      if (!cfgRes.ok || !cfg.configured) throw new Error('SIP server not configured' + (cfg.missing ? ' (missing: ' + cfg.missing.join(', ') + ')' : ''));

      const sessRes = await fetch('/api/calls/session', { method: 'POST', headers, body: JSON.stringify({ to: number }) });
      const sess = await sessRes.json();
      if (!sessRes.ok) throw new Error(sess.error ? sess.error.message : 'Call session rejected');

      const uri = SIP.UserAgent.makeURI('sip:' + cfg.extension + '@' + cfg.domain);
      ua = new SIP.UserAgent({
        uri,
        transportOptions: { server: cfg.wssUrl, connectionTimeout: 10 },
        authorizationUsername: cfg.extension,
        authorizationPassword: cfg.password,
      });
      await ua.start();
      registerer = new SIP.Registerer(ua);
      await registerer.register();

      const target = SIP.UserAgent.makeURI('sip:' + number + '@' + cfg.domain);
      session = new SIP.Inviter(ua, target, {
        requestOptions: { extraHeaders: ['X-ChatPay-CallId: ' + sess.callId] },
      });
      session.stateChange.addListener(state => {
        if (state === SIP.SessionState.Established) {
          try { // remote audio
            const pc = session.sessionDescriptionHandler.peerConnection;
            const audio = document.createElement('audio');
            audio.autoplay = true;
            const stream = new MediaStream();
            pc.ontrack = e => { stream.addTrack(e.track); audio.srcObject = stream; };
            document.body.appendChild(audio);
          } catch (e) { /* audio element best-effort */ }
          hooks.onConnected && hooks.onConnected(sess);
        }
        if (state === SIP.SessionState.Terminated) {
          hangup().finally(() => hooks.onEnded && hooks.onEnded(sess));
        }
      });
      await session.invite();
    } catch (e) {
      await hangup();
      fail(e);
    }
  }

  window.ChatPaySip = { enabled, start, hangup };
})();
