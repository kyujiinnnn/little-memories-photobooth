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
let isTakingPhotos = false;

// ==========================================
// PAGE NAVIGATION
// ==========================================

function openSolo() {
  home.classList.add("hidden");

  soloPage.classList.remove("hidden");
}

function openTogether() {
  home.classList.add("hidden");

  togetherPage.classList.remove("hidden");
}

function goHome() {
  stopCamera();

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
// START PHOTOBOOTH
// ==========================================

async function startPhotobooth() {
  if (isTakingPhotos) return;

  if (!cameraStream) {
    alert("Please turn on your camera first!");

    return;
  }

  isTakingPhotos = true;

  capturedPhotos = [];

  const video = document.getElementById("soloVideo");

  const countdown = document.getElementById("countdown");

  const results = document.getElementById("photoResults");

  const preview = document.getElementById("photoPreview");

  results.classList.add("hidden");

  preview.innerHTML = "";

  try {
    for (let i = 0; i < 4; i++) {
      for (let number = 3; number >= 1; number--) {
        countdown.textContent = number;

        await sleep(1000);
      }

      countdown.textContent = "♡";

      const canvas = document.createElement("canvas");

      canvas.width = video.videoWidth;

      canvas.height = video.videoHeight;

      const context = canvas.getContext("2d");

      context.translate(canvas.width, 0);

      context.scale(-1, 1);

      context.drawImage(video, 0, 0);

      const photo = canvas.toDataURL("image/png");

      capturedPhotos.push(photo);

      const img = document.createElement("img");

      img.src = photo;

      img.alt = `Photo ${i + 1}`;

      preview.appendChild(img);

      await sleep(500);
    }

    countdown.textContent = "";

    results.classList.remove("hidden");

    results.scrollIntoView({
      behavior: "smooth",
    });
  } catch (error) {
    console.error("Photobooth error:", error);
  } finally {
    isTakingPhotos = false;
  }
}

// ==========================================
// RETAKE PHOTOS
// ==========================================

function retakePhotos() {
  if (isTakingPhotos) return;

  capturedPhotos = [];

  document.getElementById("photoPreview").innerHTML = "";

  document.getElementById("photoResults").classList.add("hidden");

  startPhotobooth();
}

// ==========================================
// DOWNLOAD PHOTO STRIP
// ==========================================

async function downloadStrip() {
  if (capturedPhotos.length !== 4) return;

  const canvas = document.getElementById("photoCanvas");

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

  const images = capturedPhotos.map((src) => {
    return new Promise((resolve, reject) => {
      const img = new Image();

      img.onload = () => resolve(img);

      img.onerror = reject;

      img.src = src;
    });
  });

  try {
    const loadedImages = await Promise.all(images);

    loadedImages.forEach((img, index) => {
      const y = 130 + index * 450;

      context.drawImage(img, 30, y, 540, 405);
    });

    context.fillStyle = "#754b50";

    context.font = "20px Georgia";

    context.fillText(
      "♡ Thank you for making memories ♡",
      width / 2,
      height - 25,
    );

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

function createPeerConnection() {
  const connection = new RTCPeerConnection(rtcConfiguration);

  peerConnection = connection;

  togetherStream.getTracks().forEach((track) => {
    connection.addTrack(track, togetherStream);
  });

  connection.ontrack = (event) => {
    console.log("Remote video track received.");

    const remoteVideo = document.getElementById("remoteVideo");

    if (event.streams.length > 0) {
      remoteVideo.srcObject = event.streams[0];
    }
  };

  connection.onconnectionstatechange = () => {
    if (connection !== peerConnection) return;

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

    const connection = createPeerConnection();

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

    peerConnection.onconnectionstatechange = null;

    peerConnection.close();

    peerConnection = null;
  }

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
    localVideo.srcObject = null;
  }

  if (remoteVideo) {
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

  retakePhotos,

  downloadStrip,

  createRoom,

  joinRoom,

  stopTogether,
});

console.log("Little Memories script loaded!");
