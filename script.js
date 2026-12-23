import { saveStrip } from "./gallery-store.js";
import {
  configureSoloStudio, refreshSoloStudio, resetSoloSet, setSoloStatus,
  startPhotobooth, stopSet, finishSet, retakePhotos
} from "./solo-studio.js";

import { initializeApp } from "https://www.gstatic.com/firebasejs/12.6.0/firebase-app.js";

import {
  getFirestore,
  doc,
  runTransaction,
  getDoc,
  updateDoc,
  collection,
  addDoc,
  onSnapshot,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-firestore.js";

import {
  getAuth,
  signInAnonymously,
} from "https://www.gstatic.com/firebasejs/12.6.0/firebase-auth.js";

// ==========================================
// FIREBASE CONFIGURATION
// ==========================================

const firebaseConfig = {
  apiKey: "AIzaSyDAYZyuuWCQMuwIczoj7_2P9-g50_aYh2Y",
  authDomain: "little-memories-photobooth.firebaseapp.com",
  projectId: "little-memories-photobooth",
  storageBucket: "little-memories-photobooth.firebasestorage.app",
  messagingSenderId: "768021071582",
  appId: "1:768021071582:web:933afdcd07f8e9aab9644f",
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);

// FIX: Connect to the default Firestore database
const db = getFirestore(app, "default");

// Initialize Firebase Authentication
const auth = getAuth(app);

console.log("Firebase initialized successfully!");

// ==========================================
// FIREBASE AUTHENTICATION
// ==========================================

let currentUser = null;
let authReady = null;

async function ensureRoomAuth() {
  if (currentUser && auth.currentUser) {
    return currentUser;
  }

  if (!authReady) {
    authReady = signInAnonymously(auth)
      .then((result) => {
        currentUser = result.user;

        console.log("Anonymous authentication successful:", currentUser.uid);

        return currentUser;
      })
      .catch((error) => {
        authReady = null;

        console.error("Firebase authentication failed:", error);

        throw error;
      });
  }

  return authReady;
}

// ==========================================
// PAGE ELEMENTS
// ==========================================

const home = document.getElementById("home");
const soloPage = document.getElementById("soloPage");
const togetherPage = document.getElementById("togetherPage");

let cameraStream = null;
let capturedPhotos = [];
let savedPhotoSet = null;
let savingPhotoSet = null;
configureSoloStudio({
  getStream: () => cameraStream,
  onReset: () => { capturedPhotos = []; },
  onFinish: photos => {
    capturedPhotos = photos;
    void saveCurrentStrip();
  },
  buildStrip: buildPhotoStrip
});

// ==========================================
// PAGE NAVIGATION
// ==========================================

function openSolo() {
  resetSoloSet();
  home.classList.add("hidden");

  soloPage.classList.remove("hidden");
}

function openTogether() {
  home.classList.add("hidden");

  togetherPage.classList.remove("hidden");
}

function goHome() {
  stopCamera();
  resetSoloSet();

  stopTogether();

  soloPage.classList.add("hidden");

  togetherPage.classList.add("hidden");

  home.classList.remove("hidden");
}

// ==========================================
// SOLO BOOTH - CAMERA
// ==========================================

async function startCamera() {
  const video = document.getElementById("soloVideo");

  const message = document.getElementById("cameraMessage");

  try {
    if (cameraStream) return;

    cameraStream = await navigator.mediaDevices.getUserMedia({
      video: {
        facingMode: "user",
      },
      audio: false,
    });

    video.srcObject = cameraStream;

    await video.play();
    refreshSoloStudio();
    setSoloStatus("Camera is ready. Start your set.");

    message.style.display = "none";

    console.log("Solo camera started.");
  } catch (error) {
    message.style.display = "block";

    message.textContent = "Camera access denied or unavailable.";

    console.error("Camera error:", error);
  }
}

// ==========================================
// STOP SOLO CAMERA
// ==========================================

function stopCamera() {
  stopSet();
  if (cameraStream) {
    cameraStream.getTracks().forEach((track) => {
      track.stop();
    });

    cameraStream = null;
  }

  const video = document.getElementById("soloVideo");

  if (video) {
    video.srcObject = null;
  }

  const message = document.getElementById("cameraMessage");

  if (message) {
    message.style.display = "block";

    message.textContent = "Turn on your camera to begin.";
  }
  refreshSoloStudio();
  setSoloStatus("Camera is off.");
}

// ==========================================
// HELPER FUNCTION
// ==========================================

function sleep(ms) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

// ==========================================
// DOWNLOAD PHOTO STRIP
// ==========================================

async function buildPhotoStrip(photos) {
  if (photos.length !== 4) throw new Error("Four photos are needed.");
  const canvas = document.createElement("canvas");
  const context = canvas.getContext("2d");
  const width = 600;
  const height = 4 * 450 + 180;
  canvas.width = width;
  canvas.height = height;

  context.fillStyle = "#fff8f5";
  context.fillRect(0, 0, width, height);
  context.fillStyle = "#754b50";
  context.textAlign = "center";
  context.font = "bold 36px Georgia";
  context.fillText("LITTLE MEMORIES ♡", width / 2, 55);
  context.font = "20px Arial";
  context.fillText("A little moment to remember", width / 2, 95);

  const images = await Promise.all(photos.map(src => new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("Could not load a photo."));
    image.src = src;
  })));
  images.forEach((image, index) => context.drawImage(image, 30, 130 + index * 450, 540, 405));
  context.fillStyle = "#754b50";
  context.font = "20px Georgia";
  context.fillText("♡ Thank you for making memories ♡", width / 2, height - 25);
  return canvas;
}

