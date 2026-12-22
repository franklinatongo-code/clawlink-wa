/* ClawLink's WhatsApp Web adapter. Only runs on https://web.whatsapp.com. */
(function () {
  var VERSION = 9;
  if (window.__clawLinkBootVersion === VERSION) return;
  window.__clawLinkBootVersion = VERSION;
  window.__waBooted = true;

  var sleep = function (ms) { return new Promise(function (resolve) { setTimeout(resolve, ms); }); };
  var presenceSubscribed = Object.create(null);
  var presencePending = Object.create(null);

  function log() {
    var args = [].slice.call(arguments).map(function (value) {
      if (typeof value === 'string') return value;
      try { return JSON.stringify(value); } catch (e) { return String(value); }
    });
    try { AndroidWA.log(args.join(' ')); } catch (e) {}
  }
  function emit(method, value) {
    try { AndroidWA[method](JSON.stringify(value)); }
    catch (e) { log('bridge ' + method + ': ' + e); }
  }

  // Keep pairing inside ClawLink: forward only the live QR image, never expose
  // the WhatsApp Web page itself. QR payloads stay in memory and are cleared
  // by the native connection-state handler as soon as pairing succeeds.
  var lastPairingQr = '';
  var lastPairingQrSentAt = 0;
  function pollPairingQr() {
    try {
      if (phonePairing && phonePairing.number) return;
      if (typeof window.require !== 'function') return;
      var socket = window.require('WAWebSocketModel').Socket;
      var state = String(socket && socket.state || '').toUpperCase();
      if (state.indexOf('UNPAIRED') === -1) return;
      var canvases = Array.prototype.slice.call(document.querySelectorAll('canvas')).filter(function (canvas) {
        return canvas.width >= 160 && canvas.height >= 160 &&
          canvas.width <= 600 && canvas.height <= 600 &&
          Math.abs(canvas.width - canvas.height) <= 20;
      }).sort(function (a, b) { return b.width - a.width; });
      if (!canvases.length) return;
      var data = canvases[0].toDataURL('image/png');
      var now = Date.now();
      if (!data || data.length < 1000 || data.length > 250000) return;
      if (data === lastPairingQr && now - lastPairingQrSentAt < 10000) return;
      lastPairingQr = data;
      lastPairingQrSentAt = now;
      emit('onQr', { data: data });
    } catch (e) {}
  }
  if (!window.__clawLinkQrPoll) window.__clawLinkQrPoll = setInterval(pollPairingQr, 1400);

  // Phone-number pairing is driven through WhatsApp's own rendered linking UI.
  // ClawLink never fabricates a code; it only forwards a code actually rendered
  // by the WhatsApp page. Keep the phone number and code in memory only.
  var phonePairing = { number: '', started: false, code: '', lastStatus: '', timer: null };
  function visible(el) {
    if (!el) return false;
    var r = el.getBoundingClientRect(), st = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && st.visibility !== 'hidden' && st.display !== 'none';
  }
  function textOf(el) { return String(el && (el.innerText || el.textContent) || '').replace(/\s+/g, ' ').trim(); }
  function findAction(words) {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('button,[role="button"],[role="link"],a'));
    return nodes.find(function (el) {
      var t = textOf(el).toLowerCase();
      var aria = String(el.getAttribute('aria-label') || '').toLowerCase();
      var title = String(el.getAttribute('title') || '').toLowerCase();
      return visible(el) && words.some(function (w) {
        return t === w || t.indexOf(w) !== -1 || aria === w || aria.indexOf(w) !== -1 || title.indexOf(w) !== -1;
      });
    });
  }
  function setControlledInput(input, value) {
    input.focus();
    var proto = input.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
    var descriptor = Object.getOwnPropertyDescriptor(proto, 'value');
    if (descriptor && descriptor.set) descriptor.set.call(input, value);
    else input.value = value;
    var event;
    try { event = new InputEvent('input', { bubbles: true, inputType: 'insertText', data: value }); }
    catch (_) { event = new Event('input', { bubbles: true }); }
    input.dispatchEvent(event);
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }
  function findPhoneInput() {
    var selectors = 'input,textarea,[role="textbox"],[contenteditable="true"]';
    var nodes = Array.prototype.slice.call(document.querySelectorAll(selectors)).filter(visible);
    return nodes.find(function (el) {
      var hint = [
        el.type, el.placeholder, el.getAttribute('aria-label'), el.getAttribute('name'),
        el.getAttribute('data-testid'), el.getAttribute('autocomplete'),
        textOf(el.labels && el.labels[0])
      ].join(' ').toLowerCase();
      return /phone|telephone|mobile|number|tel/.test(hint) &&
        !/search|message|chat/.test(hint);
    }) || nodes.find(function (el) {
      return /^(tel|number)$/.test(String(el.type || '').toLowerCase());
    });
  }
  function pairStatus(status, extra) {
    if (phonePairing.lastStatus === status) return;
    phonePairing.lastStatus = status;
    emit('onPairingStatus', { status: status, detail: extra || '' });
  }
  function readRenderedPairingCode() {
    var nodes = Array.prototype.slice.call(document.querySelectorAll('body *')).filter(visible);
    for (var i = 0; i < nodes.length; i++) {
      var el = nodes[i];
      if (el.children.length > 2) continue;
      var t = textOf(el);
      if (t.length > 20 || t.length < 6) continue;
      var compact = t.replace(/[\s-]/g, '').toUpperCase();
      var nearby = textOf(el.parentElement).toLowerCase();
      var contextual = /code|link|device/.test(nearby) || /code|link|device/.test(textOf(el).toLowerCase());
      if (contextual && /^[A-Z0-9]{8}$/.test(compact)) {
        if (compact !== phonePairing.code) {
          phonePairing.code = compact;
          emit('onPairingCode', { code: compact });
          pairStatus('CODE_READY', 'Enter this code in WhatsApp on your primary phone.');
        }
        return;
      }
    }
  }
  var pairingDiagSent = false;
  function runPhonePairing() {
    if (!phonePairing.number) return;
    if (!pairingDiagSent) {
      pairingDiagSent = true;
      var diagInputs = Array.prototype.slice.call(document.querySelectorAll('input')).map(function (el) { return {type:el.type, placeholder:el.placeholder, aria:el.getAttribute('aria-label'), name:el.name, role:el.getAttribute('role'), visible:visible(el)}; });
      var diagActions = Array.prototype.slice.call(document.querySelectorAll('button,[role=\"button\"],a,[role=\"textbox\"]')).filter(visible).map(function (el) { return {tag:el.tagName, role:el.getAttribute('role'), aria:el.getAttribute('aria-label'), text:textOf(el).slice(0,100)}; }).slice(0,35);
      log('PAIR_DIAG', JSON.stringify({title:document.title, body:textOf(document.body).slice(0,1800), inputs:diagInputs, actions:diagActions}));
    }
    var bodyText = textOf(document.body).toLowerCase();
    if (/unable to connect|check your internet|no internet|connection lost|something went wrong/.test(bodyText)) {
      pairStatus('WAITING_FOR_NETWORK', 'WhatsApp Web is not connected yet. Check your internet connection.');
      return;
    }
    if (/link with phone number/.test(bodyText) && !phonePairing.started) {
      var action = findAction(['link with phone number', 'link with phone']);
      if (action) {
        phonePairing.started = true;
        action.click();
        pairStatus('OPENING_NUMBER_FORM', 'Opening WhatsApp phone-number linking.');
        return;
      }
    }
    var phoneInput = findPhoneInput();
    if (phoneInput && !phonePairing.submitted) {
      setControlledInput(phoneInput, phonePairing.number);
      // React-controlled inputs can render asynchronously; wait briefly before
      // pressing the action so the visible form state has time to update.
      phonePairing.submitted = true;
      setTimeout(function () {
        if (!phonePairing.number) return;
        var submit = findAction(['next', 'continue']);
        if (submit && !submit.disabled && submit.getAttribute('aria-disabled') !== 'true') {
          submit.click();
          pairStatus('WAITING_FOR_CODE', 'Waiting for WhatsApp to generate the linking code.');
        } else {
          phonePairing.submitted = false;
          pairStatus('ENTERING_NUMBER', 'Entering your number into WhatsApp.');
        }
      }, 350);
      return;
    }
    readRenderedPairingCode();
  }
  window.__clawLinkRequestPhonePairing = function (number) {
    var value = String(number || '').replace(/[^\d+]/g, '');
    if (!/^\+?\d{7,15}$/.test(value)) {
      emit('onPairingStatus', { status: 'ERROR', detail: 'Enter a valid phone number with country code.' });
      return false;
    }
    if (phonePairing.timer) clearInterval(phonePairing.timer);
    pairingDiagSent = false;
    phonePairing = { number: value, started: false, submitted: false, code: '', lastStatus: '', timer: null };
    pairStatus('STARTING', 'Opening WhatsApp phone-number linking.');
    var attempts = 0;
    phonePairing.timer = setInterval(function () {
      attempts++;
      runPhonePairing();
      if (phonePairing.code || attempts > 180) {
        clearInterval(phonePairing.timer);
        phonePairing.timer = null;
        if (!phonePairing.code && attempts > 180) pairStatus('ERROR', 'WhatsApp did not provide a linking code. Try again or use QR pairing.');
      }
    }, 1000);
    return true;
  };
  window.__clawLinkCancelPhonePairing = function () {
    if (phonePairing.timer) clearInterval(phonePairing.timer);
    phonePairing = { number: '', started: false, submitted: false, code: '', lastStatus: '', timer: null };
    emit('onPairingStatus', { status: 'CANCELLED', detail: 'Phone-number pairing cancelled.' });
  };

  function serialized(id) {
    if (!id) return '';
    if (typeof id === 'string') return id;
    return id._serialized || id.$1 || id.toString();
  }
  function msgChatId(msg) {
    try {
      var key = msg.id || {};
      var remote = key.remote;
      if (remote && typeof remote === 'object') return remote._serialized || remote.$1 || '';
      if (remote) return String(remote);
    } catch (e) {}
    try {
      var chat = msg.chat || (msg.getChat && msg.getChat());
      if (chat && chat.id) return serialized(chat.id);
    } catch (e) {}
    return '';
  }
  function statusFromAck(ack) {
    var value = Number(ack);
    if (value >= 3) return 'read';
    if (value === 2) return 'delivered';
    if (value === 1) return 'sent';
    return '';
  }
  function isEncodedImage(value) {
    var text = String(value || '').trim();
    return text.length > 40 && /^(?:\/9j\/|iVBORw0KGgo|UklGR)/.test(text) && /^[A-Za-z0-9+/=\r\n]+$/.test(text);
  }

  var senderAvatarCache = Object.create(null);
  var senderWidCache = Object.create(null);
  var senderPhoneCache = Object.create(null);
  var senderAvatarFetched = Object.create(null);
  var senderAvatarPending = Object.create(null);
  var senderAvatarQueued = Object.create(null);
  var senderAvatarQueue = [];
  var senderAvatarWorkers = 0;
  var MEDIA_TYPES = { image: 1, video: 1, ptt: 1, audio: 1, document: 1, sticker: 1 };
  var MEDIA_LABELS = { image: 'Photo', video: 'Video', ptt: 'Voice message', audio: 'Audio', document: 'Document', sticker: 'Sticker' };
  var MEDIA_MAX_BYTES = 60 * 1024 * 1024;
  var mediaAttempted = Object.create(null);
  var mediaPending = Object.create(null);
  var mediaQueue = [];
  var mediaWorkers = 0;

  function widUser(id) {
    var value = serialized(id);
    return value.split('@')[0].split(':')[0];
  }
  function phoneFromWid(id) {
    var value = serialized(id).trim();
    if (/^\+?\d{6,15}$/.test(value)) return value.charAt(0) === '+' ? value : '+' + value;
    if (/@(c\.us|s\.whatsapp\.net)$/.test(value)) {
      var user = widUser(value);
      if (/^\d{6,15}$/.test(user)) return '+' + user;
    }
    return '';
  }
  function participantModel(msg, senderId) {
    try {
      var meta = msg && msg.chat && msg.chat.groupMetadata;
      var participants = meta && meta.participants;
      var models = participants && (participants._models || (typeof participants.getModelsArray === 'function' ? participants.getModelsArray() : null));
      if (!models || !models.length) return null;
      for (var i = 0; i < models.length; i++) {
        var p = models[i];
        if (!p) continue;
        var ids = [serialized(p.id), serialized(p.phoneNumber), serialized(p.userid), serialized(p.lid)];
        if (ids.indexOf(senderId) === -1) continue;
        return p;
      }
    } catch (e) {}
    return null;
  }

  function participantContact(msg, senderId) {
    var participant = participantModel(msg, senderId);
    if (!participant) return null;
    try { if (participant.contact) return participant.contact; } catch (e) {}
    return participant;
  }

  function picturePhoneFromId(value) {
    var pnSerialized = serialized(value);
    if (/@(c\.us|s\.whatsapp\.net)$/.test(pnSerialized)) {
      var pnUser = pnSerialized.split('@')[0].split(':')[0];
      if (/^\d{6,15}$/.test(pnUser)) return '+' + pnUser;
    }
    return '';
  }

  function resolveSender(msg, isGroup) {
    var raw = msg && (msg.author || (msg.id && msg.id.participant));
    var senderId = serialized(raw || '');
    if (!senderId && isGroup) senderId = serialized((msg && msg.from) || '');
    if (!senderId && !isGroup) senderId = serialized((msg && (msg.from || msg.to)) || '');
    if (senderId && raw) senderWidCache[senderId] = raw;
    var participant = senderId ? participantModel(msg, senderId) : null;
    var contact = null;
    if (senderId) {
      try {
        var Contact = window.require('WAWebCollections').Contact;
        contact = Contact.get(senderId) || (raw && Contact.get(raw)) || null;
      } catch (e) {}
      if (!contact && participant) {
        try { contact = participant.contact || participant; } catch (e) {}
      }
    }
    if (senderId && contact && contact.id && !senderWidCache[senderId]) senderWidCache[senderId] = contact.id;
    var name = '';
    if (contact) {
      var candidates = [contact.name, contact.formattedName, contact.pushname, contact.notifyName, contact.shortName, contact.verifiedName, contact.displayName];
      if (participant) candidates = candidates.concat([participant.name, participant.formattedName, participant.pushname, participant.notifyName, participant.shortName]);
      for (var i = 0; i < candidates.length; i++) {
        var candidate = String(candidates[i] || '').trim();
        if (candidate && candidate.indexOf('@') === -1 && !/^\+?\d{6,}$/.test(candidate)) { name = candidate; break; }
      }
    }
    if (!name && msg && msg.notifyName) {
      var notify = String(msg.notifyName || '').trim();
      if (notify && notify.indexOf('@') === -1) name = notify;
    }
    var phone = '';
    var phoneSources = [];
    if (contact) phoneSources = phoneSources.concat([contact.phoneNumber, contact.id, contact.userid]);
    if (participant) {
      try { phoneSources = phoneSources.concat([participant.phoneNumber, participant.userid, participant.lid]); } catch (e) {}
      try { if (participant.contact) phoneSources = phoneSources.concat([participant.contact.phoneNumber, participant.contact.id]); } catch (e) {}
    }
    for (var s = 0; s < phoneSources.length && !phone; s++) phone = picturePhoneFromId(phoneSources[s]);
    if (!phone) phone = phoneFromWid(senderId);
    var display = name || phone;
    if (!display && senderId) {
      var digits = senderId.replace(/\D/g, '');
      display = isGroup ? 'Group member' : 'Unknown contact';
    }
    if (senderId) {
      if (phone) senderPhoneCache[senderId] = phone;
      if (contact && contact.id && !senderWidCache[senderId]) {
        try { senderWidCache[senderId] = contact.id; } catch (e) {}
      }
    }
    return {
      senderId: senderId,
      senderName: display,
      senderPhone: phone,
      senderDisplayName: name,
      senderAvatar: senderAvatarCache[senderId] || ''
    };
  }

  function avatarMime(base64) {
    return base64.indexOf('/9j/') === 0 ? 'image/jpeg' : (base64.indexOf('iVBORw0KGgo') === 0 ? 'image/png' : 'image/webp');
  }

  function profilePicUrlFromModel(model) {
    if (!model) return '';
    var values = [];
    try { values.push(model.img, model.eurl, model.__x_eurl, model.previewEurl, model.__x_previewEurl); } catch (e) {}
    for (var i = 0; i < values.length; i++) {
      var candidate = values[i];
      if (typeof candidate === 'string' && /^https:\/\/(pps|mmg)\.whatsapp\.net\//.test(candidate)) return candidate;
    }
    return '';
  }

  async function findProfilePictureUrl(id) {
    try {
      var cols = window.require('WAWebCollections');
      var ProfilePicThumb = cols.ProfilePicThumb;
      var Contact = cols.Contact;
      var contact = null;
      try { contact = Contact.get(id) || Contact.get(senderWidCache[id]); } catch (e) {}
      var targets = [];
      if (senderWidCache[id]) targets.push(senderWidCache[id]);
      if (contact && contact.id) targets.push(contact.id);
      var phone = senderPhoneCache[id] || '';
      if (phone) {
        var phoneWid = phone.replace(/^\+/, '') + '@c.us';
        targets.push(phoneWid);
        try { var pc = Contact.get(phoneWid); if (pc && pc.id) targets.push(pc.id); } catch (e) {}
      }
      targets.push(id);
      var seen = [];
      for (var t = 0; t < targets.length; t++) {
        var target = targets[t];
        if (!target) continue;
        var key = serialized(target);
        if (!key || seen.indexOf(key) !== -1) continue;
        seen.push(key);
        var model = null;
        try {
          if (ProfilePicThumb && typeof ProfilePicThumb.find === 'function') {
            model = await Promise.race([
              ProfilePicThumb.find(target),
              new Promise(function (resolve) { setTimeout(function () { resolve(null); }, 2200); })
            ]);
          }
        } catch (e) {}
        if (!model) {
          try { model = ProfilePicThumb && typeof ProfilePicThumb.get === 'function' ? ProfilePicThumb.get(target) : null; } catch (e) {}
        }
        var url = profilePicUrlFromModel(model);
        if (url) return url;
        if (contact && target === id) {
          try {
            var contactPp = contact.getProfilePicThumb ? contact.getProfilePicThumb() : null;
            url = profilePicUrlFromModel(contactPp);
            if (url) return url;
          } catch (e) {}
        }
        if (phone && target !== id) {
          var phoneId = phone.replace(/^\+/, '') + '@c.us';
          try {
            var phoneContact = Contact.get(phoneId);
            var phonePp = phoneContact && phoneContact.getProfilePicThumb ? phoneContact.getProfilePicThumb() : null;
            url = profilePicUrlFromModel(phonePp);
            if (url) return url;
          } catch (e) {}
        }
      }
    } catch (e) {}
    return '';
  }

  async function pictureDataUrl(url) {
    if (!url) return '';
    try {
      var response = await fetch(url);
      if (response.ok) {
        var blob = await response.blob();
        if (blob && blob.size > 0 && blob.size < 420000) {
          var bytes = new Uint8Array(await blob.arrayBuffer());
          var mime = blob.type && /^image\//.test(blob.type) ? blob.type : 'image/jpeg';
          return 'data:' + mime + ';base64,' + base64FromBytes(bytes);
        }
      }
    } catch (e) {}
    return url;
  }

  function pumpSenderAvatars() {
    while (senderAvatarWorkers < 3 && senderAvatarQueue.length) {
      var senderId = senderAvatarQueue.shift();
      if (!senderId || senderAvatarFetched[senderId] || senderAvatarPending[senderId]) continue;
      if (typeof window.require !== 'function') return;
      senderAvatarPending[senderId] = true;
      senderAvatarWorkers++;
      (async function (id) {
        try {
          var picture = await findProfilePictureUrl(id);
          var data = '';
          if (picture) data = await pictureDataUrl(picture);
          if (!data && window.WWebJS && typeof window.WWebJS.getProfilePicThumbToBase64 === 'function') {
            try {
              var base64 = await window.WWebJS.getProfilePicThumbToBase64(id);
              if (base64 && /^[A-Za-z0-9+/=]+$/.test(base64) && base64.length > 80) {
                data = 'data:' + avatarMime(base64) + ';base64,' + base64;
              }
            } catch (e) {}
          }
          if (data) {
            senderAvatarCache[id] = data;
            emit('onSenderAvatar', { senderId: id, avatarData: data });
          }
        } catch (error) {
          log('participant picture lookup failed');
        } finally {
          senderAvatarFetched[id] = true;
          delete senderAvatarPending[id];
          senderAvatarWorkers--;
          pumpSenderAvatars();
        }
      })(senderId);
    }
  }

  function enqueueSenderAvatars(ids, limit) {
    var seen = Object.create(null);
    var added = 0;
    for (var i = 0; i < (ids || []).length && added < (limit || 24); i++) {
      var id = serialized(ids[i]);
      if (!id || seen[id] || senderAvatarFetched[id] || senderAvatarPending[id] || senderAvatarQueued[id]) continue;
      if (!/@(lid|c\.us|s\.whatsapp\.net)$/.test(id)) continue;
      seen[id] = true;
      senderAvatarQueued[id] = true;
      senderAvatarQueue.push(id);
      added++;
    }
    if (added) pumpSenderAvatars();
  }

  function base64FromBytes(bytes) {
    var parts = [];
    for (var i = 0; i < bytes.length; i += 0x8000) {
      parts.push(String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000)));
    }
    return btoa(parts.join(''));
  }

  function mediaIdOf(msg) {
    try { return serialized(msg && msg.id); } catch (e) { return ''; }
  }

  async function downloadMediaForModel(msg) {
    var messageId = mediaIdOf(msg);
    if (!messageId) return;
    var chatId = msgChatId(msg);
    if (!chatId) return;
    var lastError = null;
    for (var attempt = 0; attempt < 3; attempt++) {
      try {
        var mo = msg.mediaObject || null;
        var mimetype = msg.mimetype || (msg.mediaData && msg.mediaData.mimetype) || 'application/octet-stream';
        var filename = msg.filename || (msg.mediaData && msg.mediaData.filename) || (mo && mo.filename) || '';
        var Cache = window.require('WAWebMediaInMemoryBlobCache').InMemoryMediaBlobCache;
        if (!Cache) throw new Error('WhatsApp media cache unavailable');
        var filehash = mo && mo.filehash;
        if (!filehash || !Cache.has(filehash)) {
          try {
            await msg.downloadMedia({
              downloadEvenIfExpensive: true,
              isUserInitiated: true,
              isAutoDownload: false,
              shouldThrowAbortError: false
            });
          } catch (e) { lastError = e; }
        }
        mo = msg.mediaObject || mo;
        filehash = (mo && mo.filehash) || filehash;
        if (!filehash) throw lastError || new Error('WhatsApp did not expose a media cache key');
        var url = null;
        try { url = Cache.getOrCreateURL(filehash); } catch (e) { lastError = e; }
        if (!url) throw lastError || new Error('WhatsApp media URL unavailable');
        var response = await fetch(url);
        if (!response.ok) throw new Error('WhatsApp media cache returned ' + response.status);
        var blob = await response.blob();
        if (!blob || blob.size <= 0) throw new Error('WhatsApp media cache returned an empty file');
        if (blob.size > MEDIA_MAX_BYTES) {
          mediaAttempted[messageId] = true;
          emit('onMediaError', { chatId: chatId, messageId: messageId, error: 'This attachment exceeds ClawLink’s 60 MB in-app limit.' });
          return;
        }
        if (!mimetype || mimetype === 'application/octet-stream') mimetype = blob.type || mimetype;
        var bytes = new Uint8Array(await blob.arrayBuffer());
        var data = base64FromBytes(bytes);
        if (!data) throw new Error('Could not encode media data');
        emit('onMediaData', { chatId: chatId, messageId: messageId, mimetype: mimetype, filename: filename, data: data });
        mediaAttempted[messageId] = true;
        return;
      } catch (error) {
        lastError = error;
        if (attempt < 2) await new Promise(function (resolve) { setTimeout(resolve, 700 * (attempt + 1)); });
      }
    }
    mediaAttempted[messageId] = true;
    log('media download failed after retries: ' + lastError);
    emit('onMediaError', { chatId: chatId, messageId: messageId, error: 'ClawLink could not cache this attachment after three attempts.' });
  }

  function pumpMedia() {
    while (mediaWorkers < 2 && mediaQueue.length) {
      let msg = mediaQueue.shift();
      let messageId = mediaIdOf(msg);
      if (!msg || !messageId || mediaAttempted[messageId]) {
        if (messageId) delete mediaPending[messageId];
        continue;
      }
      mediaWorkers++;
      downloadMediaForModel(msg).then(function () {
        delete mediaPending[messageId];
        mediaWorkers--;
        pumpMedia();
      }, function () {
        delete mediaPending[messageId];
        mediaWorkers--;
        pumpMedia();
      });
    }
  }

  function queueMessageMedia(models, limit) {
    var added = 0;
    for (var i = (models || []).length - 1; i >= 0 && added < (limit || 24); i--) {
      var msg = models[i];
      if (!msg || !MEDIA_TYPES[msg.type]) continue;
      var messageId = mediaIdOf(msg);
      if (!messageId || mediaAttempted[messageId] || mediaPending[messageId]) continue;
      mediaPending[messageId] = true;
      mediaQueue.push(msg);
      added++;
    }
    if (added) pumpMedia();
  }

  window.__waDownloadMedia = function (chatId, messageId) {
    try {
      if (!chatId || !messageId || typeof window.require !== 'function') return false;
      var collection = window.require('WAWebCollections').Msg;
      var message = collection && typeof collection.get === 'function' ? collection.get(messageId) : null;
      if (!message) {
        var models = collection && (collection._models || (typeof collection.getModelsArray === 'function' ? collection.getModelsArray() : []));
        for (var i = 0; i < (models || []).length; i++) {
          var candidate = models[i];
          if (candidate && serialized(candidate.id) === messageId && msgChatId(candidate) === chatId) {
            message = candidate;
            break;
          }
        }
      }
      if (!message) {
        // Older messages are often evicted from the global Msg collection but
        // still live on the loaded chat's message collection.
        try {
          var chat = window.require('WAWebCollections').Chat?.get(chatId);
          var chatMsgs = chat && chat.msgs && (chat.msgs._models || chat.msgs.models || (typeof chat.msgs.getModelsArray === 'function' ? chat.msgs.getModelsArray() : []));
          for (var j = 0; j < (chatMsgs || []).length; j++) {
            var chatCandidate = chatMsgs[j];
            if (chatCandidate && serialized(chatCandidate.id) === messageId) {
              message = chatCandidate;
              break;
            }
          }
        } catch (e) {}
      }
      if (!message || msgChatId(message) !== chatId || !MEDIA_TYPES[message.type]) {
        emit('onMediaError', { chatId: chatId, messageId: messageId, error: 'This attachment is not available in the current WhatsApp session.' });
        return false;
      }
      downloadMediaForModel(message).catch(function () {});
      return true;
    } catch (error) {
      emit('onMediaError', { chatId: chatId, messageId: messageId, error: 'ClawLink could not locate this attachment.' });
      return false;
    }
  };

  var DUMMY_NAMES = { 'whatsapp contact': 1, 'whatsapp group': 1, 'unknown': 1, 'group participant': 1, 'group member': 1, 'unnamed group': 1 };
  function cleanDisplayName(value, chatId) {
    var candidate = String(value || '').trim();
    if (!candidate || candidate.length > 140) return '';
    if (candidate.indexOf('@') !== -1) return '';
    if (DUMMY_NAMES[candidate.toLowerCase()]) return '';
    if (/^(member|participant)\s+\d+$/i.test(candidate)) return '';
    var id = String(chatId || '');
    var user = id.split('@')[0];
    if (candidate === id || candidate === user) return '';
    if (/^\d{5,}$/.test(candidate)) return '';
    if (/^_+$/.test(candidate)) return '';
    return candidate;
  }
  function newsletterTitle(chatId) {
    try {
      var cols = window.require('WAWebCollections');
      var id = serialized(chatId);
      var collections = [cols.WAWebNewsletterCollection, cols.WAWebNewsletterMetadataCollection];
      for (var c = 0; c < collections.length; c++) {
        var col = collections[c];
        if (!col) continue;
        var model = null;
        try { model = col.get ? col.get(chatId) || col.get(id) : null; } catch (e) {}
        if (!model) continue;
        var candidates = [];
        try { candidates.push(model.__x_name, model.name, model.__x_formattedTitle, model.formattedTitle, model.title, model.subject); } catch (e) {}
        try { var meta = model.__x_newsletterMetadata || model.newsletterMetadata; if (meta) candidates.push(meta.name, meta.__x_name, meta.title, meta.subject); } catch (e) {}
        for (var i = 0; i < candidates.length; i++) {
          var name = cleanDisplayName(candidates[i], id);
          if (name) return name;
        }
      }
    } catch (e) {}
    return '';
  }
  function resolveChatTitle(chat, chatId) {
    var id = serialized(chatId || (chat && chat.id));
    if (!id) return '';
    var contact = null;
    try { contact = (chat && chat.contact) || null; } catch (e) {}
    if (!contact) {
      try {
        var Contact = window.require('WAWebCollections').Contact;
        contact = Contact && (Contact.get(chatId) || Contact.get(chat && chat.id) || Contact.get(id));
      } catch (e) {}
    }
    var contactName = '';
    if (contact) {
      var contactCandidates = [];
      try { contactCandidates.push(contact.formattedName, contact.__x_formattedName, contact.verifiedName, contact.__x_verifiedName, contact.pushname, contact.__x_pushname, contact.notifyName, contact.__x_notifyName, contact.name, contact.__x_name, contact.shortName, contact.__x_shortName, contact.displayName, contact.__x_displayNameLID, contact.username, contact.__x_username); } catch (e) {}
      for (var i = 0; i < contactCandidates.length; i++) {
        var candidate = cleanDisplayName(contactCandidates[i], id);
        if (candidate) { contactName = candidate; break; }
      }
    }
    var groupMeta = {};
    try { groupMeta = (chat && chat.groupMetadata) || {}; } catch (e) {}
    if (id.endsWith('@g.us') && !groupMeta.subject && !groupMeta.name) {
      try {
        var GroupMetadata = window.require('WAWebCollections').GroupMetadata;
        var cachedGroup = GroupMetadata && (GroupMetadata.get(chat && chat.id) || GroupMetadata.get(id));
        if (cachedGroup) groupMeta = cachedGroup;
      } catch (e) {}
    }
    var groupSubject = '';
    try { groupSubject = cleanDisplayName(groupMeta.subject || groupMeta.__x_subject || groupMeta.name || groupMeta.__x_name || groupMeta.formattedTitle || groupMeta.__x_formattedTitle || (groupMeta.groupMetadata && (groupMeta.groupMetadata.subject || groupMeta.groupMetadata.__x_subject)), id); } catch (e) {}
    var chatCandidates = [];
    try { chatCandidates.push(chat && chat.formattedTitle, chat && chat.name, chat && chat.__x_formattedTitle, chat && chat.__x_name); } catch (e) {}
    for (var n = 0; n < chatCandidates.length; n++) {
      var title = cleanDisplayName(chatCandidates[n], id);
      if (title) return title;
    }
    if (groupSubject) return groupSubject;
    if (contactName) return contactName;
    if (id.endsWith('@newsletter')) {
      var nt = newsletterTitle(id);
      if (nt) return nt;
    }
    if (id.endsWith('@c.us') || id.endsWith('@s.whatsapp.net')) {
      var phone = phoneFromWid(id);
      if (phone) return phone;
    }
    if (contact) {
      try {
        var phoneSources = [contact.phoneNumber, contact.id];
        for (var s = 0; s < phoneSources.length; s++) {
          var ph = phoneFromWid(phoneSources[s]);
          if (ph) return ph;
        }
      } catch (e) {}
    }
    return '';
  }

  function model(msg) {
    var result = window.WWebJS.getMessageModel(msg);
    if (msg && msg.id && typeof msg.id.fromMe === "boolean") result.fromMe = msg.id.fromMe;
    if (isEncodedImage(result && result.body)) {
      result.body = '';
      result.type = 'image';
      result.mediaDesc = 'Photo attachment';
    }
    try {
      result.chatName = resolveChatTitle(msg.chat, msg.chat && msg.chat.id) || '';
      result.isGroup = Boolean(msg.chat && msg.chat.groupMetadata) || (msg.from && msg.from.server === 'g.us');
      var sender = resolveSender(msg, result.isGroup);
      if (result.isGroup && !msg.id.fromMe) {
        result.senderId = sender.senderId;
        result.senderName = sender.senderName;
        result.senderPhone = sender.senderPhone;
        result.sender = sender.senderName;
      }
      var mentions = msg.mentionedJidList || result.mentionedJidList || [];
      var current = '';
      try {
        var factory = window.require('WAWebWidFactory');
        if (typeof factory.getCurrentUserWid === 'function') current = serialized(factory.getCurrentUserWid());
      } catch (e) {}
      result.isMentioned = Boolean(msg.isMentioned === true || mentions.some(function (entry) {
        return serialized(entry) === current && current;
      }));
      if (!result.mediaDesc && MEDIA_LABELS[result.type]) {
        result.mediaDesc = result.filename || MEDIA_LABELS[result.type];
      }
    } catch (e) {}
    return result;
  }

  function attachAck(model) {
    if (!model || model.__clawAckHooked) return;
    try {
      if (typeof model.on !== 'function') return;
      model.__clawAckHooked = true;
      var fire = function () {
        try {
          var status = statusFromAck(model.ack);
          if (!status) return;
          emit('onAck', {
            id: serialized(model.id),
            chatId: msgChatId(model),
            ack: Number(model.ack),
            status: status
          });
        } catch (e) { log('ack hook: ' + e); }
      };
      model.on('change:ack', fire);
    } catch (e) { log('attachAck: ' + e); }
  }

  function presencePayload(chatId, presence) {
    if (!presence) return null;
    var cs = null;
    try { cs = presence.chatstate; } catch (e) {}
    var type = '';
    try { type = (cs && cs.type) ? String(cs.type) : ''; } catch (e) {}
    var typingIds = [];
    var recordingIds = [];
    try { typingIds = presence.typingUserIds || []; } catch (e) {}
    try { recordingIds = presence.recordingUserIds || []; } catch (e) {}
    var online = false;
    try { online = Boolean(presence.isOnline); } catch (e) {}
    return {
      chatId: chatId,
      typing: type === 'typing' || typingIds.length > 0,
      recording: type === 'recording_audio' || recordingIds.length > 0,
      online: online
    };
  }

  function bindPresence(chatId, presence) {
    if (!presence || presence.__clawPresenceBound) return;
    presence.__clawPresenceBound = true;
    var update = function () {
      var payload = presencePayload(chatId, presence);
      if (!payload) return;
      emit('onTyping', { chatId: chatId, typing: payload.typing, recording: payload.recording });
      emit('onPresence', { chatId: chatId, online: payload.online });
    };
    try { presence.on('change:chatstate', update); } catch (e) {}
    try { presence.on('change:typingUserIds', update); } catch (e) {}
    try { presence.on('change:recordingUserIds', update); } catch (e) {}
    try { presence.on('change:isOnline', update); } catch (e) {}
    try { presence.on('change:hasData', update); } catch (e) {}
    try {
      if (presence.chatstate && typeof presence.chatstate.on === 'function') {
        presence.chatstate.on('change:type', update);
      }
    } catch (e) {}
    update();
  }

  function subscribePresence(chatId) {
    if (!chatId || chatId === 'status@broadcast' || presenceSubscribed[chatId] || presencePending[chatId]) return;
    presencePending[chatId] = true;
    try {
      var collections = window.require('WAWebCollections');
      var Presence = collections && collections.Presence;
      if (!Presence) { delete presencePending[chatId]; return; }
      var existing = null;
      try { existing = Presence.get(chatId); } catch (e) {}
      if (existing) {
        presenceSubscribed[chatId] = true;
        delete presencePending[chatId];
        bindPresence(chatId, existing);
        return;
      }
      var found = null;
      try { found = Presence.find ? Presence.find(chatId) : Presence.get(chatId); } catch (e) {}
      Promise.resolve(found).then(function () {
        presenceSubscribed[chatId] = true;
        delete presencePending[chatId];
        var model = null;
        try { model = Presence.get(chatId); } catch (e) {}
        if (model) bindPresence(chatId, model);
      }, function () {
        delete presencePending[chatId];
      });
    } catch (e) {
      delete presencePending[chatId];
    }
  }

  var avatarFetched = Object.create(null);
  var avatarPending = Object.create(null);
  async function fetchChatAvatars(chats) {
    var loaded = 0;
    var candidates = (chats || []).filter(function (chat) {
      var id = chat && serialized(chat.id);
      return id && !avatarFetched[id] && !avatarPending[id];
    });
    // Keep the authenticated image requests bounded so a large chat list does
    // not stall WhatsApp Web or flood the native bridge with base64 payloads.
    for (var offset = 0; offset < candidates.length; offset += 4) {
      var batch = candidates.slice(offset, offset + 4);
      await Promise.all(batch.map(async function (chat) {
        var chatId = serialized(chat.id);
        avatarPending[chatId] = true;
        try {
          // Try WhatsApp's profile-picture model first; the WebJS helper is
          // not present in every WhatsApp Web build and may return empty for
          // group/channel identifiers even when their picture is available.
          var picture = await findProfilePictureUrl(chatId);
          var data = picture ? await pictureDataUrl(picture) : '';
          if (!data && window.WWebJS && typeof window.WWebJS.getProfilePicThumbToBase64 === 'function') {
            var base64 = await window.WWebJS.getProfilePicThumbToBase64(chat.id);
            if (base64 && /^[A-Za-z0-9+/=]+$/.test(base64) && base64.length > 80) {
              var mime = base64.indexOf('/9j/') === 0 ? 'image/jpeg' : (base64.indexOf('iVBORw0KGgo') === 0 ? 'image/png' : 'image/webp');
              data = 'data:' + mime + ';base64,' + base64;
            }
          }
          if (data) {
            avatarFetched[chatId] = true;
            loaded++;
            emit('onChatAvatar', { chatId: chatId, avatarData: data });
          }
        } catch (error) { log('profile picture lookup failed: ' + error); }
        finally { delete avatarPending[chatId]; }
      }));
      await sleep(120);
    }
    log('profile pictures downloaded: ' + loaded + '/' + candidates.length + ' pending chats');
  }

  function defineHelpers() {
    window.__waSend = async function (chatId, text, quotedId, requestId) {
      try {
        if (!window.WWebJS || typeof window.WWebJS.sendMessage !== 'function') throw new Error('WhatsApp send service is not ready. Reconnect WhatsApp and try again.');
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (!chat) throw new Error('Chat not found');
        var sent;
        try {
          sent = await window.WWebJS.sendMessage(chat, text, quotedId ? { quotedMessageId: quotedId, waitUntilMsgSent: true } : { waitUntilMsgSent: true });
        } catch (error) {
          if (!quotedId) throw error;
          sent = await window.WWebJS.sendMessage(chat, text, { waitUntilMsgSent: true });
        }
        if (sent) attachAck(sent);
        emit('onSent', {
          requestId: requestId,
          chatId: chatId,
          id: sent && serialized(sent.id),
          timestamp: sent && (sent.timestamp || sent.t),
          ack: sent ? Number(sent.ack || 0) : 0
        });
        return true;
      } catch (error) {
        log('text send failed', { chatId: chatId, error: String(error), stack: error && error.stack });
        emit('onError', { requestId: requestId, chatId: chatId, error: String(error) + (error && error.stack ? ' | ' + error.stack : '') });
        return false;
      }
    };

    window.__waSendMedia = async function (chatId, data, mimetype, filename, caption, asVoice, asSticker, requestId) {
      try {
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (!chat) throw new Error('Chat not found');
        var sent = await window.WWebJS.sendMessage(chat, caption || undefined, {
          media: { data: data, mimetype: mimetype, filename: filename },
          sendAudioAsVoice: Boolean(asVoice),
          sendMediaAsSticker: Boolean(asSticker),
          waitUntilMsgSent: true,
          sendMediaAsDocument: !asVoice && !asSticker && !/^(image|video|audio)\//.test(mimetype)
        });
        if (sent) attachAck(sent);
        emit('onSent', {
          requestId: requestId, chatId: chatId,
          id: sent && serialized(sent.id),
          timestamp: sent && (sent.timestamp || sent.t),
          ack: sent ? Number(sent.ack || 0) : 0
        });
        return true;
      } catch (error) {
        emit('onError', { requestId: requestId, chatId: chatId, error: String(error) });
        return false;
      }
    };

    window.__waTyping = async function (chatId, typing) {
      if (!chatId) return false;
      try {
        if (typing) {
          await window.require('WAWebChatStateBridge').sendChatStateComposing(
            window.require('WAWebWidFactory').createWid(chatId)
          );
        } else {
          await window.require('WAWebChatStateBridge').sendChatStatePaused(
            window.require('WAWebWidFactory').createWid(chatId)
          );
        }
        return true;
      } catch (error) {
        try {
          await window.WWebJS.sendChatstate(typing ? 'typing' : 'stop', chatId);
          return true;
        } catch (fallbackError) {
          log('typing: ' + fallbackError);
          return false;
        }
      }
    };

    window.__waSeen = async function (chatId) {
      if (!chatId) return false;
      try {
        await window.WWebJS.sendSeen(chatId);
        return true;
      } catch (error) {
        log('sendSeen: ' + error);
        return false;
      }
    };

    window.__waReact = async function (chatId, messageId, emoji) {
      try {
        var Msg = window.require('WAWebCollections').Msg;
        var msg = Msg.get(messageId);
        if (!msg) {
          var loaded = await Msg.getMessagesById([messageId]);
          msg = loaded && loaded.messages ? loaded.messages[0] : null;
        }
        if (!msg) throw new Error('Message not found');
        await window.require('WAWebSendReactionMsgAction').sendReactionToMsg(msg, emoji || '');
        return true;
      } catch (error) {
        log('react: ' + error);
        emit('onError', { chatId: chatId, operation: 'react', error: String(error) });
        return false;
      }
    };

    window.__clawLinkSyncChats = async function (requestId) {
      try {
        var chatCollection = window.require('WAWebCollections').Chat;
        var chats = chatCollection.getModelsArray();
        for (var attempt = 0; (!chats || !chats.length) && attempt < 6; attempt++) {
          await sleep(1200);
          chats = chatCollection.getModelsArray();
        }
        // Group titles are sometimes lazy-loaded separately from the chat list.
        // Resolve missing group subjects from WhatsApp's metadata collection before
        // serializing, rather than persisting the generic "WhatsApp group" label.
        try {
          var GroupMetadataCollection = window.require('WAWebCollections').GroupMetadata;
          var groupChats = (chats || []).filter(function (chat) {
            var meta = chat && chat.groupMetadata;
            return chat && serialized(chat.id).endsWith('@g.us') && !(meta && (meta.subject || meta.__x_subject || meta.name));
          }).slice(0, 120);
          await Promise.all(groupChats.map(async function (chat) {
            try {
              var metadata = GroupMetadataCollection && GroupMetadataCollection.find
                ? await GroupMetadataCollection.find(chat.id)
                : (GroupMetadataCollection && GroupMetadataCollection.get ? GroupMetadataCollection.get(chat.id) : null);
              if (metadata) chat.groupMetadata = metadata;
            } catch (e) {}
          }));
        } catch (e) {}
        var allChatModels = (chats || []).slice();
        var seenIds = Object.create(null);
        allChatModels.forEach(function (chat) { var id = serialized(chat && chat.id); if (id) seenIds[id] = true; });
        try {
          var NewsletterCollection = window.require('WAWebCollections').WAWebNewsletterCollection;
          var newsletterModels = NewsletterCollection && typeof NewsletterCollection.getModelsArray === 'function' ? NewsletterCollection.getModelsArray() : [];
          (newsletterModels || []).forEach(function (newsletter) {
            var id = serialized(newsletter && newsletter.id);
            if (!id || seenIds[id]) return;
            var title = newsletterTitle(id) || resolveChatTitle(newsletter, id);
            if (!title) return;
            seenIds[id] = true;
            allChatModels.push({
              id: newsletter.id || id,
              name: title,
              isGroup: false,
              isChannel: true,
              unreadCount: newsletter.unreadCount || newsletter.__x_unreadCount || 0,
              t: newsletter.t || newsletter.__x_timestamp || 0,
              lastMessage: {},
              __newsletter: true
            });
          });
        } catch (e) {}
        var compact = allChatModels.slice(0, 420).map(function (chat) {
          var last = chat.lastMessage || {};
          var chatId = serialized(chat.id);
          if (!chatId || chatId === 'status@broadcast') return null;
          var isGroupChat = chatId.endsWith('@g.us');
          var isChannelChat = chatId.endsWith('@newsletter');
          var displayName = resolveChatTitle(chat, chatId);
          if (!displayName) return null;
          var lastBody = last.body || '';
          var lastLabel = '';
          if (isEncodedImage(lastBody)) lastLabel = 'Photo attachment';
          else if (lastBody) lastLabel = String(lastBody).slice(0, 200);
          else if (last.type && MEDIA_LABELS[last.type]) lastLabel = MEDIA_LABELS[last.type];
          return {
            id: chatId,
            name: displayName,
            isGroup: isGroupChat,
            isChannel: isChannelChat,
            type: isChannelChat ? 'channel' : (isGroupChat ? 'group' : 'personal'),
            unread: chat.unreadCount || chat.__x_unreadCount || 0,
            timestamp: chat.t || chat.__x_timestamp || last.timestamp || last.t || 0,
            lastMessage: lastLabel,
            lastType: isEncodedImage(lastBody) ? 'image' : (last.type || 'chat')
          };
        }).filter(function (chat) { return chat && chat.id; });
        emit('onChats', { requestId: requestId, chats: compact });
        compact.slice(0, 120).forEach(function (chat) { subscribePresence(chat.id); });
        // Fetch across the full synced chat set; the helper already throttles requests in small batches.
        fetchChatAvatars(allChatModels);
      } catch (error) {
        emit('onError', { requestId: requestId, operation: 'syncChats', error: String(error) });
      }
    };

    window.__clawLinkFetchMessages = async function (chatId, requestId) {
      try {
        subscribePresence(chatId);
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (!chat || !chat.msgs) throw new Error('Chat history is not available yet');
        var models = chat.msgs.getModelsArray().slice(); // Export every message WhatsApp has already loaded for this chat.
        models.forEach(attachAck);
        var messages = models.map(function (msg) {
          try {
            var out = model(msg);
            if (msg && msg.ack != null) out.ack = Number(msg.ack);
            return out;
          } catch (e) { return null; }
        }).filter(Boolean);
        emit('onMessages', { requestId: requestId, chatId: chatId, messages: messages });
        if (chatId && chatId.indexOf('@g.us') !== -1) {
          var participantIds = messages.filter(function (entry) {
            return entry && entry.senderId && !entry.fromMe;
          }).map(function (entry) { return entry.senderId; });
          enqueueSenderAvatars(participantIds, 40);
        }
        queueMessageMedia(models, 48);
      } catch (error) {
        emit('onError', { requestId: requestId, operation: 'messages', chatId: chatId, error: String(error) });
      }
    };

    window.__waOpenChat = async function (chatId) {
      try {
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (chat && typeof chat.open === 'function') {
          await chat.open();
          emit('onChatOpened', { chatId: chatId, opened: true });
          return true;
        }
      } catch (error) { log('open chat: ' + error); }
      emit('onChatOpened', { chatId: chatId, opened: false });
      return false;
    };

    window.__clawLinkHealth = function () {
      var socketState = '';
      try {
        var socket = window.require('WAWebSocketModel').Socket;
        socketState = String(socket && socket.state || '');
      } catch (e) {}
      return {
        version: VERSION,
        messagesHooked: msgHooked,
        stateHooked: stateHooked,
        socketState: socketState,
        lastActivityAt: Number(window.__clawLinkLastSocketEventAt || 0),
        ready: Boolean(window.WWebJS && window.WWebJS.sendMessage)
      };
    };
  }

  var stateHooked = false;
  function hookState() {
    try {
      var socket = window.require('WAWebSocketModel').Socket;
      if (!socket || typeof socket.on !== 'function') return;
      if (stateHooked && window.__clawLinkSocketRef === socket) return;
      if (window.__clawLinkSocketRef && typeof window.__clawLinkSocketRef.off === 'function' && window.__clawLinkStateListener) {
        try { window.__clawLinkSocketRef.off('change:state', window.__clawLinkStateListener); } catch (e) {}
      }
      var listener = function (_socket, state) {
        window.__clawLinkLastSocketEventAt = Date.now();
        emit('onState', { state: state });
      };
      window.__clawLinkSocketRef = socket;
      window.__clawLinkStateListener = listener;
      window.__clawLinkLastSocketEventAt = Date.now();
      socket.on('change:state', listener);
      emit('onState', { state: socket.state });
      stateHooked = true;
    } catch (e) {}
  }

  function push(msg) {
    try {
      attachAck(msg);
      var outgoing = model(msg);
      emit('onMessage', outgoing);
      if (outgoing && outgoing.isGroup && outgoing.senderId && !outgoing.fromMe) {
        enqueueSenderAvatars([outgoing.senderId], 1);
      }
      if (MEDIA_TYPES[outgoing && outgoing.type]) queueMessageMedia([msg], 1);
    } catch (error) {
      log('message model: ' + error);
    }
  }

  var msgHooked = false;
  function hookMessages() {
    if (msgHooked) return;
    var messages = window.require('WAWebCollections').Msg;
    if (!messages || typeof messages.on !== 'function') return;
    messages.on('add', function (msg) {
      try {
        window.__clawLinkLastSocketEventAt = Date.now();
        if (!msg) return;
        attachAck(msg);
        if (!msg.isNewMsg) return;
        if (msg.type === 'ciphertext') {
          msg.once('change:type', function (decrypted) {
            if (decrypted && decrypted.type !== 'revoked') push(decrypted);
          });
          return;
        }
        if (msg.type !== 'revoked') push(msg);
      } catch (error) { log('message hook: ' + error); }
    });
    msgHooked = true;
  }

  if (!window.__clawLinkNetworkHooks) {
    window.__clawLinkNetworkHooks = true;
    window.addEventListener('offline', function () { emit('onState', { state: 'OFFLINE' }); });
    window.addEventListener('online', function () { emit('onState', { state: 'CONNECTING' }); });
  }

  async function main() {
    log('ClawLink adapter v' + VERSION + ' waiting for WhatsApp');
    for (;;) {
      try {
        if (typeof window.require !== 'function') { await sleep(750); continue; }
        var collections = null;
        try { collections = window.require('WAWebCollections'); } catch (e) {}
        if (!collections || !collections.Msg) { await sleep(1000); continue; }
        if (typeof window.WWebJS === 'undefined' && typeof window.__loadWWebUtils === 'function') {
          try { window.__loadWWebUtils(); } catch (error) { log('helper load: ' + error); }
        }
        if (typeof window.WWebJS === 'undefined') { await sleep(1000); continue; }
        defineHelpers();
        hookState();
        hookMessages();
        if (msgHooked) {
          log('ClawLink adapter ready');
          var socketState = '';
          try { socketState = window.require('WAWebSocketModel').Socket.state || ''; } catch (e) {}
          emit('onReady', { version: VERSION, state: socketState });
          return;
        }
      } catch (error) { log('adapter retry: ' + error); }
      await sleep(1000);
    }
  }

  main();
})();
