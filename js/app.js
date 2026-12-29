import {
  loginOrRegisterUser,
  checkUserBanStatus,
  fetchAllProductLikes,
  toggleProductLike,
  fetchComments,
  postComment,
  toggleCommentLike,
  submitAdminMessage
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

const state = {
  category: "all",
  selectedMaterials: Object.fromEntries(PRODUCTS.map((p) => [p.id, MATERIALS[0].id])),
  bag: JSON.parse(localStorage.getItem("niparta_bag") || "[]"),
  user: JSON.parse(localStorage.getItem("niparta_user") || "null"),
  authMode: "login",
  productLikes: {},
  allComments: [],
  activeChatProductId: null,
  selectedRating: 5
};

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

function getProductStats(productId) {
  const topComments = state.allComments.filter((c) => c.productId === productId && !c.parentId);
  const totalThreads = state.allComments.filter((c) => c.productId === productId).length;
  const ratings = topComments.map((c) => c.rating).filter((r) => typeof r === "number");
  const avg = ratings.length ? (ratings.reduce((a, b) => a + b, 0) / ratings.length).toFixed(1) : "5.0";
  const likedBy = state.productLikes[productId] || [];
  const isLiked = state.user ? likedBy.includes(state.user.userId) : false;
  return { count: totalThreads, avg, likeCount: likedBy.length, isLiked };
}

function saveBag() {
  localStorage.setItem("niparta_bag", JSON.stringify(state.bag));
  renderBag();
}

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
      const stats = getProductStats(p.id);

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
            <span class="product-rating-tag">★ ${stats.avg} (${stats.count})</span>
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
            <div class="product-social-row">
              <button type="button" class="like-btn ${stats.isLiked ? "liked" : ""}" data-like-product="${p.id}">
                ${stats.isLiked ? "♥" : "♡"} ${stats.likeCount}
              </button>
              <button type="button" class="text-action-btn open-chat-btn" data-id="${p.id}">
                💬 Reviews &amp; Chat (${stats.count})
              </button>
            </div>
            <div class="product-actions">
              <button type="button" class="btn btn-primary btn-sm add-bag-btn" data-id="${p.id}">
                Add to Selection
              </button>
              <button type="button" class="btn btn-outline btn-sm open-chat-btn" data-id="${p.id}">
                Reviews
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
    $("selectedPiecesNotice").innerHTML = `No pieces selected yet — you can attach pieces from the collection above if you’d like.`;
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

  $("selectedPiecesNotice").innerHTML = `
    <strong>Attached Pieces (${totalCount}) — Est. $${totalUsd} USD:</strong><br/>
    ${state.bag
      .map((i) => `• ${escapeHtml(i.name)} × ${i.qty} (<em>${escapeHtml(i.materialName)}</em>)`)
      .join("<br/>")}
  `;
}

// Per-Product YouTube-style Comments & Replies
function openProductChat(productId) {
  const product = PRODUCTS.find((p) => p.id === productId);
  if (!product) return;
  state.activeChatProductId = productId;
  $("chatProductTitle").textContent = product.name;
  renderProductChat();
  $("productChatOverlay").classList.add("open");
}