function canvasToPng(canvas) {
  return new Promise((resolve, reject) => {
    canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error("Could not create the strip.")), "image/png");
  });
}

async function saveCurrentStrip() {
  const photos = capturedPhotos;
  const message = document.getElementById("gallerySaveMessage");
  if (photos.length !== 4 || savedPhotoSet === photos || savingPhotoSet === photos) return;
  savingPhotoSet = photos;
  if (message) message.textContent = "Saving to your local gallery…";
  try {
    const canvas = await buildPhotoStrip(photos);
    await saveStrip(await canvasToPng(canvas));
    if (capturedPhotos === photos) {
      savedPhotoSet = photos;
      if (message) message.textContent = "Saved to this browser's gallery.";
    }
  } catch (error) {
    if (capturedPhotos === photos && message) {
      message.textContent = error.message === "GALLERY_FULL"
        ? "Your 15 slots are full. Delete a strip in Gallery, then try Save again."
        : "Could not save locally. You can still download your strip.";
    }
  } finally {
    if (savingPhotoSet === photos) savingPhotoSet = null;
  }
}

async function downloadStrip() {
  if (capturedPhotos.length !== 4) return;
  try {
    const canvas = await buildPhotoStrip(capturedPhotos);
    const link = document.createElement("a");
    link.download = "little-memories-photostrip.png";
    link.href = canvas.toDataURL("image/png");
    link.click();
  } catch (error) {
    console.error("Download error:", error);
  }
}

// ==========================================
// TOGETHER BOOTH - WEBRTC
// ==========================================

let peerConnection = null;

let togetherStream = null;
let viewChannel = null;
const photoChunks = new Map();

function sendBoothSession(event) {
  const detail = event.detail;
  detail.ok = false;
  if (viewChannel?.readyState !== "open") return;
  try {
    const message = detail.message;
    if (message.type === "photo") {
      const size = 12000;
      const total = Math.ceil(message.image.length / size);
      viewChannel.send("session:" + JSON.stringify({
        type: "photo-start", id: message.id, index: message.index, total
      }));
      for (let part = 0; part < total; part++) {
        viewChannel.send("session:" + JSON.stringify({
          type: "photo-part", id: message.id, index: message.index, part,
          data: message.image.slice(part * size, (part + 1) * size)
        }));
      }
    } else {
      viewChannel.send("session:" + JSON.stringify(message));
    }
    detail.ok = true;
  } catch {
    window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "waiting" }));
  }
}
window.addEventListener("together-session-send", sendBoothSession);

function receiveBoothSession(data) {
  let message;
  try { message = JSON.parse(data); } catch { return; }
  if (!message || typeof message.id !== "string") return;
  if (message.type === "photo-start") {
    if (!Number.isInteger(message.index) || message.index < 0 || message.index > 3 ||
        !Number.isInteger(message.total) || message.total < 1 || message.total > 256) return;
    photoChunks.set(message.id + ":" + message.index, {
      parts: Array(message.total).fill(null), received: 0
    });
  } else if (message.type === "photo-part") {
    const key = message.id + ":" + message.index;
    const entry = photoChunks.get(key);
    if (!entry || !Number.isInteger(message.part) || message.part < 0 ||
        message.part >= entry.parts.length || typeof message.data !== "string" ||
        message.data.length > 12000 || entry.parts[message.part] !== null) return;
    entry.parts[message.part] = message.data;
    if (++entry.received === entry.parts.length) {
      photoChunks.delete(key);
      window.dispatchEvent(new CustomEvent("together-session-message", { detail: {
        type: "photo", id: message.id, index: message.index, image: entry.parts.join("")
      } }));
    }
  } else if (["start", "round", "end", "stop"].includes(message.type)) {
    window.dispatchEvent(new CustomEvent("together-session-message", { detail: message }));
  }
}

