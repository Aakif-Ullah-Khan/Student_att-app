import { FirebaseError } from "firebase/app";

const FIREBASE_ERROR_MESSAGES: Record<string, string> = {
  "auth/invalid-email": "Please enter a valid email address.",
  "auth/user-disabled": "This account has been disabled. Please contact your administrator.",
  "auth/user-not-found": "No account was found with this email address.",
  "auth/wrong-password": "Incorrect password. Please try again.",
  "auth/invalid-credential": "Invalid email or password. Please check your credentials.",
  "auth/email-already-in-use": "An account with this email address already exists.",
  "auth/weak-password": "Password is too weak. Please use at least 6 characters.",
  "auth/operation-not-allowed": "Email/password sign-in is not enabled for this Firebase project.",
  "auth/too-many-requests": "Too many attempts. Please wait a moment and try again.",
  "auth/network-request-failed": "Network error. Please check your internet connection.",
  "permission-denied": "Database permission denied. Check your Firestore security rules.",
  "unavailable": "You appear to be offline or the server is temporarily unreachable.",
  "deadline-exceeded": "Connection timed out. Please check your internet and try again.",
  "not-found": "Requested record was not found in the database.",
  "failed-precondition": "Cloud Firestore is not ready or not enabled for this project.",
};

const NETWORK_ERROR_CODES = new Set([
  "auth/network-request-failed",
  "unavailable",
  "deadline-exceeded",
  "aborted",
  "cancelled",
]);

/**
 * Returns true when an error was caused by missing network connectivity or Firestore offline state.
 */
export function isOfflineNetworkError(error: unknown): boolean {
  if (error instanceof FirebaseError) {
    const normalizedCode = error.code.replace(/^firestore\//, "");
    if (
      NETWORK_ERROR_CODES.has(error.code) ||
      NETWORK_ERROR_CODES.has(normalizedCode)
    ) {
      return true;
    }
  }

  if (error instanceof Error) {
    const msg = error.message.toLowerCase();
    return (
      msg.includes("client is offline") ||
      msg.includes("network request failed") ||
      msg.includes("network error") ||
      msg.includes("failed to fetch") ||
      msg.includes("timed out") ||
      msg.includes("internet connection")
    );
  }

  return false;
}

/**
 * Converts a Firebase Auth or Firestore error into a user-friendly message.
 */
export function getFirebaseAuthErrorMessage(error: unknown): string {
  if (error instanceof FirebaseError) {
    const normalizedCode = error.code.replace(/^firestore\//, "");
    return (
      FIREBASE_ERROR_MESSAGES[error.code] ??
      FIREBASE_ERROR_MESSAGES[normalizedCode] ??
      "Request failed. Please try again."
    );
  }

  if (error instanceof Error && error.message) {
    return error.message;
  }

  return "An unexpected error occurred. Please try again.";
}