function renderProductChat() {
  const productId = state.activeChatProductId;
  if (!productId) return;
  const stats = getProductStats(productId);

  $("chatProductMeta").textContent = `★ ${stats.avg} average • ${stats.count} comments & replies`;
  const likeBtn = $("chatLikeBtn");
  likeBtn.classList.toggle("liked", stats.isLiked);
  likeBtn.innerHTML = `${stats.isLiked ? "♥" : "♡"} <span id="chatLikeCount">${stats.likeCount}</span> Likes`;

  $("chatAuthStatus").innerHTML = state.user
    ? `Commenting as <strong style="color:var(--accent-blue)">${escapeHtml(state.user.username)}</strong>`
    : `<button type="button" id="chatSignInInline" class="text-action-btn">Sign in (Name &amp; Password) to post</button>`;
  const inlineBtn = $("chatSignInInline");
  if (inlineBtn) inlineBtn.addEventListener("click", openAuthModal);

  const productComments = state.allComments.filter((c) => c.productId === productId);
  const topLevel = productComments.filter((c) => !c.parentId);
  const repliesByParent = {};
  productComments
    .filter((c) => c.parentId)
    .reverse() // oldest reply first like YouTube
    .forEach((r) => {
      repliesByParent[r.parentId] = repliesByParent[r.parentId] || [];
      repliesByParent[r.parentId].push(r);
    });

  const list = $("productCommentList");
  if (!topLevel.length) {
    list.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">No reviews yet for this piece. Be the first to share your thoughts!</p>`;
    return;
  }

  list.innerHTML = topLevel
    .map((c) => {
      const dateStr = c.createdAt?.toDate ? c.createdAt.toDate().toLocaleDateString() : "Just now";
      const stars = c.rating ? `<div class="comment-stars">${"★".repeat(c.rating)}${"☆".repeat(5 - c.rating)}</div>` : "";
      const likes = (c.likedBy || []).length;
      const isLiked = state.user && (c.likedBy || []).includes(state.user.userId);
      const replies = repliesByParent[c.id] || [];

      const repliesHtml = replies.length
        ? `<div class="reply-thread">
            ${replies
              .map((r) => {
                const rDate = r.createdAt?.toDate ? r.createdAt.toDate().toLocaleDateString() : "Just now";
                const rLikes = (r.likedBy || []).length;
                const rLiked = state.user && (r.likedBy || []).includes(state.user.userId);
                return `
                  <div class="reply-item">
                    <div class="comment-meta">
                      <strong>${escapeHtml(r.username)}</strong>
                      <span>${rDate}</span>
                    </div>
                    <p>${escapeHtml(r.text)}</p>
                    <div class="comment-actions">
                      <button type="button" class="text-action-btn comment-like-btn" data-cid="${r.id}">
                        ${rLiked ? "♥" : "♡"} ${rLikes}
                      </button>
                    </div>
                  </div>`;
              })
              .join("")}
          </div>`
        : "";

      return `
        <div class="comment-item">
          <div class="comment-meta">
            <strong>${escapeHtml(c.username)}</strong>
            <span>${dateStr}</span>
          </div>
          ${stars}
          <p style="font-size:0.9rem;">${escapeHtml(c.text)}</p>
          <div class="comment-actions">
            <button type="button" class="text-action-btn comment-like-btn" data-cid="${c.id}">
              ${isLiked ? "♥" : "♡"} ${likes}
            </button>
            <button type="button" class="text-action-btn show-reply-btn" data-cid="${c.id}" data-user="${escapeHtml(c.username)}">
              Reply (${replies.length})
            </button>
          </div>
          <div class="reply-form-slot" id="reply-slot-${c.id}"></div>
          ${repliesHtml}
        </div>`;
    })
    .join("");
}

