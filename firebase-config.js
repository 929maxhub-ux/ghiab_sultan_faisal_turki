import { initializeApp } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.6.0/firebase-auth.js";

// إعدادات تطبيق الويب العامة من Firebase Console. لا تضع Service Account هنا.
const firebaseConfig = {
  apiKey: "AIzaSyArlW1DIggw705T06bb3_o32Iy3k9DqVaU",
  authDomain: "ghiab-sultan-faisal-turki.firebaseapp.com",
  projectId: "ghiab-sultan-faisal-turki",
  storageBucket: "ghiab-sultan-faisal-turki.firebasestorage.app",
  messagingSenderId: "338426224979",
  appId: "1:338426224979:web:d77838e09b1310a160c1a6"
};

const app = initializeApp(firebaseConfig);
export const db = getFirestore(app);
export const auth = getAuth(app);
