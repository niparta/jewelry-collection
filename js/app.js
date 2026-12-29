import { ADMIN_USERNAME, ADMIN_PASS_HASH } from "./config.js";
import {
  sha256,
  loginOrRegisterUser,
  checkUserBanStatus,
  fetchComments,
  postComment,
  deleteCommentById,
  submitEnquiry,
  fetchAllUsers,
  setUserBanned,
  fetchAllEnquiries
} from "./firebase-service.js";

const MATERIALS = [
  { id: "vermeil", name: "18k Gold Vermeil", swatch: "#D4AF37", delta: 0 },
  { id: "silver", name: "925 Sterling Silver", swatch: "#C8CCD0", delta: -12 },
  { id: "brass", name: "Raw Balinese Brass", swatch: "#A67C37", delta: -24 },
  { id: "rosegold", name: "Rose Gold Plated", swatch: "#D69F8E", delta: 8 }
];

const PRODUCTS = [
  {
    id: "calia-petal",
    name: "Calia Petal Drops",
    category: "earrings",
    basePrice: 88,
    image: "./assets/images/calia-petal-earrings.jpg",
    description: "Hand-hammered organic frangipani petal drops that catch the golden hour light with subtle movement."
  },
  {
    id: "elara-pearl-ring",
    name: "Elara Baroque Pearl Ring",
    category: "rings",
    basePrice: 112,
    image: "./assets/images/elara-pearl-ring.jpg",
    description: "Sculptural island band cradling a one-of-a-kind natural freshwater baroque pearl."
  },
  {
    id: "surya-cuff",
    name: "Surya Hammered Cuff",
    category: "bracelets",
    basePrice: 128,
    image: "./assets/images/surya-cuff-necklace.jpg",
    description: "Open-wrist textured cuff forged by hand in our Canggu studio for effortless everyday stacking."
  },
  {
    id: "rossa-bloom-studs",
    name: "Rossa Bloom Studs",
    category: "earrings",
    basePrice: 74,
    image: "./assets/images/hero-bali-jewelry.jpg",
    description: "Delicate botanical silhouette earrings inspired by wild Balinese hibiscus petals."
  },
  {
    id: "uluwatu-sun-pendant",
    name: "Uluwatu Sun Pendant",
    category: "necklaces",
    basePrice: 118,
    image: "./assets/images/surya-cuff-necklace.jpg",
    description: "Medallion pendant with subtle hand-engraved sun rays on an adjustable fine chain."
  },
  {
    id: "vella-wing-cuff",
    name: "Vella Wing Signet Ring",
    category: "rings",
    basePrice: 96,
    image: "./assets/images/elara-pearl-ring.jpg",
    description: "Minimalist organic signet with soft tapered edges, comfortable for all-day wear."
  }
];

// App State
const state = {
  category: "all",
  selectedMaterials: Object.fromEntries(PRODUCTS.map((p) => [p.id, MATERIALS[0].id])),
  bag: JSON.parse(localStorage.getItem("niparta_bag") || "[]"),
  user: JSON.parse(localStorage.getItem("niparta_user") || "null"),
  authMode: "login",
  adminUnlocked: false,
  adminTab: "users"
};

// Helpers
const $ = (id) => document.getElementById(id);

function showToast(msg) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3200);
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function getProductPrice(product, materialId) {
  const mat = MATERIALS.find((m) => m.id === materialId) || MATERIALS[0];
  return Math.max(25, product.basePrice + mat.delta);
}

function saveBag() {
  localStorage.setItem("niparta_bag", JSON.stringify(state.bag));
  renderBag();
}

