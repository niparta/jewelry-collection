// Firebase Web App Configuration (Niparta Bali Jewelry)
export const firebaseConfig = {
  apiKey: "AIzaSyBtKHrL91I9xyx2mnSGClbyl-WZquWOy9U",
  authDomain: "niparta-jewelry-bali-638b4.firebaseapp.com",
  projectId: "niparta-jewelry-bali-638b4",
  storageBucket: "niparta-jewelry-bali-638b4.firebasestorage.app",
  messagingSenderId: "508272159593",
  appId: "1:508272159593:web:8e262aaed287170e7debf8",
  measurementId: "G-HLS8YYRSNH"
};

// AES-256-GCM encrypted Discord webhook payload (never stored in plaintext)
const ENCRYPTED_WEBHOOK = {
  salt: "onE5E1/hcAjXiIU7p9eFaw==",
  iv: "J/Jl89FdAGfu/MMs",
  ct: "8Q5A9KnzqneeChkVVjS0yHFr3SxL9U7IKYTQeZfId3DiCO8W0oOwMudiK4rs2GISnPpWJzB93kmgorny9vYr6l/T9tz8DY6qw1u+FIbmLBBYa9Ol5D2069UU8W1gL2DxFoWjBNkh01VTnsFfsKNJcM11dt7OAO4ElcU0xfgpGs3ytZTrtM0VUvk="
};

const KEY_PARTS = ["niparta", "bali", "earth", "2026", "sigma"];

function b64ToBytes(b64) {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export async function decryptWebhookUrl() {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(KEY_PARTS.join("-")),
    "PBKDF2",
    false,
    ["deriveKey"]
  );
  const aesKey = await crypto.subtle.deriveKey(
    {
      name: "PBKDF2",
      salt: b64ToBytes(ENCRYPTED_WEBHOOK.salt),
      iterations: 100000,
      hash: "SHA-256"
    },
    keyMaterial,
    { name: "AES-GCM", length: 256 },
    false,
    ["decrypt"]
  );
  const decrypted = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: b64ToBytes(ENCRYPTED_WEBHOOK.iv) },
    aesKey,
    b64ToBytes(ENCRYPTED_WEBHOOK.ct)
  );
  return new TextDecoder().decode(decrypted);
}

// Admin credentials hash verification helper
export const ADMIN_USERNAME = "neveca";
export const ADMIN_PASS_HASH = "a665a45920422f9d417e4867efdc4fb8a04a1f3fff1fa07e998e86f7f7a27ae3"; // sha256("123")