function sendMirrorView() {
  if (viewChannel?.readyState !== "open") return;
  const mirrored = document.getElementById("togetherMirror").getAttribute("aria-pressed") === "true";
  try {
    viewChannel.send(mirrored ? "mirror:1" : "mirror:0");
  } catch {
    window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "waiting" }));
  }
}

function useViewChannel(channel) {
  if (channel.label !== "booth-view") return;
  viewChannel = channel;
  const onOpen = () => {
    if (channel !== viewChannel) return;
    window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "connecting" }));
    sendMirrorView();
  };
  channel.onopen = onOpen;
  channel.onmessage = event => {
    if (channel !== viewChannel) return;
    if (typeof event.data === "string" && event.data.startsWith("session:")) {
      receiveBoothSession(event.data.slice(8));
      return;
    }
    if (event.data === "mirror:1" || event.data === "mirror:0") {
      window.dispatchEvent(new CustomEvent("together-remote-mirror", {
        detail: event.data === "mirror:1"
      }));
      window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "synced" }));
    }
  };
  channel.onclose = () => {
    if (channel !== viewChannel) return;
    viewChannel = null;
    photoChunks.clear();
    window.dispatchEvent(new CustomEvent("together-remote-mirror", { detail: false }));
    window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "waiting" }));
  };
  if (channel.readyState === "open") onOpen();
}

window.addEventListener("together-mirror-change", sendMirrorView);

let microphoneStream = null;
let microphoneRequest = 0;
let microphoneBusy = false;

function audioTransceiver() {
  return peerConnection?.getTransceivers().find(item =>
    item.receiver.track.kind === "audio" && item.mid !== null &&
    ["sendrecv", "sendonly"].includes(item.currentDirection)
  );
}

function refreshVoiceControls() {
  const button = document.getElementById("voiceToggle");
  const status = document.getElementById("voiceStatus");
  const connected = peerConnection?.connectionState === "connected";
  button.disabled = !connected || !audioTransceiver() || microphoneBusy;
  button.textContent = microphoneStream ? "🔇 Mute mic" : "🎙️ Turn on mic";
  button.setAttribute("aria-pressed", String(Boolean(microphoneStream)));
  status.textContent = microphoneBusy ? "Waiting for microphone permission…" :
    !connected ? "Connect to your friend to use voice chat." :
    !audioTransceiver() ? "Voice chat requires both users to open the updated booth." :
    microphoneStream ? "Microphone on" : "Microphone muted";
}

async function toggleMicrophone() {
  const connection = peerConnection;
  const transceiver = audioTransceiver();
  if (!connection || !transceiver || microphoneBusy) return;
  const request = ++microphoneRequest;
  microphoneBusy = true;
  refreshVoiceControls();
  let acquired = null;
  try {
    if (microphoneStream) {
      const current = microphoneStream;
      await transceiver.sender.replaceTrack(null);
      current.getTracks().forEach(track => track.stop());
      if (microphoneStream === current) microphoneStream = null;
    } else {
      acquired = await navigator.mediaDevices.getUserMedia({ audio: true, video: false });
      if (request !== microphoneRequest || connection !== peerConnection) return;
      await transceiver.sender.replaceTrack(acquired.getAudioTracks()[0]);
      if (request !== microphoneRequest || connection !== peerConnection) return;
      microphoneStream = acquired;
      acquired = null;
    }
  } catch {
    if (request === microphoneRequest) {
      document.getElementById("voiceStatus").textContent = "Could not access the microphone. Check your browser permission.";
    }
  } finally {
    acquired?.getTracks().forEach(track => track.stop());
    if (request === microphoneRequest) {
      microphoneBusy = false;
      const status = document.getElementById("voiceStatus");
      if (!status.textContent.startsWith("Could not")) refreshVoiceControls();
      else document.getElementById("voiceToggle").disabled = !audioTransceiver();
    }
  }
}

