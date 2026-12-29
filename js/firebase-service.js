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

  // Login mode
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

export async function fetchComments() {
  const q = query(collection(db, "comments"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function postComment({ userId, username, pieceName, text }) {
  const status = await checkUserBanStatus(userId);
  if (status.banned) {
    throw new Error("Your account has been suspended and cannot post comments.");
  }
  const cleanText = text.trim();
  if (!cleanText) throw new Error("Please write a comment before posting.");

  const docRef = await addDoc(collection(db, "comments"), {
    userId,
    username,
    pieceName: pieceName || "General Collection",
    text: cleanText,
    createdAt: serverTimestamp()
  });
  return docRef.id;
}

export async function deleteCommentById(commentId) {
  await deleteDoc(doc(db, "comments", commentId));
}

export async function sendDiscordNotification({ senderName, contactInfo, contactMethod, items, totalUsd, message }) {
  const webhookUrl = await decryptWebhookUrl();

  const itemsText = items.length
    ? items
        .map(
          (item) =>
            `• **${item.name}** × ${item.qty} — *${item.materialName}* ($${item.unitPrice * item.qty})`
        )
        .join("\n")
    : "No specific pieces selected (General Atelier Enquiry)";

  const payload = {
    username: "Niparta Bali Atelier",
    embeds: [
      {
        title: "✨ New Jewelry Enquiry & Custom Request",
        color: 12096338, // Warm earthy gold #B89352
        fields: [
          { name: "Client Name", value: senderName || "Guest", inline: true },
          { name: "Contact Method", value: contactMethod || "WhatsApp / Direct", inline: true },
          { name: "Contact Info", value: contactInfo || "Not provided", inline: false },
          { name: "Selected Pieces & Custom Materials", value: itemsText.slice(0, 1024), inline: false },
          { name: "Estimated Total", value: `$${totalUsd} USD`, inline: true },
          { name: "Client Message", value: (message || "—").slice(0, 1024), inline: false }
        ],
        footer: { text: "Niparta Bali Jewelry • Static Showcase" },
        timestamp: new Date().toISOString()
      }
    ]
  };

  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload)
  });

  if (!res.ok) {
    throw new Error(`Discord delivery returned status ${res.status}`);
  }
}

export async function submitEnquiry(enquiry) {
  if (enquiry.userId) {
    const status = await checkUserBanStatus(enquiry.userId);
    if (status.banned) {
      throw new Error("Your account has been suspended and cannot send enquiries.");
    }
  }

  // Send to encrypted Discord webhook
  await sendDiscordNotification(enquiry);

  // Also log to Firestore for the admin panel
  try {
    await addDoc(collection(db, "enquiries"), {
      senderName: enquiry.senderName,
      userId: enquiry.userId || null,
      contactMethod: enquiry.contactMethod,
      contactInfo: enquiry.contactInfo,
      items: enquiry.items,
      totalUsd: enquiry.totalUsd,
      message: enquiry.message,
      createdAt: serverTimestamp()
    });
  } catch (err) {
    // Non-fatal if Firestore rules aren't enabled yet; Discord already received it
    console.warn("Firestore enquiry log skipped:", err);
  }
}

export async function fetchAllUsers() {
  const snap = await getDocs(collection(db, "users"));
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}

export async function setUserBanned(userId, banned) {
  await updateDoc(doc(db, "users", userId), { banned: Boolean(banned) });
}

export async function fetchAllEnquiries() {
  const q = query(collection(db, "enquiries"), orderBy("createdAt", "desc"));
  const snap = await getDocs(q);
  return snap.docs.map((d) => ({ id: d.id, ...d.data() }));
}