// Render Products
function renderProducts() {
  const grid = $("productGrid");
  const filtered = state.category === "all"
    ? PRODUCTS
    : PRODUCTS.filter((p) => p.category === state.category);

  grid.innerHTML = filtered
    .map((p) => {
      const activeMatId = state.selectedMaterials[p.id];
      const activeMat = MATERIALS.find((m) => m.id === activeMatId) || MATERIALS[0];
      const price = getProductPrice(p, activeMatId);

      const swatchesHtml = MATERIALS.map(
        (m) => `
          <button
            type="button"
            class="material-chip ${m.id === activeMatId ? "active" : ""}"
            data-product-id="${p.id}"
            data-material-id="${m.id}"
          >
            <span class="swatch-dot" style="background:${m.swatch}"></span>
            ${m.name.split(" ")[0]} ${m.name.split(" ")[1] || ""}
          </button>`
      ).join("");

      return `
        <article class="product-card">
          <div class="product-img-box">
            <img src="${p.image}" alt="${escapeHtml(p.name)}" loading="lazy" />
            <span class="product-category-tag">${p.category}</span>
          </div>
          <div class="product-body">
            <div class="product-title-row">
              <h3 class="product-title">${escapeHtml(p.name)}</h3>
              <span class="product-price">$${price} USD</span>
            </div>
            <p class="product-desc">${escapeHtml(p.description)}</p>
            <div>
              <div class="material-picker-label">Material: ${escapeHtml(activeMat.name)}</div>
              <div class="material-swatches">${swatchesHtml}</div>
            </div>
            <div class="product-actions">
              <button type="button" class="btn btn-primary btn-sm add-bag-btn" data-id="${p.id}">
                Add to Selection
              </button>
              <button type="button" class="btn btn-outline btn-sm quick-enquire-btn" data-id="${p.id}">
                Enquire
              </button>
            </div>
          </div>
        </article>`;
    })
    .join("");
}

// Bag Logic
function addToBag(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;
  const matId = state.selectedMaterials[productId];
  const mat = MATERIALS.find((m) => m.id === matId) || MATERIALS[0];
  const unitPrice = getProductPrice(product, matId);

  const existing = state.bag.find((i) => i.productId === productId && i.materialId === matId);
  if (existing) {
    existing.qty += 1;
  } else {
    state.bag.push({
      productId,
      name: product.name,
      materialId: matId,
      materialName: mat.name,
      unitPrice,
      qty: 1
    });
  }
  saveBag();
  showToast(`Added ${product.name} (${mat.name}) to selection`);
}

function renderBag() {
  const totalCount = state.bag.reduce((sum, i) => sum + i.qty, 0);
  const totalUsd = state.bag.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);

  $("bagCount").textContent = totalCount;
  $("bagTotal").textContent = `$${totalUsd} USD`;

  const container = $("bagItemsContainer");
  if (!state.bag.length) {
    container.innerHTML = `<p style="color: var(--ink-muted); font-size: 0.9rem;">Your selection is empty. Pick a piece and customize its material to begin.</p>`;
    $("enquirySelectionSummary").innerHTML = `No pieces selected yet — you can still send a general enquiry, or add pieces from the collection above.`;
    return;
  }

  container.innerHTML = state.bag
    .map(
      (item, idx) => `
      <div class="bag-item">
        <div>
          <strong style="display:block; font-size:0.95rem;">${escapeHtml(item.name)}</strong>
          <span style="font-size:0.78rem; color:var(--ink-muted);">${escapeHtml(item.materialName)} • $${item.unitPrice} × ${item.qty}</span>
        </div>
        <div style="display:flex; align-items:center; gap:0.4rem;">
          <button class="btn btn-outline btn-sm bag-qty-btn" data-idx="${idx}" data-delta="-1" type="button">−</button>
          <button class="btn btn-outline btn-sm bag-qty-btn" data-idx="${idx}" data-delta="1" type="button">+</button>
        </div>
      </div>`
    )
    .join("");

  $("enquirySelectionSummary").innerHTML = `
    <strong>Selected Pieces (${totalCount}) — Est. $${totalUsd} USD:</strong><br/>
    ${state.bag
      .map((i) => `• ${escapeHtml(i.name)} × ${i.qty} (<em>${escapeHtml(i.materialName)}</em>)`)
      .join("<br/>")}
  `;
}