function resetVoice() {
  microphoneRequest++;
  microphoneBusy = false;
  microphoneStream?.getTracks().forEach(track => track.stop());
  microphoneStream = null;
  const audio = document.getElementById("friendAudio");
  audio.pause();
  audio.srcObject = null;
  document.getElementById("voicePlay").classList.add("hidden");
  refreshVoiceControls();
}

document.getElementById("voiceToggle").addEventListener("click", () => void toggleMicrophone());
document.getElementById("voicePlay").addEventListener("click", async () => {
  const audio = document.getElementById("friendAudio");
  try {
    await audio.play();
    document.getElementById("voicePlay").classList.add("hidden");
  } catch {
    document.getElementById("voiceStatus").textContent = "Could not play your friend’s audio.";
  }
});

let activeRoomCode = null;

let unsubscribeListeners = [];

let pendingCandidates = [];

let remoteDescriptionPending = false;

// ==========================================
// WEBRTC CONFIGURATION
// ==========================================

const rtcConfiguration = {
  iceServers: [
    {
      urls: "stun:stun.l.google.com:19302",
    },

    {
      urls: "stun:stun1.l.google.com:19302",
    },
  ],
};

// ==========================================
// ROOM MESSAGE
// ==========================================

function showRoomMessage(message) {
  const element = document.getElementById("roomMessage");

  if (element) {
    element.textContent = message;
  }

  console.log("Room status:", message);
}

// ==========================================
// GENERATE ROOM CODE
// ==========================================

function generateRoomCode() {
  const characters = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  let code = "";

  const randomValues = new Uint32Array(6);

  crypto.getRandomValues(randomValues);

  for (let i = 0; i < 6; i++) {
    code += characters.charAt(randomValues[i] % characters.length);
  }

  return code;
}

// ==========================================
// START TOGETHER CAMERA
// ==========================================

async function startTogetherCamera() {
  togetherStream = await navigator.mediaDevices.getUserMedia({
    video: {
      facingMode: "user",
    },

    audio: false,
  });

  const video = document.getElementById("localVideo");

  video.srcObject = togetherStream;

  await video.play();

  console.log("Together camera started.");
}

// ==========================================
// CREATE PEER CONNECTION
// ==========================================

function createPeerConnection(offerAudio = false) {
  const connection = new RTCPeerConnection(rtcConfiguration);

  peerConnection = connection;

  togetherStream.getTracks().forEach((track) => {
    connection.addTrack(track, togetherStream);
  });
  if (offerAudio) connection.addTransceiver("audio", { direction: "sendrecv" });
  if (offerAudio) useViewChannel(connection.createDataChannel("booth-view"));
  connection.ondatachannel = event => {
    if (connection === peerConnection) useViewChannel(event.channel);
  };

  connection.ontrack = (event) => {
    if (event.track.kind === "audio") {
      const audio = document.getElementById("friendAudio");
      audio.srcObject = new MediaStream([event.track]);
      const playButton = document.getElementById("voicePlay");
      const playAudio = () => {
        audio.play().then(() => playButton.classList.add("hidden"))
          .catch(() => playButton.classList.remove("hidden"));
      };
      event.track.addEventListener("unmute", playAudio);
      if (!event.track.muted) playAudio();
      return;
    }

    const remoteVideo = document.getElementById("remoteVideo");

    if (event.streams.length > 0) {
      remoteVideo.srcObject = event.streams[0];
    }
  };

  connection.onconnectionstatechange = () => {
    if (connection !== peerConnection) return;
    refreshVoiceControls();

    const state = connection.connectionState;

    console.log("WebRTC connection state:", state);

    if (state === "connected") {
      showRoomMessage("💕 Connected! You're together in the booth!");
    } else if (state === "connecting") {
      showRoomMessage("Connecting to your friend...");
    } else if (state === "failed") {
      showRoomMessage("Connection failed. Check your network and try again.");
    } else if (state === "disconnected") {
      showRoomMessage("Your connection was interrupted.");
    }
  };

  return connection;
}

// ==========================================
// WATCH ICE CANDIDATES
// ==========================================

function watchCandidates(roomRef, collectionName) {
  const connection = peerConnection;

  const candidateCollection = collection(roomRef, collectionName);

  const unsubscribe = onSnapshot(
    candidateCollection,

    (snapshot) => {
      snapshot.docChanges().forEach(async (change) => {
        if (change.type !== "added") return;

        if (connection !== peerConnection) return;

        try {
          const candidate = new RTCIceCandidate(change.doc.data());

          if (connection.remoteDescription) {
            await connection.addIceCandidate(candidate);
          } else {
            pendingCandidates.push(candidate);
          }
        } catch (error) {
          console.error("ICE candidate error:", error);
        }
      });
    },

    (error) => {
      console.error("Firestore candidate listener error:", error);

      showRoomMessage("Unable to receive connection updates: " + error.message);
    },
  );

  unsubscribeListeners.push(unsubscribe);
}

