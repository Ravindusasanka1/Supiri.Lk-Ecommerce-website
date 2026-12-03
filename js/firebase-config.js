// Firebase web app configuration for the Supiri.Lk admin panel.
// These are public identifiers, not secrets: they ship in the page source.
const firebaseConfig = {
  apiKey: "AIzaSyBoCSKR461DCFY7XVHMBdtna-Fnklioi10",
  authDomain: "supirilk-eer4189.firebaseapp.com",
  projectId: "supirilk-eer4189",
  storageBucket: "supirilk-eer4189.firebasestorage.app",
  messagingSenderId: "604847561772",
  appId: "1:604847561772:web:d7dc2f9d0f09c819a0c589"
};

if (!firebase.apps.length) {
  firebase.initializeApp(firebaseConfig);
}

