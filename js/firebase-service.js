import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  setDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  orderBy,
  arrayUnion,
  arrayRemove,
  serverTimestamp
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { firebaseConfig, decryptWebhookUrl } from "./config.js";

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);

export async function sha256(text) {
  const bytes = new TextEncoder().encode(text);
  const hashBuffer = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(hashBuffer))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function normalizeUsername(name) {
  return name.trim().toLowerCase().replace(/[^a-z0-9_.-]/g, "_");
}

export async function loginOrRegisterUser(username, password, mode = "login") {
  const cleanName = username.trim();
  if (!cleanName || cleanName.length < 2) {
    throw new Error("Please enter a name (at least 2 characters).");
  }
  if (!password || password.length < 3) {
    throw new Error("Password must be at least 3 characters.");
  }

  const userId = normalizeUsername(cleanName);
  const userRef = doc(db, "users", userId);
  const snap = await getDoc(userRef);
  const passwordHash = await sha256(password);

  if (mode === "register") {
    if (snap.exists()) {
      throw new Error("That name is already taken. Try signing in instead.");
    }
    const newUser = {
      username: cleanName,
      userId,
      passwordHash,
      banned: false,
      createdAt: serverTimestamp(),
      lastLoginAt: serverTimestamp()
    };
    await setDoc(userRef, newUser);
    return { userId, username: cleanName, banned: false };
  }

  if (!snap.exists()) {
    throw new Error("Account not found. Switch to Create Account to join.");
  }

  const data = snap.data();
  if (data.passwordHash !== passwordHash) {
    throw new Error("Incorrect password. Please try again.");
  }
  if (data.banned) {
    throw new Error("This account has been suspended by an administrator.");
  }

  await updateDoc(userRef, { lastLoginAt: serverTimestamp() });
  return { userId, username: data.username, banned: false };
}

export async function checkUserBanStatus(userId) {
  if (!userId) return { exists: false, banned: false };
  const snap = await getDoc(doc(db, "users", userId));
  if (!snap.exists()) return { exists: false, banned: false };
  const data = snap.data();
  return { exists: true, banned: Boolean(data.banned), username: data.username };
}

// Discord Webhook Logger
async function sendDiscordEmbed({ title, color, fields }) {
  try {
    const webhookUrl = await decryptWebhookUrl();
    const res = await fetch(webhookUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: "Niparta Bali Atelier",
        embeds: [
          {
            title,
            color,
            fields,
            footer: { text: "Niparta Bali Jewelry" },
            timestamp: new Date().toISOString()
          }
        ]
      })
    });
    if (!res.ok) {
      console.warn("Discord webhook returned", res.status);
    }
  } catch (err) {
    console.warn("Discord webhook log failed:", err);
  }
}

// Product Likes
export async function fetchAllProductLikes() {
  const snap = await getDocs(collection(db, "productLikes"));
  const map = {};
  snap.docs.forEach((d) => {
    map[d.id] = d.data().likedBy || [];
  });
  return map;
}

export async function toggleProductLike(productId, userId) {
  const status = await checkUserBanStatus(userId);
  if (status.banned) throw new Error("Your account has been suspended.");

  const ref = doc(db, "productLikes", productId);
  const snap = await getDoc(ref);
  const likedBy = snap.exists() ? snap.data().likedBy || [] : [];
  const alreadyLiked = likedBy.includes(userId);

  if (!snap.exists()) {
    await setDoc(ref, { likedBy: [userId] });
    return { liked: true, count: 1 };
  }

  await updateDoc(ref, {
    likedBy: alreadyLiked ? arrayRemove(userId) : arrayUnion(userId)
  });

  return {
    liked: !alreadyLiked,
    count: alreadyLiked ? Math.max(0, likedBy.length - 1) : likedBy.length + 1
  };
}

// YouTube-style Comments, Reviews & Nested Replies
export async function fetchComments() {
  const q = query(collection(db, "comments"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function postComment({ userId, username, productId, pieceName, rating, text, parentId = null, replyToUser = null }) {
  const status = await checkUserBanStatus(userId);
  if (status.banned) {
    throw new Error("Your account has been suspended and cannot post comments.");
  }
  const cleanText = text.trim();
  if (!cleanText) throw new Error("Please write a comment before posting.");

  const docRef = await addDoc(collection(db, "comments"), {
    userId,
    username,
    productId: productId || "general",
    pieceName: pieceName || "General Collection",
    rating: parentId ? null : (rating || 5),
    text: cleanText,
    parentId: parentId || null,
    replyToUser: replyToUser || null,
    likedBy: [],
    createdAt: serverTimestamp()
  });

  // Log all comments & replies to Discord webhook
  await sendDiscordEmbed({
    title: parentId ? "💬 New Product Reply" : "⭐ New Product Review / Comment",
    color: 1981023, // Deep Bali blue #1E3A5F
    fields: [
      { name: "User", value: username, inline: true },
      { name: "Piece", value: pieceName || "General Collection", inline: true },
      ...(parentId
        ? [{ name: "Replying To", value: replyToUser || "Comment", inline: true }]
        : [{ name: "Rating", value: `${"★".repeat(rating || 5)} (${rating || 5}/5)`, inline: true }]),
      { name: "Message", value: cleanText.slice(0, 1024), inline: false }
    ]
  });

  return docRef.id;
}

export async function toggleCommentLike(commentId, userId) {
  const status = await checkUserBanStatus(userId);
  if (status.banned) throw new Error("Your account has been suspended.");

  const ref = doc(db, "comments", commentId);
  const snap = await getDoc(ref);
  if (!snap.exists()) return;
  const likedBy = snap.data().likedBy || [];
  const alreadyLiked = likedBy.includes(userId);

  await updateDoc(ref, {
    likedBy: alreadyLiked ? arrayRemove(userId) : arrayUnion(userId)
  });
}

export async function deleteCommentById(commentId) {
  await deleteDoc(doc(db, "comments", commentId));
}

// Direct Admin Contact Messages (also logged to Discord & Admin Panel)
export async function submitAdminMessage({ senderName, senderEmail, userId, items, message }) {
  if (userId) {
    const status = await checkUserBanStatus(userId);
    if (status.banned) {
      throw new Error("Your account has been suspended and cannot send messages.");
    }
  }

  const itemsText = items.length
    ? items.map((i) => `• ${i.name} × ${i.qty} (${i.materialName}) — $${i.unitPrice * i.qty}`).join("\n")
    : "None";

  await addDoc(collection(db, "adminMessages"), {
    senderName,
    senderEmail: senderEmail || "Not provided",
    userId: userId || null,
    items,
    message,
    createdAt: serverTimestamp()
  });

  await sendDiscordEmbed({
    title: "📩 Direct Message to Admin",
    color: 12753751, // Brushed gold #C29B57
    fields: [
      { name: "From", value: senderName, inline: true },
      { name: "Email / Reply-To", value: senderEmail || "Not provided", inline: true },
      { name: "Selected Pieces", value: itemsText.slice(0, 1024), inline: false },
      { name: "Message", value: message.slice(0, 1024), inline: false }
    ]
  });
}

// Admin Panel Queries
export async function fetchAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function setUserBanned(userId, banned) {
  await updateDoc(doc(db, "users", userId), { banned: Boolean(banned) });
}

export async function fetchAllAdminMessages() {
  const q = query(collection(db, "adminMessages"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
