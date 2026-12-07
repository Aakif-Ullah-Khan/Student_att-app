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
import { isOfflineNetworkError } from "@/lib/authErrors";
import { getUserAvatarUrl } from "@/lib/avatar";
import {
  checkInternetReachability,
  reportNetworkOffline,
  subscribeNetworkStatus,
} from "@/lib/networkStatus";
import {
  clearCachedUserProfile,
  loadCachedAppSettings,
  loadCachedUserProfile,
  saveCachedAppSettings,
  saveCachedUserProfile,
  type ProfileNameSyncJob,
} from "@/lib/offlineStorage";
import { DEFAULT_ROLE, formatRoleLabel, type UserRole } from "@/lib/roles";
import {
  DEFAULT_APP_SETTINGS,
  subscribeAppSettings,
  type AppControlSettings,
} from "@/lib/settingsService";
import {
  flushSyncOutbox,
  getOutboxSnapshot,
  hydrateSyncOutbox,
  removeSyncQueueItem,
  subscribeSyncOutbox,
  upsertSyncQueueItem,
} from "@/lib/syncQueue";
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
  isOnline: boolean;
  hasPendingProfileSync: boolean;
  signIn: (email: string, password: string, rememberMe?: boolean) => Promise<void>;
  signUp: (teacherName: string, email: string, password: string) => Promise<void>;
  updateDisplayName: (teacherName: string) => Promise<{ queuedOffline: boolean }>;
  refreshUserProfile: () => Promise<UserProfile | null>;
  resetPassword: (email: string) => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function applyQueuedNameIfPending(
  uid: string,
  profile: UserProfile | null
): UserProfile | null {
  if (!profile) return null;
  const queued = getOutboxSnapshot(uid).find(
    (item): item is ProfileNameSyncJob =>
      item.type === "profile_name" &&
      (item.status === "pending" || item.status === "syncing")
  );
  if (!queued) {
    return profile;
  }
  return {
    ...profile,
    name: queued.name,
  };
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [userProfile, setUserProfile] = useState<UserProfile | null>(null);
  const [displayName, setDisplayName] = useState<string | null>(null);
  const [role, setRole] = useState<UserRole>(DEFAULT_ROLE);
  const [appSettings, setAppSettings] =
    useState<AppControlSettings>(DEFAULT_APP_SETTINGS);
  const [isInitializing, setIsInitializing] = useState(true);
  const [isOnline, setIsOnline] = useState(true);
  const [hasPendingProfileSync, setHasPendingProfileSync] = useState(false);

  const isSigningUpRef = useRef(false);
  const isMountedRef = useRef(true);
  const hasLiveSettingsRef = useRef(false);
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
        async (liveProfile, meta) => {
          if (!liveProfile && meta.fromCache) {
            if (isMountedRef.current && markReadyOnFirstSnapshot) {
              setIsInitializing(false);
            }
            return;
          }

          if (!liveProfile && !meta.fromCache) {
            await clearCachedUserProfile(targetUid);
          }

          const effectiveProfile = applyQueuedNameIfPending(
            targetUid,
            liveProfile
          );
          const resolvedRole = await resolveUserRole(
            firebaseUser,
            effectiveProfile
          );
          if (!isMountedRef.current || auth.currentUser?.uid !== targetUid) {
            return;
          }

          if (effectiveProfile) {
            void saveCachedUserProfile(targetUid, effectiveProfile);
          }

          setUser(auth.currentUser ?? firebaseUser);
          setUserProfile(effectiveProfile);
          setDisplayName(
            effectiveProfile?.name || firebaseUser.displayName || null
          );
          setRole(resolvedRole);

          if (markReadyOnFirstSnapshot) {
            setIsInitializing(false);
          }
        },
        async (error) => {
          if (isOfflineNetworkError(error)) {
            reportNetworkOffline();
          }

          const cached = await loadCachedUserProfile(targetUid);
          const effectiveProfile = applyQueuedNameIfPending(targetUid, cached);
          const resolvedRole = await resolveUserRole(
            firebaseUser,
            effectiveProfile
          );
          if (!isMountedRef.current || auth.currentUser?.uid !== targetUid) {
            return;
          }

          if (effectiveProfile) {
            setUserProfile((prev) => prev ?? effectiveProfile);
            setDisplayName(
              (prev) =>
                prev || effectiveProfile.name || firebaseUser.displayName || null
            );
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
      ? await getUserProfile(firebaseUser.uid).catch(async () =>
          loadCachedUserProfile(firebaseUser.uid)
        )
      : null;
    const effectiveProfile = firebaseUser
      ? applyQueuedNameIfPending(firebaseUser.uid, fetchedProfile)
      : null;
    const resolvedRole = await resolveUserRole(firebaseUser, effectiveProfile);

    if (firebaseUser && effectiveProfile) {
      await saveCachedUserProfile(firebaseUser.uid, effectiveProfile);
    }

    if (!isMountedRef.current) {
      return;
    }

    setUser(firebaseUser);
    setUserProfile(effectiveProfile);
    setDisplayName(
      effectiveProfile?.name || firebaseUser?.displayName || null
    );
    setRole(resolvedRole);
  }, []);

  useEffect(() => {
    isMountedRef.current = true;
    void getAnalyticsInstance();
    void checkInternetReachability();

    const unsubNetwork = subscribeNetworkStatus((snapshot) => {
      if (isMountedRef.current) {
        setIsOnline(snapshot.isOnline);
      }
    });

    void loadCachedAppSettings().then((cached) => {
      if (isMountedRef.current && cached && !hasLiveSettingsRef.current) {
        setAppSettings(cached);
      }
    });

    const unsubSettings = subscribeAppSettings((nextSettings) => {
      hasLiveSettingsRef.current = true;
      void saveCachedAppSettings(nextSettings);
      if (isMountedRef.current) {
        setAppSettings(nextSettings);
      }
    });

    const unsubAuth = onAuthStateChanged(auth, async (firebaseUser) => {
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
        setHasPendingProfileSync(false);
        setIsInitializing(false);
        return;
      }

      await hydrateSyncOutbox(firebaseUser.uid);
      const cachedProfile = applyQueuedNameIfPending(
        firebaseUser.uid,
        await loadCachedUserProfile(firebaseUser.uid)
      );

      if (!isMountedRef.current || auth.currentUser?.uid !== firebaseUser.uid) {
        return;
      }

      if (cachedProfile) {
        const cachedRole = await resolveUserRole(firebaseUser, cachedProfile);
        if (!isMountedRef.current || auth.currentUser?.uid !== firebaseUser.uid) {
          return;
        }
        setUser(firebaseUser);
        setUserProfile(cachedProfile);
        setDisplayName(cachedProfile.name || firebaseUser.displayName || null);
        setRole(cachedRole);
        setIsInitializing(false);
        attachProfileListener(firebaseUser, false);
        return;
      }

      setUser(firebaseUser);
      setDisplayName((prev) => prev || firebaseUser.displayName || null);
      attachProfileListener(firebaseUser, true);
    });

    return () => {
      isMountedRef.current = false;
      detachProfileListener();
      unsubNetwork();
      unsubSettings();
      unsubAuth();
    };
  }, [attachProfileListener, detachProfileListener]);

  const currentUid = user?.uid ?? "";

  useEffect(() => {
    if (!currentUid) {
      return;
    }

    const unsubOutbox = subscribeSyncOutbox(currentUid, (items) => {
      if (!isMountedRef.current) return;
      const hasProfileJob = items.some(
        (item) =>
          item.type === "profile_name" &&
          (item.status === "pending" || item.status === "syncing")
      );
      setHasPendingProfileSync(hasProfileJob);
    });

    return () => {
      unsubOutbox();
    };
  }, [currentUid]);

  useEffect(() => {
    if (!currentUid || !isOnline || !hasPendingProfileSync) {
      return;
    }
    void flushSyncOutbox(currentUid);
  }, [currentUid, hasPendingProfileSync, isOnline]);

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

          const finalSignUpProfile: UserProfile = fetchedProfile ?? {
            uid: updatedUser.uid,
            name: trimmedName,
            email: updatedUser.email ?? trimmedEmail,
            role: resolvedRole,
            approvalStatus: "pending",
            isActive: false,
            createdAt: null,
            updatedAt: null,
          };

          await saveCachedUserProfile(updatedUser.uid, finalSignUpProfile);
          setUser(updatedUser);
          setUserProfile(finalSignUpProfile);
          setDisplayName(
            finalSignUpProfile.name || updatedUser.displayName || trimmedName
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

  const updateDisplayName = useCallback(
    async (teacherName: string): Promise<{ queuedOffline: boolean }> => {
      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error("No authenticated user found.");
      }

      const trimmedName = teacherName.trim();
      const targetUid = currentUser.uid;
      const baseProfile: UserProfile = userProfile ?? {
        uid: targetUid,
        name: trimmedName,
        email: currentUser.email ?? "",
        role,
        approvalStatus: role === "admin" ? "approved" : "pending",
        isActive: role === "admin",
        createdAt: null,
        updatedAt: null,
      };
      const optimisticProfile: UserProfile = {
        ...baseProfile,
        name: trimmedName,
      };

      setUserProfile(optimisticProfile);
      setDisplayName(trimmedName);
      await saveCachedUserProfile(targetUid, optimisticProfile);

      const now = Date.now();
      const jobId = `profile_name_${targetUid}`;
      const job: ProfileNameSyncJob = {
        id: jobId,
        type: "profile_name",
        teacherUid: targetUid,
        name: trimmedName,
        email: currentUser.email,
        queuedAt: now,
        updatedAt: now,
        attempts: 0,
        status: "pending",
        lastError: null,
      };

      await upsertSyncQueueItem(targetUid, job);

      const reachable = isOnline ? await checkInternetReachability() : false;
      if (!reachable) {
        return { queuedOffline: true };
      }

      try {
        await updateProfile(currentUser, {
          displayName: trimmedName,
        });
        await updateUserProfileName(targetUid, trimmedName, currentUser.email);
        await currentUser.reload();
        await removeSyncQueueItem(targetUid, jobId);

        const updatedUser = auth.currentUser ?? currentUser;
        const fetchedProfile = await getUserProfile(updatedUser.uid).catch(
          () => null
        );
        const finalProfile = fetchedProfile ?? optimisticProfile;
        const resolvedRole = await resolveUserRole(updatedUser, finalProfile);

        await saveCachedUserProfile(targetUid, finalProfile);
        setUser(updatedUser);
        setUserProfile(finalProfile);
        setDisplayName(
          finalProfile.name || updatedUser.displayName || trimmedName
        );
        setRole(resolvedRole);

        return { queuedOffline: false };
      } catch (error) {
        if (isOfflineNetworkError(error)) {
          reportNetworkOffline();
          return { queuedOffline: true };
        }
        await removeSyncQueueItem(targetUid, jobId);
        throw error;
      }
    },
    [isOnline, role, userProfile]
  );

  const refreshUserProfile = useCallback(async () => {
    const currentUser = auth.currentUser;
    if (!currentUser) {
      setUserProfile(null);
      return null;
    }

    const fetchedProfile = await getUserProfile(currentUser.uid);
    const effectiveProfile = applyQueuedNameIfPending(
      currentUser.uid,
      fetchedProfile
    );
    const resolvedRole = await resolveUserRole(currentUser, effectiveProfile);
    if (effectiveProfile) {
      await saveCachedUserProfile(currentUser.uid, effectiveProfile);
    }
    setUserProfile(effectiveProfile);
    setDisplayName(
      effectiveProfile?.name || currentUser.displayName || null
    );
    setRole(resolvedRole);
    return effectiveProfile;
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
    setHasPendingProfileSync(false);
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
        isOnline,
        hasPendingProfileSync,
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