// Auth UI
function updateAuthUI() {
  const trigger = $("authTriggerBtn");
  const banner = $("commentAuthBanner");

  if (state.user) {
    trigger.textContent = `${state.user.username} (Sign Out)`;
    banner.innerHTML = `<span class="badge badge-active">Signed in as ${escapeHtml(state.user.username)}</span>`;
    if (!$("enquiryName").value) {
      $("enquiryName").value = state.user.username;
    }
  } else {
    trigger.textContent = "Sign In";
    banner.innerHTML = `<button type="button" id="inlineSignInBtn" class="btn btn-outline btn-sm">Sign in (Name &amp; Password) to Comment</button>`;
    const inlineBtn = $("inlineSignInBtn");
    if (inlineBtn) inlineBtn.addEventListener("click", () => openAuthModal());
  }
}

function openAuthModal() {
  $("authError").style.display = "none";
  $("authOverlay").classList.add("open");
}

function closeAuthModal() {
  $("authOverlay").classList.remove("open");
}

async function verifySessionBanStatus() {
  if (!state.user) return;
  try {
    const status = await checkUserBanStatus(state.user.userId);
    if (status.banned) {
      state.user = null;
      localStorage.removeItem("niparta_user");
      updateAuthUI();
      showToast("Your account has been suspended by an administrator.");
    }
  } catch (err) {
    console.warn("Session check skipped:", err);
  }
}

// Comments
async function loadComments() {
  const list = $("commentList");
  try {
    const comments = await fetchComments();
    if (!comments.length) {
      list.innerHTML = `<p style="font-size:0.85rem; color:var(--ink-muted);">Be the first to share a note on our handcrafted pieces.</p>`;
      return;
    }
    list.innerHTML = comments
      .map((c) => {
        const dateStr = c.createdAt?.toDate
          ? c.createdAt.toDate().toLocaleDateString()
          : "Just now";
        return `
          <div class="comment-item">
            <div class="comment-meta">
              <strong>${escapeHtml(c.username)}</strong>
              <span>${dateStr}</span>
            </div>
            <span class="comment-piece">${escapeHtml(c.pieceName || "General Collection")}</span>
            <p style="font-size:0.88rem;">${escapeHtml(c.text)}</p>
          </div>`;
      })
      .join("");
  } catch (err) {
    list.innerHTML = `<p style="font-size:0.85rem; color:var(--ink-muted);">Connect Firestore to view &amp; post live community reflections.</p>`;
  }
}

// Admin Panel
async function renderAdminContent() {
  const area = $("adminContentArea");
  area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">Loading...</p>`;

  try {
    if (state.adminTab === "users") {
      const users = await fetchAllUsers();
      if (!users.length) {
        area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">No registered users yet.</p>`;
        return;
      }
      area.innerHTML = `
        <table class="admin-table">
          <thead>
            <tr><th>Name</th><th>Status</th><th>Action</th></tr>
          </thead>
          <tbody>
            ${users
              .map(
                (u) => `
              <tr>
                <td><strong>${escapeHtml(u.username)}</strong><br/><span style="font-size:0.75rem; color:var(--ink-muted);">${escapeHtml(u.userId)}</span></td>
                <td><span class="badge ${u.banned ? "badge-banned" : "badge-active"}">${u.banned ? "Banned" : "Active"}</span></td>
                <td>
                  <button type="button" class="btn btn-sm ${u.banned ? "btn-outline" : "btn-danger"} toggle-ban-btn" data-userid="${escapeHtml(u.userId)}" data-banned="${u.banned ? "1" : "0"}">
                    ${u.banned ? "Unban" : "Ban"}
                  </button>
                </td>
              </tr>`
              )
              .join("")}
          </tbody>
        </table>`;
    } else if (state.adminTab === "comments") {
      const comments = await fetchComments();
      if (!comments.length) {
        area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">No comments yet.</p>`;
        return;
      }
      area.innerHTML = comments
        .map(
          (c) => `
          <div class="comment-item" style="margin-bottom:0.65rem; display:flex; justify-content:space-between; align-items:flex-start; gap:0.75rem;">
            <div>
              <strong>${escapeHtml(c.username)}</strong> <span style="font-size:0.75rem; color:var(--accent-terracotta);">(${escapeHtml(c.pieceName)})</span>
              <p style="font-size:0.84rem; margin-top:0.2rem;">${escapeHtml(c.text)}</p>
            </div>
            <button type="button" class="btn btn-danger btn-sm delete-comment-btn" data-id="${c.id}">Delete</button>
          </div>`
        )
        .join("");
    } else {
      const enquiries = await fetchAllEnquiries();
      if (!enquiries.length) {
        area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">No enquiries logged yet.</p>`;
        return;
      }
      area.innerHTML = enquiries
        .map(
          (e) => `
          <div class="comment-item" style="margin-bottom:0.7rem;">
            <div class="comment-meta">
              <strong>${escapeHtml(e.senderName)} (${escapeHtml(e.contactMethod)})</strong>
              <span>$${e.totalUsd || 0} USD</span>
            </div>
            <p style="font-size:0.8rem; color:var(--ink-muted);">${escapeHtml(e.contactInfo)}</p>
            <p style="font-size:0.85rem; margin-top:0.35rem;">${escapeHtml(e.message)}</p>
          </div>`
        )
        .join("");
    }
  } catch (err) {
    area.innerHTML = `<p style="color:#9f3a38; font-size:0.85rem;">Error loading Firestore data: ${escapeHtml(err.message)}</p>`;
  }
}

