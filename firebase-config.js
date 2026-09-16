// Configuration Firebase Web — projet B'Expert (b-expert-b9d13)
// Remplace config.js (Supabase). Nécessite les SDK compat chargés avant :
//   firebase-app-compat.js + firebase-firestore-compat.js
const firebaseConfig = {
  apiKey: "AIzaSyD-0WIPw-U4Pj79X28gkZNm0mk9adEsZJE",
  authDomain: "b-expert-b9d13.firebaseapp.com",
  projectId: "b-expert-b9d13",
  storageBucket: "b-expert-b9d13.firebasestorage.app",
  messagingSenderId: "364478689398",
  appId: "1:364478689398:web:2fb742a160945f76b92f57"
};

firebase.initializeApp(firebaseConfig);
const db = firebase.firestore();
