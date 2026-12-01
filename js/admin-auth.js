// Admin authentication backed by Firebase Auth (EER-61).
// A user is an admin only if their ID token carries the custom claim admin === true.

const ADMIN_LOGIN_PAGE = 'admin-login.html';
const ADMIN_HOME_PAGE = 'admin.html';

// Resolves with the restored Firebase user, or null. Fires once, after persistence loads.
function authReady() {
  return new Promise(function (resolve) {
    const unsubscribe = firebase.auth().onAuthStateChanged(function (user) {
      unsubscribe();
      resolve(user);
    });
  });
}

// Resolves with the signed-in admin user, or null.
async function getAdminUser() {
  const user = await authReady();
  if (!user) return null;
  const token = await user.getIdTokenResult(true); // force refresh so a new claim is seen
  return token.claims && token.claims.admin === true ? user : null;
}

async function isAdminLoggedIn() {
  return (await getAdminUser()) !== null;
}

// Returns true for an admin. Otherwise redirects to the login page and returns false.
async function requireAdmin() {
  const user = await getAdminUser();
  if (user) return true;
  window.location.href = ADMIN_LOGIN_PAGE;
  return false;
}

function adminAuthMessage(err) {
  const code = (err && err.code) || '';
  if (code === 'auth/invalid-email') return 'That email address is not valid.';
  if (code === 'auth/user-disabled') return 'This account has been disabled.';
  if (code === 'auth/user-not-found') return 'No account found for that email.';
  if (code === 'auth/wrong-password') return 'Incorrect password.';
  if (code === 'auth/invalid-credential') return 'Incorrect email or password.';
  if (code === 'auth/too-many-requests') return 'Too many attempts. Try again later.';
  if (code === 'auth/network-request-failed') return 'Network error. Check your connection.';
  if (code === 'auth/unauthorized-domain') return 'This domain is not authorised in Firebase. Add it under Authentication > Settings > Authorised domains.';
  return (err && err.message) ? err.message : 'Sign in failed.';
}

async function adminLogin(e) {
  e.preventDefault();
  const emailEl = document.getElementById('adminEmail');
  const passEl = document.getElementById('adminPassword');
  const errorEl = document.getElementById('loginError');
  const button = e.target.querySelector('button[type=submit]');

  errorEl.classList.add('d-none');
  if (button) button.disabled = true;

  try {
    await firebase.auth().signInWithEmailAndPassword(emailEl.value.trim(), passEl.value);
    const admin = await getAdminUser();
    if (!admin) {
      await firebase.auth().signOut();
      throw new Error('This account does not have admin access.');
    }
    window.location.href = ADMIN_HOME_PAGE;
  } catch (err) {
    errorEl.textContent = adminAuthMessage(err);
    errorEl.classList.remove('d-none');
    if (button) button.disabled = false;
  }
}

async function adminLogout() {
  try {
    await firebase.auth().signOut();
  } finally {
    window.location.href = ADMIN_LOGIN_PAGE;
  }
}
