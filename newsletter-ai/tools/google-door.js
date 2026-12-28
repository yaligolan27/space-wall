// The source of site/google.js: Google's "who are you" window and nothing else. To make it again:
//
//   mkdir /tmp/door && cd /tmp/door && npm init -y && npm i firebase esbuild
//   cp <here>/google-door.js . && npx esbuild google-door.js --bundle --minify --format=iife --target=es2020 --legal-comments=none --outfile=google.js
//
// and put it in site/google.js under its first line.
import { initializeApp } from 'firebase/app';
import { initializeAuth, inMemoryPersistence, browserPopupRedirectResolver, GoogleAuthProvider, signInWithPopup, signOut } from 'firebase/auth';
let auth;
window.GoogleDoor = {
  /** Before the reader taps: a phone's browser lets the window open only when everything is already here. */
  ready(config) { auth ||= initializeAuth(initializeApp(config), { persistence: inMemoryPersistence, popupRedirectResolver: browserPopupRedirectResolver }); },
  /** Opens the window, and gives back Google's word about who came in. Nothing of it stays in the browser. */
  async open() {
    const google = new GoogleAuthProvider(); google.setCustomParameters({ prompt: 'select_account' });
    const { user } = await signInWithPopup(auth, google), token = await user.getIdToken();
    signOut(auth).catch(() => {}); return token;
  },
};
