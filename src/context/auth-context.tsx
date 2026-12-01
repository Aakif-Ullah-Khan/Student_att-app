import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  auth,
  configureAuthPersistence,
  getAnalyticsInstance,
} from "@/lib/firebase";
import { getUserAvatarUrl } from "@/lib/avatar";
import { DEFAULT_ROLE, formatRoleLabel, type UserRole } from "@/lib/roles";
import {
  DEFAULT_APP_SETTINGS,
  subscribeAppSettings,
  type AppControlSettings,
} from "@/lib/settingsService";
import {
  getUserProfile,
  saveUserProfile,
  subscribeToUserProfile,
  updateUserProfileName,
  type ApprovalStatus,
  type UserProfile,
} from "@/lib/userService";

export { DEFAULT_ROLE, formatRoleLabel, type UserRole };

async function resolveUserRole(
  firebaseUser: User | null,
  profile: UserProfile | null
): Promise<UserRole> {
  if (!firebaseUser) {
    return DEFAULT_ROLE;
  }

  if (profile?.role === "admin") {
    return "admin";
  }

  try {
    const tokenResult = await firebaseUser.getIdTokenResult();
    if (
      tokenResult.claims.role === "admin" ||
      tokenResult.claims.admin === true
    ) {
      return "admin";
    }
  } catch {
    // Keep default teacher role when token claims cannot be fetched offline
  }

  return DEFAULT_ROLE;
}

interface AuthContextValue {
  user: User | null;
  userProfile: UserProfile | null;
  displayName: string | null;
  avatarUrl: string;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  isTeacherApproved: boolean;
  appSettings: AppControlSettings;
  isInitializing: boolean;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signUp: (teacherName: string, email: string, password: string) => Promise<void>;
  updateDisplayName: (teacherName: string) => Promise<void>;
  refreshUserProfile: () => Promise<UserProfile | null>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>(DEFAULT_ROLE);
  const [appSettings, setAppSettings] =
    useState<AppControlSettings>(DEFAULT_APP_SETTINGS);
  const [isInitializing, setIsInitializing] = useState(true);

  const isSigningUpRef = useRef(false);
  const isMountedRef = useRef(true);
  const profileUnsubRef = useRef<(() => void) | null>(null);

  const detachProfileListener = useCallback(() => {
    if (profileUnsubRef.current) {
      profileUnsubRef.current();
      profileUnsubRef.current = null;
    }
  }, []);

  const attachProfileListener = useCallback(
    (firebaseUser: User, markReadyOnFirstSnapshot = false) => {
      detachProfileListener();

      const targetUid = firebaseUser.uid;
      profileUnsubRef.current = subscribeToUserProfile(
        targetUid,
        async (liveProfile) => {
          const resolvedRole = await resolveUserRole(firebaseUser, liveProfile);
          if (!isMountedRef.current || auth.currentUser?.uid !== targetUid) {
            return;
          }

          setUser(auth.currentUser ?? firebaseUser);
          setUserProfile(liveProfile);
          setDisplayName(liveProfile?.name || firebaseUser.displayName || null);
          setRole(resolvedRole);

          if (markReadyOnFirstSnapshot) {
            setIsInitializing(false);
          }
        },
        async () => {
          const resolvedRole = await resolveUserRole(firebaseUser, null);
          if (!isMountedRef.current || auth.currentUser?.uid !== targetUid) {
            return;
          }

          setRole(resolvedRole);
          if (markReadyOnFirstSnapshot) {
            setIsInitializing(false);
          }
        }
      );
    },
    [detachProfileListener]
  );

