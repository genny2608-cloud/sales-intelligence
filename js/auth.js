// ============================================================
// AUTENTICAZIONE — Firebase Auth (stessi operatori del Recupero Crediti)
// ============================================================
import { firebaseConfig } from "./config.js";
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import {
  getAuth, onAuthStateChanged, signInWithEmailAndPassword,
  signOut, GoogleAuthProvider, signInWithPopup
} from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);

const ERRORI = {
  "auth/invalid-credential": "Email o password errati.",
  "auth/invalid-email": "Indirizzo email non valido.",
  "auth/user-not-found": "Utente non trovato.",
  "auth/wrong-password": "Password errata.",
  "auth/too-many-requests": "Troppi tentativi: riprova tra qualche minuto.",
  "auth/network-request-failed": "Problema di connessione: verifica la rete.",
  "auth/popup-closed-by-user": "Finestra di accesso chiusa prima del completamento."
};

/**
 * Inizializza la UI di login. onLogin(user) viene chiamato ad accesso
 * avvenuto, onLogout() quando l'utente esce.
 */
export function initAuth(onLogin, onLogout) {
  const overlay = document.getElementById("login-overlay");
  const err = document.getElementById("login-err");
  const email = document.getElementById("login-email");
  const pass = document.getElementById("login-pass");
  const userBox = document.getElementById("user-box");
  const userEmail = document.getElementById("user-email");

  const mostraErrore = e => {
    err.textContent = ERRORI[e.code] || "Errore di accesso: " + (e.code || e.message);
  };

  document.getElementById("login-btn").onclick = async () => {
    err.textContent = "";
    try { await signInWithEmailAndPassword(auth, email.value.trim(), pass.value); }
    catch (e) { mostraErrore(e); }
  };
  pass.onkeydown = e => { if (e.key === "Enter") document.getElementById("login-btn").click(); };

  document.getElementById("login-google").onclick = async () => {
    err.textContent = "";
    try { await signInWithPopup(auth, new GoogleAuthProvider()); }
    catch (e) { mostraErrore(e); }
  };

  document.getElementById("logout-btn").onclick = () => signOut(auth);

  onAuthStateChanged(auth, user => {
    if (user) {
      overlay.hidden = true;
      userBox.hidden = false;
      userEmail.textContent = user.email || "";
      onLogin(user);
    } else {
      overlay.hidden = false;
      userBox.hidden = true;
      pass.value = "";
      onLogout();
    }
  });
}