// Auth UI
function updateAuthUI() {
  const trigger = $("authTriggerBtn");
  if (state.user) {
    trigger.textContent = `${state.user.username} (Sign Out)`;
    if (!$("msgName").value) $("msgName").value = state.user.username;
  } else {
    trigger.textContent = "Sign In";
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

async function refreshSocialData() {
  try {
    const [likes, comments] = await Promise.all([fetchAllProductLikes(), fetchComments()]);
    state.productLikes = likes;
    state.allComments = comments;
    renderProducts();
    if (state.activeChatProductId) renderProductChat();
  } catch (err) {
    console.warn("Could not load Firestore social data:", err);
  }
}

document.addEventListener("DOMContentLoaded", () => {
  renderProducts();
  renderBag();
  updateAuthUI();
  verifySessionBanStatus();
  refreshSocialData();

  // Category filter
  document.querySelectorAll(".filter-pill[data-category]").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll(".filter-pill[data-category]").forEach((b) => b.classList.remove("active"));
      btn.classList.add("active");
      state.category = btn.dataset.category;
      renderProducts();
    });
  });

  // Product grid actions
  $("productGrid").addEventListener("click", async (e) => {
    const chip = e.target.closest(".material-chip");
    if (chip) {
      state.selectedMaterials[chip.dataset.productId] = chip.dataset.materialId;
      renderProducts();
      return;
    }

    const likeBtn = e.target.closest("[data-like-product]");
    if (likeBtn) {
      if (!state.user) {
        openAuthModal();
        showToast("Sign in with your name & password to like pieces.");
        return;
      }
      try {
        await toggleProductLike(likeBtn.dataset.likeProduct, state.user.userId);
        await refreshSocialData();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const chatBtn = e.target.closest(".open-chat-btn");
    if (chatBtn) {
      openProductChat(chatBtn.dataset.id);
      return;
    }

    const addBtn = e.target.closest(".add-bag-btn");
    if (addBtn) {
      addToBag(addBtn.dataset.id);
    }
  });

  // Product Chat Modal
  $("closeProductChatBtn").addEventListener("click", () => {
    $("productChatOverlay").classList.remove("open");
    state.activeChatProductId = null;
  });

  $("chatLikeBtn").addEventListener("click", async () => {
    if (!state.user) {
      openAuthModal();
      showToast("Sign in with your name & password to like.");
      return;
    }
    try {
      await toggleProductLike(state.activeChatProductId, state.user.userId);
      await refreshSocialData();
    } catch (err) {
      showToast(err.message);
    }
  });

  $("starPicker").addEventListener("click", (e) => {
    const btn = e.target.closest(".star-btn");
    if (!btn) return;
    state.selectedRating = Number(btn.dataset.star);
    document.querySelectorAll("#starPicker .star-btn").forEach((s) => {
      s.classList.toggle("active", Number(s.dataset.star) <= state.selectedRating);
    });
  });

  $("productCommentForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    if (!state.user) {
      openAuthModal();
      showToast("Please sign in with your name & password to comment.");
      return;
    }
    const product = PRODUCTS.find((p) => p.id === state.activeChatProductId);
    try {
      await postComment({
        userId: state.user.userId,
        username: state.user.username,
        productId: state.activeChatProductId,
        pieceName: product?.name || "Collection",
        rating: state.selectedRating,
        text: $("productCommentText").value
      });
      $("productCommentText").value = "";
      showToast("Review posted!");
      await refreshSocialData();
    } catch (err) {
      showToast(err.message);
      await verifySessionBanStatus();
    }
  });

  $("productCommentList").addEventListener("click", async (e) => {
    const likeBtn = e.target.closest(".comment-like-btn");
    if (likeBtn) {
      if (!state.user) {
        openAuthModal();
        showToast("Sign in to like comments.");
        return;
      }
      try {
        await toggleCommentLike(likeBtn.dataset.cid, state.user.userId);
        await refreshSocialData();
      } catch (err) {
        showToast(err.message);
      }
      return;
    }

    const replyBtn = e.target.closest(".show-reply-btn");
    if (replyBtn) {
      const cid = replyBtn.dataset.cid;
      const targetUser = replyBtn.dataset.user;
      const slot = document.getElementById(`reply-slot-${cid}`);
      if (slot.innerHTML) {
        slot.innerHTML = "";
        return;
      }
      slot.innerHTML = `
        <form class="reply-form" data-parent="${cid}" data-reply-to="${escapeHtml(targetUser)}">
          <input type="text" class="form-control" placeholder="Reply to ${escapeHtml(targetUser)}..." required />
          <button type="submit" class="btn btn-primary btn-sm">Reply</button>
        </form>`;
    }
  });

  $("productCommentList").addEventListener("submit", async (e) => {
    const form = e.target.closest(".reply-form");
    if (!form) return;
    e.preventDefault();
    if (!state.user) {
      openAuthModal();
      showToast("Sign in with your name & password to reply.");
      return;
    }
    const input = form.querySelector("input");
    const product = PRODUCTS.find((p) => p.id === state.activeChatProductId);
    try {
      await postComment({
        userId: state.user.userId,
        username: state.user.username,
        productId: state.activeChatProductId,
        pieceName: product?.name || "Collection",
        text: input.value,
        parentId: form.dataset.parent,
        replyToUser: form.dataset.replyTo
      });
      showToast("Reply posted!");
      await refreshSocialData();
    } catch (err) {
      showToast(err.message);
    }
  });

  // Bag Drawer
  $("bagTriggerBtn").addEventListener("click", () => $("bagOverlay").classList.add("open"));
  $("closeBagBtn").addEventListener("click", () => $("bagOverlay").classList.remove("open"));
  $("bagOverlay").addEventListener("click", (e) => {
    if (e.target === $("bagOverlay")) $("bagOverlay").classList.remove("open");
  });
  $("attachToAdminMsgBtn").addEventListener("click", () => {
    $("bagOverlay").classList.remove("open");
    $("contact-admin").scrollIntoView({ behavior: "smooth" });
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
      renderProducts();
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
      renderProducts();
      if (state.activeChatProductId) renderProductChat();
      showToast(`Welcome, ${user.username}!`);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.style.display = "block";
    } finally {
      $("authSubmitBtn").disabled = false;
    }
  });

  // Direct Message Admin Form
  $("adminMsgForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = $("adminMsgSubmitBtn");
    btn.disabled = true;
    btn.textContent = "Sending...";

    try {
      await submitAdminMessage({
        senderName: $("msgName").value.trim(),
        senderEmail: $("msgEmail").value.trim(),
        userId: state.user?.userId || null,
        items: state.bag,
        message: $("msgBody").value.trim()
      });
      $("adminMsgForm").reset();
      showToast("Message sent to Admin & Studio Channel!");
    } catch (err) {
      showToast(`Could not send message: ${err.message}`);
    } finally {
      btn.disabled = false;
      btn.textContent = "Send Message to Admin";
    }
  });
});