  const syncUserState = useCallback(async (firebaseUser: User | null) => {
    const fetchedProfile = firebaseUser
      ? await getUserProfile(firebaseUser.uid).catch(() => null)
      : null;
    const resolvedRole = await resolveUserRole(firebaseUser, fetchedProfile);

    if (!isMountedRef.current) {
      return;
    }

    setUser(firebaseUser);
    setUserProfile(fetchedProfile);
    setDisplayName(fetchedProfile?.name || firebaseUser?.displayName || null);
    setRole(resolvedRole);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    void getAnalyticsInstance();

    const unsubSettings = subscribeAppSettings((nextSettings) => {
      if (isMountedRef.current) {
        setAppSettings(nextSettings);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, (firebaseUser) => {
      if (isSigningUpRef.current) {
        return;
      }

      if (!firebaseUser) {
        detachProfileListener();
        if (!isMountedRef.current) {
          return;
        }
        setUser(null);
        setUserProfile(null);
        setDisplayName(null);
        setRole(DEFAULT_ROLE);
        setIsInitializing(false);
        return;
      }

      setUser(firebaseUser);
      setDisplayName((prev) => prev || firebaseUser.displayName || null);
      attachProfileListener(firebaseUser, true);
    });

    return () => {
      isMountedRef.current = false;
      detachProfileListener();
      unsubSettings();
      unsubAuth();
    };
  }, [attachProfileListener, detachProfileListener]);

  const signIn = useCallback(
    async (email: string, password: string, rememberMe = true) => {
      await configureAuthPersistence(rememberMe);
      const credential = await signInWithEmailAndPassword(
        auth,
        email.trim(),
        password
      );
      await syncUserState(credential.user);
      attachProfileListener(credential.user, false);
    },
    [attachProfileListener, syncUserState]
  );

  const signUp = useCallback(
    async (teacherName: string, email: string, password: string) => {
      if (!appSettings.allowSignup) {
        throw new Error(
          "Teacher self-registration is currently disabled by your administrator."
        );
      }

      isSigningUpRef.current = true;

      try {
        await configureAuthPersistence(true);
        const trimmedName = teacherName.trim();
        const trimmedEmail = email.trim().toLowerCase();

        const credential = await createUserWithEmailAndPassword(
          auth,
          trimmedEmail,
          password
        );

        try {
          await updateProfile(credential.user, {
            displayName: trimmedName,
          });

          await saveUserProfile({
            uid: credential.user.uid,
            name: trimmedName,
            email: credential.user.email ?? trimmedEmail,
            role: DEFAULT_ROLE,
          });

          await credential.user.reload();
          const updatedUser = auth.currentUser ?? credential.user;
          const fetchedProfile = await getUserProfile(updatedUser.uid).catch(
            () => null
          );
          const resolvedRole = await resolveUserRole(
            updatedUser,
            fetchedProfile
          );

          setUser(updatedUser);
          setUserProfile(
            fetchedProfile ?? {
              uid: updatedUser.uid,
              name: trimmedName,
              email: updatedUser.email ?? trimmedEmail,
              role: resolvedRole,
              approvalStatus: "pending",
              isActive: false,
              createdAt: null,
              updatedAt: null,
            }
          );
          setDisplayName(
            fetchedProfile?.name || updatedUser.displayName || trimmedName
          );
          setRole(resolvedRole);
          attachProfileListener(updatedUser, false);
        } catch (error) {
          // Roll back auth user if Firestore save fails so signup can be retried cleanly
          await deleteUser(credential.user).catch(() =>
            firebaseSignOut(auth).catch(() => {})
          );
          throw error;
        }
      } finally {
        isSigningUpRef.current = false;
      }
    },
    [appSettings.allowSignup, attachProfileListener]
  );

  const updateDisplayName = useCallback(async (teacherName: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      throw new Error("No authenticated user found.");
    }
    const trimmedName = teacherName.trim();
    await updateProfile(currentUser, {
      displayName: trimmedName,
    });
    await updateUserProfileName(currentUser.uid, trimmedName, currentUser.email);
    await currentUser.reload();
    const updatedUser = auth.currentUser ?? currentUser;
    const fetchedProfile = await getUserProfile(updatedUser.uid).catch(
      () => null
    );
    const resolvedRole = await resolveUserRole(updatedUser, fetchedProfile);

    setUser(updatedUser);
    setUserProfile((prev) =>
      fetchedProfile ??
      (prev
        ? { ...prev, name: trimmedName }
        : {
            uid: updatedUser.uid,
            name: trimmedName,
            email: updatedUser.email ?? "",
            role: resolvedRole,
            approvalStatus: "pending",
            isActive: false,
            createdAt: null,
            updatedAt: null,
          })
    );
    setDisplayName(
      fetchedProfile?.name || updatedUser.displayName || trimmedName
    );
    setRole(resolvedRole);
  }, []);

  const refreshUserProfile = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setUserProfile(null);
      return null;
    }

    const fetchedProfile = await getUserProfile(currentUser.uid);
    const resolvedRole = await resolveUserRole(currentUser, fetchedProfile);
    setUserProfile(fetchedProfile);
    setDisplayName(fetchedProfile?.name || currentUser.displayName || null);
    setRole(resolvedRole);
    return fetchedProfile;
  }, []);

  const resetPassword = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const signOut = useCallback(async () => {
    detachProfileListener();
    await firebaseSignOut(auth);
    setUser(null);
    setUserProfile(null);
    setDisplayName(null);
    setRole(DEFAULT_ROLE);
  }, [detachProfileListener]);

  const avatarUrl = getUserAvatarUrl({
    uid: user?.uid,
    email: userProfile?.email || user?.email,
    name: userProfile?.name || displayName || user?.displayName,
  });

  const approvalStatus: ApprovalStatus =
    userProfile?.approvalStatus ?? (role === "admin" ? "approved" : "pending");
  const isActive = userProfile?.isActive ?? false;
  const isTeacherApproved = Boolean(
    user &&
      role === "teacher" &&
      userProfile?.approvalStatus === "approved" &&
      userProfile?.isActive === true
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        userProfile,
        displayName,
        avatarUrl,
        role,
        approvalStatus,
        isActive,
        isTeacherApproved,
        appSettings,
        isInitializing,
        signIn,
        signUp,
        updateDisplayName,
        refreshUserProfile,
        resetPassword,
        signOut,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider.");
  }
  return context;
}
