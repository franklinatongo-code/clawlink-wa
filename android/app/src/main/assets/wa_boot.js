/* ClawLink's WhatsApp Web adapter. Only runs on https://web.whatsapp.com. */
(function () {
  var VERSION = 6;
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

  function model(msg) {
    var result = window.WWebJS.getMessageModel(msg);
    if (isEncodedImage(result && result.body)) {
      result.body = '';
      result.type = 'image';
      result.mediaDesc = 'Photo attachment';
    }
    try {
      result.chatName = (msg.chat && (msg.chat.formattedTitle || msg.chat.name)) || '';
      result.isGroup = Boolean(msg.chat && msg.chat.groupMetadata);
      var mentions = msg.mentionedJidList || result.mentionedJidList || [];
      var current = '';
      try {
        var factory = window.require('WAWebWidFactory');
        if (typeof factory.getCurrentUserWid === 'function') current = serialized(factory.getCurrentUserWid());
      } catch (e) {}
      result.isMentioned = Boolean(msg.isMentioned === true || mentions.some(function (entry) {
        return serialized(entry) === current && current;
      }));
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
  async function fetchChatAvatars(chats) {
    if (!window.WWebJS || typeof window.WWebJS.getProfilePicThumbToBase64 !== 'function') {
      log('profile picture helper unavailable');
      return;
    }
    var loaded = 0;
    for (var i = 0; i < chats.length; i++) {
      var chat = chats[i];
      var chatId = chat && serialized(chat.id);
      if (!chatId || avatarFetched[chatId]) continue;
      try {
        var thumb = await window.require('WAWebCollections').ProfilePicThumb.find(chat.id);
        var pictureUrl = thumb && (thumb.__x_eurl || thumb.__x_previewEurl);
        if (!pictureUrl && thumb && thumb.__x_previewDirectPath) {
          pictureUrl = 'https://pps.whatsapp.net' + thumb.__x_previewDirectPath;
        }
        if (pictureUrl && /^https:\/\/(?:pps|mmg)\.whatsapp\.net\//.test(pictureUrl)) {
          avatarFetched[chatId] = true;
          loaded++;
          emit('onChatAvatar', { chatId: chatId, avatarData: pictureUrl });
        }
      } catch (error) { log('profile picture lookup failed: ' + error); }
      await sleep(90);
    }
    log('profile pictures loaded: ' + loaded + '/' + chats.length);
  }

  function defineHelpers() {
    window.__waSend = async function (chatId, text, quotedId, requestId) {
      try {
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
        emit('onError', { requestId: requestId, chatId: chatId, error: String(error) });
        return false;
      }
    };

    window.__waSendMedia = async function (chatId, data, mimetype, filename, caption, asVoice, requestId) {
      try {
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (!chat) throw new Error('Chat not found');
        var sent = await window.WWebJS.sendMessage(chat, caption || undefined, {
          media: { data: data, mimetype: mimetype, filename: filename },
          sendAudioAsVoice: Boolean(asVoice),
          waitUntilMsgSent: true,
          sendMediaAsDocument: !asVoice && !/^image\//.test(mimetype) && !/^video\//.test(mimetype)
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
        var compact = (chats || []).slice(0, 250).map(function (chat) {
          var last = chat.lastMessage || {};
          var chatId = serialized(chat.id);
          var contact = chat.contact || {};
          var contactName = contact.formattedName || contact.verifiedName || contact.pushname || contact.notifyName || contact.name || contact.shortName || '';
          // WhatsApp Web sometimes leaves chat.contact empty. Resolve the Wid
          // against the live Contact collection before falling back to an ID.
          if (!contactName) {
            try {
              var Contact = window.require('WAWebCollections').Contact;
              var contactModel = Contact && (Contact.get(chatId) || Contact.get(chat.id));
              if (contactModel) contactName = contactModel.formattedName || contactModel.verifiedName || contactModel.pushname || contactModel.notifyName || contactModel.name || contactModel.shortName || '';
            } catch (e) {}
          }
          var candidates = [chat.formattedTitle, chat.name, contactName];
          var displayName = '';
          for (var n = 0; n < candidates.length; n++) {
            var candidate = String(candidates[n] || '').trim();
            if (candidate && candidate !== chatId && candidate !== chatId.split('@')[0] && candidate !== 'WhatsApp contact' && candidate !== 'WhatsApp group' && !/^\+?\d{7,}$/.test(candidate)) { displayName = candidate; break; }
          }
          if (!displayName) {
            displayName = chatId.indexOf('@g.us') !== -1 ? 'WhatsApp group' : (chatId.indexOf('@s.whatsapp.net') !== -1 && /^\d{7,15}$/.test(chatId.split('@')[0]) ? '+' + chatId.split('@')[0] : 'WhatsApp contact');
          }
          return {
            id: chatId,
            name: displayName,
            isGroup: Boolean(chat.groupMetadata) || serialized(chat.id).endsWith('@g.us'),
            unread: chat.unreadCount || 0,
            timestamp: chat.t || last.timestamp || last.t || 0,
            lastMessage: isEncodedImage(last.body) ? 'Photo attachment' : (last.body || ''),
            lastType: isEncodedImage(last.body) ? 'image' : (last.type || 'chat')
          };
        }).filter(function (chat) { return chat.id && chat.id !== 'status@broadcast'; });
        emit('onChats', { requestId: requestId, chats: compact });
        compact.slice(0, 120).forEach(function (chat) { subscribePresence(chat.id); });
        fetchChatAvatars(chats.slice(0, 120));
      } catch (error) {
        emit('onError', { requestId: requestId, operation: 'syncChats', error: String(error) });
      }
    };

    window.__clawLinkFetchMessages = async function (chatId, requestId) {
      try {
        subscribePresence(chatId);
        var chat = await window.WWebJS.getChat(chatId, { getAsModel: false });
        if (!chat || !chat.msgs) throw new Error('Chat history is not available yet');
        var models = chat.msgs.getModelsArray().slice(-100);
        models.forEach(attachAck);
        var messages = models.map(function (msg) {
          try {
            var out = model(msg);
            if (msg && msg.ack != null) out.ack = Number(msg.ack);
            return out;
          } catch (e) { return null; }
        }).filter(Boolean);
        emit('onMessages', { requestId: requestId, chatId: chatId, messages: messages });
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
      return {
        version: VERSION,
        messagesHooked: msgHooked,
        stateHooked: stateHooked,
        ready: Boolean(window.WWebJS && window.WWebJS.sendMessage)
      };
    };
  }

  var stateHooked = false;
  function hookState() {
    if (stateHooked) return;
    try {
      var socket = window.require('WAWebSocketModel').Socket;
      if (!socket || typeof socket.on !== 'function') return;
      socket.on('change:state', function (_socket, state) { emit('onState', { state: state }); });
      emit('onState', { state: socket.state });
      stateHooked = true;
    } catch (e) {}
  }

  function push(msg) {
    try {
      attachAck(msg);
      emit('onMessage', model(msg));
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