// Event Listeners
document.addEventListener("DOMContentLoaded", () => {
  renderProducts();
  renderBag();
  updateAuthUI();
  verifySessionBanStatus();
  loadComments();

  // Category filter
  document.querySelectorAll(".filter-pill[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill[data-category]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.category;
      renderProducts();
    });
  });

  // Product grid delegation
  $("productGrid").addEventListener("click", (e) => {
    const chip = e.target.closest(".material-chip");
    if (chip) {
      state.selectedMaterials[chip.dataset.productId] = chip.dataset.materialId;
      renderProducts();
      return;
    }

    const addBtn = e.target.closest(".add-bag-btn");
    if (addBtn) {
      addToBag(addBtn.dataset.id);
      return;
    }

    const quickBtn = e.target.closest(".quick-enquire-btn");
    if (quickBtn) {
      addToBag(quickBtn.dataset.id);
      $("enquire").scrollIntoView({ behavior: "smooth" });
    }
  });

  // Bag Drawer
  $("bagTriggerBtn").addEventListener("click", () => $("bagOverlay").classList.add("open"));
  $("closeBagBtn").addEventListener("click", () => $("bagOverlay").classList.remove("open"));
  $("bagOverlay").addEventListener("click", (e) => {
    if (e.target === $("bagOverlay")) $("bagOverlay").classList.remove("open");
  });
  $("proceedToEnquiryBtn").addEventListener("click", () => {
    $("bagOverlay").classList.remove("open");
    $("enquire").scrollIntoView({ behavior: "smooth" });
  });
  $("bagItemsContainer").addEventListener("click", (e) => {
    const btn = e.target.closest(".bag-qty-btn");
    if (!btn) return;
    const idx = Number(btn.dataset.idx);
    const delta = Number(btn.dataset.delta);
    state.bag[idx].qty += delta;
    if (state.bag[idx].qty <= 0) state.bag.splice(idx, 1);
    saveBag();
  });

  // Auth Modal
  $("authTriggerBtn").addEventListener("click", () => {
    if (state.user) {
      state.user = null;
      localStorage.removeItem("niparta_user");
      updateAuthUI();
      showToast("Signed out.");
    } else {
      openAuthModal();
    }
  });
  $("closeAuthBtn").addEventListener("click", closeAuthModal);
  $("tabLoginBtn").addEventListener("click", () => {
    state.authMode = "login";
    $("tabLoginBtn").classList.add("active");
    $("tabRegisterBtn").classList.remove("active");
    $("authModalTitle").textContent = "Sign In";
    $("authSubmitBtn").textContent = "Sign In";
  });
  $("tabRegisterBtn").addEventListener("click", () => {
    state.authMode = "register";
    $("tabRegisterBtn").classList.add("active");
    $("tabLoginBtn").classList.remove("active");
    $("authModalTitle").textContent = "Create Account";
    $("authSubmitBtn").textContent = "Create Account";
  });

  $("authForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const errEl = $("authError");
    errEl.style.display = "none";
    $("authSubmitBtn").disabled = true;

    try {
      const user = await loginOrRegisterUser(
        $("authUsername").value,
        $("authPassword").value,
        state.authMode
      );
      state.user = user;
      localStorage.setItem("niparta_user", JSON.stringify(user));
      updateAuthUI();
      closeAuthModal();
      $("authForm").reset();
      showToast(`Welcome, ${user.username}!`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = "block";
    } finally {
      $("authSubmitBtn").disabled = false;
    }
  });

  // Comments
  $("commentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.user) {
      openAuthModal();
      showToast("Please sign in with your name & password to comment.");
      return;
    }
    try {
      await postComment({
        userId: state.user.userId,
        username: state.user.username,
        pieceName: $("commentPiece").value,
        text: $("commentText").value
      });
      $("commentText").value = "";
      showToast("Reflection posted!");
      await loadComments();
    } catch (err) {
      showToast(err.message);
      await verifySessionBanStatus();
    }
  });

  // Enquiry + Discord Webhook
  $("enquiryForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("enquirySubmitBtn");
    btn.disabled = true;
    btn.textContent = "Sending to Atelier...";

    const totalUsd = state.bag.reduce((sum, i) => sum + i.unitPrice * i.qty, 0);
    try {
      await submitEnquiry({
        senderName: $("enquiryName").value.trim(),
        userId: state.user?.userId || null,
        contactMethod: $("enquiryMethod").value,
        contactInfo: $("enquiryContact").value.trim(),
        items: state.bag,
        totalUsd,
        message: $("enquiryMessage").value.trim()
      });
      $("enquiryForm").reset();
      showToast("Enquiry sent! Our Bali atelier will reach out shortly.");
    } catch (err) {
      showToast(`Could not send enquiry: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Jewellery Enquiry";
    }
  });

  // Admin Modal
  $("adminTriggerBtn").addEventListener("click", () => {
    $("adminOverlay").classList.add("open");
    if (state.adminUnlocked) renderAdminContent();
  });
  $("closeAdminBtn").addEventListener("click", () => $("adminOverlay").classList.remove("open"));
  $("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = $("adminUser").value.trim();
    const pHash = await sha256($("adminPass").value);
    if (u === ADMIN_USERNAME && pHash === ADMIN_PASS_HASH) {
      state.adminUnlocked = true;
      $("adminLoginView").style.display = "none";
      $("adminDashboardView").style.display = "block";
      $("adminError").style.display = "none";
      renderAdminContent();
    } else {
      $("adminError").textContent = "Invalid admin credentials.";
      $("adminError").style.display = "block";
    }
  });

  document.querySelectorAll("[data-admin-tab]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("[data-admin-tab]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.adminTab = btn.dataset.adminTab;
      renderAdminContent();
    });
  });

  $("adminRefreshBtn").addEventListener("click", renderAdminContent);

  $("adminContentArea").addEventListener("click", async (e) => {
    const banBtn = e.target.closest(".toggle-ban-btn");
    if (banBtn) {
      const userId = banBtn.dataset.userid;
      const currentlyBanned = banBtn.dataset.banned === "1";
      await setUserBanned(userId, !currentlyBanned);
      showToast(!currentlyBanned ? `Banned ${userId}` : `Unbanned ${userId}`);
      renderAdminContent();
      return;
    }

    const delBtn = e.target.closest(".delete-comment-btn");
    if (delBtn) {
      await deleteCommentById(delBtn.dataset.id);
      showToast("Comment deleted.");
      renderAdminContent();
      loadComments();
    }
  });
});