// ==========================================
// APPLY PENDING ICE CANDIDATES
// ==========================================

async function applyPendingCandidates() {
  const candidates = pendingCandidates.splice(0);

  for (const candidate of candidates) {
    if (peerConnection && peerConnection.remoteDescription) {
      try {
        await peerConnection.addIceCandidate(candidate);
      } catch (error) {
        console.error("Pending candidate error:", error);
      }
    }
  }
}

// ==========================================
// CREATE ROOM
// ==========================================

async function createRoom() {
  try {
    // Authenticate before using Firestore
    await ensureRoomAuth();

    // Close previous connection
    await stopTogether();

    showRoomMessage("Preparing your room and camera...");

    await startTogetherCamera();

    const connection = createPeerConnection(true);

    let roomCode = null;

    let roomRef = null;

    // Generate a unique room code
    for (let attempt = 0; attempt < 8; attempt++) {
      const candidateCode = generateRoomCode();

      const candidateRef = doc(db, "rooms", candidateCode);

      const reserved = await runTransaction(
        db,

        async (transaction) => {
          const existing = await transaction.get(candidateRef);

          if (existing.exists()) {
            return false;
          }

          transaction.set(candidateRef, {
            hostId: currentUser.uid,

            guestId: null,

            status: "waiting",

            createdAt: new Date().toISOString(),
          });

          return true;
        },
      );

      if (reserved) {
        roomCode = candidateCode;

        roomRef = candidateRef;

        break;
      }
    }

    if (!roomRef) {
      throw new Error("Could not create a room. Please try again.");
    }

    activeRoomCode = roomCode;

    document.getElementById("displayRoomCode").textContent =
      `Your Room Code: ${roomCode}`;

    document.getElementById("roomCode").value = roomCode;

    console.log("Room created:", roomCode);

    // Save host ICE candidates
    connection.onicecandidate = async (event) => {
      if (!event.candidate) return;

      try {
        await addDoc(
          collection(roomRef, "hostCandidates"),

          event.candidate.toJSON(),
        );
      } catch (error) {
        console.error("Failed to save host candidate:", error);

        showRoomMessage("Unable to send connection updates: " + error.message);
      }
    };

    // Create WebRTC offer
    const offer = await connection.createOffer();

    await connection.setLocalDescription(offer);

    await updateDoc(roomRef, {
      offer: {
        type: offer.type,

        sdp: offer.sdp,
      },
    });

    // Listen for guest ICE candidates
    watchCandidates(roomRef, "guestCandidates");

    // Listen for guest answer
    const unsubscribeAnswer = onSnapshot(
      roomRef,

      async (snapshot) => {
        if (connection !== peerConnection) return;

        const data = snapshot.data();

        if (
          data?.answer &&
          !connection.currentRemoteDescription &&
          !remoteDescriptionPending
        ) {
          remoteDescriptionPending = true;

          try {
            await connection.setRemoteDescription(
              new RTCSessionDescription(data.answer),
            );

            await applyPendingCandidates();
          } catch (error) {
            console.error("Answer error:", error);
          } finally {
            remoteDescriptionPending = false;
          }
        }
      },

      (error) => {
        console.error("Room listener error:", error);

        showRoomMessage("Unable to receive room updates: " + error.message);
      },
    );

    unsubscribeListeners.push(unsubscribeAnswer);

    showRoomMessage(
      "Room created! Share your 6-character code with your friend.",
    );
  } catch (error) {
    console.error("Create room error:", error);

    await stopTogether();

    showRoomMessage("Unable to create room: " + error.message);
  }
}

// ==========================================
// JOIN ROOM
// ==========================================

