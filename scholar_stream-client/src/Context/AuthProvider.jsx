import React, { useState, useEffect, useRef } from 'react';
import axios from 'axios';
import { AuthContext } from './AuthContext';
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile
} from 'firebase/auth';
import { auth, isFirebaseConfigured } from '../Firebase/Firebase.init';

const googleProvider = new GoogleAuthProvider();
const API_URL = import.meta.env.VITE_API_URL || 'http://localhost:5000';
const LOCAL_AUTH_STORAGE_KEY = 'clarity_stream_auth';

const createLocalUser = (userData, token) => ({
  uid: userData.uid,
  email: userData.email,
  displayName: userData.name || userData.displayName || 'Student',
  photoURL: userData.photoURL || '',
  getIdToken: async () => token,
});

const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const preventAutoLoginRef = useRef(false);

  const setPreventAutoLogin = (value) => {
    preventAutoLoginRef.current = Boolean(value);
  };

  // REGISTER
  const registerUser = async (email, password, profile = {}) => {
    if (isFirebaseConfigured) {
      setPreventAutoLogin(true);
      setLoading(true);
      try {
        return await createUserWithEmailAndPassword(auth, email, password);
      } catch (error) {
        setLoading(false);
        throw error;
      }
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/register`, {
        name: profile.name || email.split('@')[0],
        email,
        password,
        photoURL: profile.photoURL || '',
      });
      return { user: res.data.user };
    } catch (error) {
      throw new Error(error?.response?.data?.message || error.message || 'Registration failed');
    } finally {
      setLoading(false);
    }
  };

  // LOGIN
  const signInUser = async (email, password) => {
    if (isFirebaseConfigured) {
      setLoading(true);
      try {
        return await signInWithEmailAndPassword(auth, email, password);
      } catch (error) {
        setLoading(false);
        throw error;
      }
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/login`, { email, password });
      const { user: userData, token } = res.data;
      const localUser = createLocalUser(userData, token);
      localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify({ user: userData, token }));
      setUser(localUser);
      return { user: localUser };
    } catch (error) {
      throw new Error(error?.response?.data?.message || error.message || 'Login failed');
    } finally {
      setLoading(false);
    }
  };

  // GOOGLE LOGIN
  const signInWithGoogle = async () => {
    if (isFirebaseConfigured) {
      setLoading(true);
      try {
        return await signInWithPopup(auth, googleProvider);
      } catch (error) {
        setLoading(false);
        throw error;
      }
    }

    setLoading(true);
    try {
      const res = await axios.post(`${API_URL}/auth/google`);
      const { user: userData, token } = res.data;
      const localUser = createLocalUser(userData, token);
      if (!preventAutoLoginRef.current) {
        localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify({ user: userData, token }));
        setUser(localUser);
      }
      return { user: localUser };
    } catch (error) {
      throw new Error(error?.response?.data?.message || error.message || 'Google login failed');
    } finally {
      setLoading(false);
    }
  };

  // LOGOUT
  const logOut = async () => {
    if (isFirebaseConfigured) {
      setLoading(true);
      try {
        return await signOut(auth);
      } finally {
        setLoading(false);
      }
    }

    localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
    setUser(null);
    setLoading(false);
  };

  // UPDATE PROFILE
  const updateUserProfile = async (profile) => {
    if (isFirebaseConfigured) {
      return updateProfile(auth.currentUser, profile);
    }

    const raw = localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      const updatedUser = {
        ...parsed.user,
        name: profile.displayName ?? parsed.user.name,
        photoURL: profile.photoURL ?? parsed.user.photoURL,
      };
      localStorage.setItem(LOCAL_AUTH_STORAGE_KEY, JSON.stringify({ user: updatedUser, token: parsed.token }));
      setUser(createLocalUser(updatedUser, parsed.token));
    }
  };

  // OBSERVE USER
  useEffect(() => {
    if (!isFirebaseConfigured) {
      try {
        const raw = localStorage.getItem(LOCAL_AUTH_STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed?.user && parsed?.token) {
            setUser(createLocalUser(parsed.user, parsed.token));
          }
        }
      } catch {
        localStorage.removeItem(LOCAL_AUTH_STORAGE_KEY);
      } finally {
        setLoading(false);
      }
      return;
    }

    const unSubscribe = onAuthStateChanged(auth, (currentUser) => {
      if (preventAutoLoginRef.current) {
        setUser(null);
        setLoading(false);
        return;
      }

      setUser(currentUser);
      setLoading(false);
    });

    return () => unSubscribe();
  }, []);

  const authInfo = {
    user,
    setUser,
    loading,
    isFirebaseConfigured,
    registerUser,
    signInUser,
    signInWithGoogle,
    logOut,
    updateUserProfile,
    setPreventAutoLogin
  };

  return (
    <AuthContext value={authInfo}>
      {children}
    </AuthContext>
  );
};

export default AuthProvider;
