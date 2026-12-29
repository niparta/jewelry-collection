import { ADMIN_USERNAME, ADMIN_PASS_HASH } from "./config.js";
import {
  sha256,
  fetchAllUsers,
  setUserBanned,
  fetchComments,
  deleteCommentById,
  fetchAllAdminMessages
} from "./firebase-service.js";

const $ = (id) => document.getElementById(id);
let currentTab = "users";

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function showToast(msg) {
  const toast = $("toast");
  toast.textContent = msg;
  toast.classList.add("show");
  setTimeout(() => toast.classList.remove("show"), 3000);
}

async function renderAdminContent() {
  const area = $("adminContentArea");
  area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">Loading...</p>`;

  try {
    if (currentTab === "users") {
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
    } else if (currentTab === "comments") {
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
              <strong>${escapeHtml(c.username)}</strong>
              <span style="font-size:0.75rem; color:var(--accent-blue-mid);">(${escapeHtml(c.pieceName)}${c.parentId ? " • Reply" : ""})</span>
              <p style="font-size:0.84rem; margin-top:0.2rem;">${escapeHtml(c.text)}</p>
            </div>
            <button type="button" class="btn btn-danger btn-sm delete-comment-btn" data-id="${c.id}">Delete</button>
          </div>`
        )
        .join("");
    } else {
      const messages = await fetchAllAdminMessages();
      if (!messages.length) {
        area.innerHTML = `<p style="font-size:0.86rem; color:var(--ink-muted);">No direct admin messages yet.</p>`;
        return;
      }
      area.innerHTML = messages
        .map((m) => {
          const itemsSummary = (m.items || []).length
            ? `<div style="font-size:0.78rem; color:var(--accent-blue-mid); margin-top:0.25rem;">Attached: ${m.items
                .map((i) => `${escapeHtml(i.name)} ×${i.qty} (${escapeHtml(i.materialName)})`)
                .join(", ")}</div>`
            : "";
          return `
            <div class="comment-item" style="margin-bottom:0.75rem;">
              <div class="comment-meta">
                <strong>${escapeHtml(m.senderName)}</strong>
                <span>${escapeHtml(m.senderEmail || "No email")}</span>
              </div>
              <p style="font-size:0.86rem;">${escapeHtml(m.message)}</p>
              ${itemsSummary}
            </div>`;
        })
        .join("");
    }
  } catch (err) {
    area.innerHTML = `<p style="color:#9f3a38; font-size:0.85rem;">Error loading Firestore data: ${escapeHtml(err.message)}</p>`;
  }
}

document.addEventListener("DOMContentLoaded", () => {
  $("adminLoginForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const u = $("adminUser").value.trim();
    const pHash = await sha256($("adminPass").value);
    if (u === ADMIN_USERNAME && pHash === ADMIN_PASS_HASH) {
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
      currentTab = btn.dataset.adminTab;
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
    }
  });
});