async function joinRoom() {
  try {
    await ensureRoomAuth();

    const code = document.getElementById("roomCode").value.trim().toUpperCase();

    if (!code) {
      showRoomMessage("Please enter a room code first.");

      return;
    }

    if (!/^[A-HJ-NP-Z2-9]{6}$/.test(code)) {
      showRoomMessage("Please enter a valid 6-character room code.");

      return;
    }

    await stopTogether();

    showRoomMessage("Joining room...");

    const roomRef = doc(db, "rooms", code);

    const roomSnapshot = await getDoc(roomRef);

    if (!roomSnapshot.exists()) {
      showRoomMessage("Room not found. Check the room code.");

      return;
    }

    const roomData = roomSnapshot.data();

    if (roomData.hostId === currentUser.uid) {
      showRoomMessage("You cannot join your own room.");

      return;
    }

    if (roomData.guestId) {
      showRoomMessage("This room already has someone in it.");

      return;
    }

    if (!roomData.offer) {
      showRoomMessage("The room is not ready yet. Try again.");

      return;
    }

    await startTogetherCamera();

    const connection = createPeerConnection();

    // Reserve guest position atomically
    await runTransaction(
      db,

      async (transaction) => {
        const latest = await transaction.get(roomRef);

        const room = latest.data();

        if (
          !room ||
          room.guestId ||
          room.hostId === currentUser.uid ||
          !room.offer
        ) {
          throw new Error("This room is no longer available.");
        }

        transaction.update(roomRef, {
          guestId: currentUser.uid,

          status: "connecting",
        });
      },
    );

    activeRoomCode = code;

    console.log("Joined room:", code);

    // Apply host offer
    await connection.setRemoteDescription(
      new RTCSessionDescription(roomData.offer),
    );

    // Allow voice in both directions when the host offered an audio channel.
    const audioChannel = connection.getTransceivers().find(item =>
      item.mid !== null && item.receiver.track.kind === "audio"
    );
    if (audioChannel) audioChannel.direction = "sendrecv";

    await applyPendingCandidates();

    // Save guest ICE candidates
    connection.onicecandidate = async (event) => {
      if (!event.candidate) return;

      try {
        await addDoc(
          collection(roomRef, "guestCandidates"),

          event.candidate.toJSON(),
        );
      } catch (error) {
        console.error("Failed to save guest candidate:", error);

        showRoomMessage("Unable to send connection updates: " + error.message);
      }
    };

    // Listen for host ICE candidates
    watchCandidates(roomRef, "hostCandidates");

    // Create WebRTC answer
    const answer = await connection.createAnswer();

    await connection.setLocalDescription(answer);

    await updateDoc(roomRef, {
      answer: {
        type: answer.type,

        sdp: answer.sdp,
      },
    });

    showRoomMessage("Connecting to your friend... 💕");
  } catch (error) {
    console.error("Join room error:", error);

    await stopTogether();

    showRoomMessage("Unable to join room: " + error.message);
  }
}

// ==========================================
// DISCONNECT TOGETHER BOOTH
// ==========================================

async function stopTogether() {
  // Stop Firestore listeners
  unsubscribeListeners.forEach((unsubscribe) => {
    try {
      unsubscribe();
    } catch (error) {
      console.error("Unsubscribe error:", error);
    }
  });

  unsubscribeListeners = [];

  pendingCandidates = [];

  remoteDescriptionPending = false;

  // Close WebRTC peer connection
  if (peerConnection) {
    peerConnection.onicecandidate = null;

    peerConnection.ontrack = null;
    peerConnection.ondatachannel = null;

    peerConnection.onconnectionstatechange = null;

    peerConnection.close();

    peerConnection = null;
  }

  viewChannel?.close();
  viewChannel = null;
  photoChunks.clear();
  window.dispatchEvent(new CustomEvent("together-remote-mirror", { detail: false }));
  window.dispatchEvent(new CustomEvent("together-view-sync", { detail: "waiting" }));

  resetVoice();

  // Stop camera tracks
  if (togetherStream) {
    togetherStream.getTracks().forEach((track) => {
      track.stop();
    });

    togetherStream = null;
  }

  const localVideo = document.getElementById("localVideo");

  const remoteVideo = document.getElementById("remoteVideo");

  if (localVideo) {
    localVideo.classList.remove("is-live");
    localVideo.srcObject = null;
  }

  if (remoteVideo) {
    remoteVideo.classList.remove("is-live");
    remoteVideo.srcObject = null;
  }

  activeRoomCode = null;

  console.log("Together booth disconnected.");
}

// ==========================================
// MAKE FUNCTIONS AVAILABLE TO HTML
// ==========================================

Object.assign(window, {
  openSolo,

  openTogether,

  goHome,

  startCamera,

  stopCamera,

  startPhotobooth,
  stopSet,
  finishSet,

  retakePhotos,

  downloadStrip,
  saveCurrentStrip,

  createRoom,

  joinRoom,

  stopTogether,
});

console.log("Little Memories script loaded!");
