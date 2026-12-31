// Commun à toutes les pages client : menu mobile et newsletter.
import "./cart.js";
import "./nav.js";
import { api } from "./utils.js";

const toggle = document.querySelector(".menu-toggle");
toggle.addEventListener("click", () => {
  const open = document.body.classList.toggle("menu-open");
  toggle.setAttribute("aria-expanded", String(open));
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape" && document.body.classList.contains("menu-open")) toggle.click();
});

const form = document.querySelector("#newsletter-form");
form?.addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = document.querySelector("#news-msg");
  const btn = form.querySelector("button");
  btn.disabled = true;
  try {
    await api("/api/newsletter", { method: "POST", body: { email: form.email.value } });
    form.reset();
    msg.textContent = "Thank you! You're on the list.";
  } catch (err) {
    msg.textContent = err.message;
  }
  btn.disabled = false;
});
