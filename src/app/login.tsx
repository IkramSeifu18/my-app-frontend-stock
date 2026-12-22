import {
  apiRequest,
  clearAuthTokens,
  getDataSource,
  setAuthTokens,
  setDataSource,
} from '@/constants/api';

import { useAuth } from '@/hooks/use-auth';
import { Ionicons } from '@expo/vector-icons';
import { Link, router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';

import { useEffect, useRef, useState, type ComponentRef } from 'react';

import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function LoginScreen() {
  const [workspaceCode, setWorkspaceCode] = useState('');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');

  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [credentialsLoaded, setCredentialsLoaded] = useState(false);
  const [source, setSource] = useState<'api' | 'local'>(getDataSource());

  const usernameRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);

  const { setUser } = useAuth();

  useEffect(() => {
    const loadCredentials = async () => {
      try {
        const [savedWorkspace, savedUsername, savedPassword] =
          await Promise.all([
            SecureStore.getItemAsync('robotech_workspace'),
            SecureStore.getItemAsync('robotech_username'),
            SecureStore.getItemAsync('robotech_password'),
          ]);

        setWorkspaceCode(savedWorkspace ?? '');
        setUsername(savedUsername ?? '');
        setPassword(savedPassword ?? '');
      } catch (error) {
        console.log('Could not load saved credentials:', error);
      } finally {
        setCredentialsLoaded(true);
      }
    };

    loadCredentials();
  }, []);

  const toggleSource = () => {
    const next = source === 'api' ? 'local' : 'api';
    setDataSource(next);
    setSource(next);
  };

  const handleLogin = async () => {
    if (isLoading || !credentialsLoaded) return;

    // 1. Local Mock mode: allow instant sign-in without requiring typed credentials
    if (getDataSource() === 'local') {
      setIsLoading(true);
      try {
        await clearAuthTokens();
        await apiRequest('/login', 'POST', {
          username: username.trim() || 'tizazmail@gmail.com',
          password: password || 'mock',
        });
        const meResponse = await apiRequest('/me', 'GET');
        setUser(meResponse?.data ?? null);
        router.replace('/(tabs)');
      } catch (error) {
        Alert.alert(
          'Mock Login Error',
          error instanceof Error ? error.message : String(error)
        );
      } finally {
        setIsLoading(false);
      }
      return;
    }

    // 2. Live API mode: require username & password
    if (!username.trim() || !password.trim()) {
      Alert.alert(
        'Missing information',
        'Please enter your username and password.'
      );
      return;
    }

    setIsLoading(true);

    try {
      await clearAuthTokens();
      setUser(null);

      // STEP 1: Login
      const result = await apiRequest('/login', 'POST', {
        username: username.trim(),
        password,
        ...(workspaceCode.trim() && {
          workspace_code: workspaceCode.trim(),
        }),
      });

      // STEP 2: Save tokens if returned (supports both Bearer token & cookie sessions)
      const access = result?.data?.access_token;
      const refresh = result?.data?.refresh_token;

      if (access && refresh) {
        await setAuthTokens(access, refresh);
      } else if (access) {
        await setAuthTokens(access, '');
      }

      // STEP 3: Save login credentials securely
      await Promise.all([
        SecureStore.setItemAsync('robotech_workspace', workspaceCode.trim()),
        SecureStore.setItemAsync('robotech_username', username.trim()),
        SecureStore.setItemAsync('robotech_password', password),
      ]);

      // STEP 4: Load user profile from /me
      try {
        const response = await apiRequest('/me', 'GET');
        const userData = response?.data;

        if (
          userData &&
          typeof userData === 'object' &&
          !Array.isArray(userData)
        ) {
          setUser(userData);
        }
      } catch (profileError) {
        console.log(
          'Profile unavailable, continuing to dashboard:',
          profileError
        );
      }

      router.replace('/(tabs)');
    } catch (error) {
      await clearAuthTokens();
      setUser(null);

      Alert.alert(
        'Login failed',
        error instanceof Error ? error.message : String(error)
      );
    } finally {
      setIsLoading(false);
    }
  };

  const handleSkipLogin = async () => {
    try {
      await clearAuthTokens();

      if (getDataSource() === 'local') {
        const meResponse = await apiRequest('/me', 'GET');
        setUser(meResponse?.data ?? null);
      } else {
        setUser(null);
      }

      router.replace('/(tabs)');
    } catch (error) {
      Alert.alert(
        'Error',
        error instanceof Error ? error.message : 'Could not skip login.'
      );
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <KeyboardAvoidingView
        style={styles.keyboardView}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.header}>
            <View style={styles.logo}>
              <Ionicons name="layers-outline" size={30} color="#0F172A" />
              <Text style={styles.logoText}>Inventory</Text>
            </View>

            <Text style={styles.title}>Welcome back</Text>

            <Text style={styles.subtitle}>
              Enter your i hate credentials to access your account
            </Text>
          </View>

          <View style={styles.form}>
            {/* Workspace Code */}
            <View style={styles.inputGroup}>
              <View style={styles.labelRow}>
                <Text style={styles.label}>Workspace Code</Text>
                <Text style={styles.optional}>(Optional if using Email)</Text>
              </View>

              <TextInput
                style={styles.input}
                placeholder="e.g. bravo-tissue"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                returnKeyType="next"
                onSubmitEditing={() => usernameRef.current?.focus()}
                value={workspaceCode}
                onChangeText={setWorkspaceCode}
                editable={!isLoading}
              />
            </View>

            {/* Username */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Username</Text>

              <TextInput
                ref={usernameRef}
                style={styles.input}
                placeholder="Enter your username"
                placeholderTextColor="#94A3B8"
                autoCapitalize="none"
                autoCorrect={false}
                keyboardType="email-address"
                returnKeyType="next"
                onSubmitEditing={() => passwordRef.current?.focus()}
                value={username}
                onChangeText={setUsername}
                editable={!isLoading}
              />
            </View>

            {/* Password */}
            <View style={styles.inputGroup}>
              <Text style={styles.label}>Password</Text>

              <View style={styles.passwordContainer}>
                <TextInput
                  ref={passwordRef}
                  style={styles.passwordInput}
                  placeholder="Enter your password"
                  placeholderTextColor="#94A3B8"
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  returnKeyType="done"
                  onSubmitEditing={handleLogin}
                  value={password}
                  onChangeText={setPassword}
                  editable={!isLoading}
                />

                <TouchableOpacity
                  style={styles.eyeButton}
                  onPress={() => setShowPassword(!showPassword)}
                >
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={21}
                    color="#64748B"
                  />
                </TouchableOpacity>
              </View>
            </View>

            {/* Sign In */}
            <TouchableOpacity
              style={[styles.signInButton, isLoading && styles.disabledButton]}
              onPress={handleLogin}
              disabled={isLoading || !credentialsLoaded}
            >
              {isLoading ? (
                <ActivityIndicator color="#FFFFFF" />
              ) : (
                <Text style={styles.buttonText}>Sign In</Text>
              )}
            </TouchableOpacity>

            {/* Development bypass */}
            <TouchableOpacity
              style={styles.devButton}
              onPress={handleSkipLogin}
              disabled={isLoading}
            >
              <Text style={styles.devButtonText}>Skip Login (Development)</Text>
            </TouchableOpacity>

            {/* Quick Data Source Toggle */}
            <TouchableOpacity
              style={[
                styles.sourceButton,
                source === 'local' && styles.sourceButtonLocal,
              ]}
              onPress={toggleSource}
              disabled={isLoading}
            >
              <Ionicons
                name={source === 'api' ? 'cloud-outline' : 'folder-outline'}
                size={16}
                color={source === 'api' ? '#0369A1' : '#92400E'}
              />
              <Text
                style={[
                  styles.sourceButtonText,
                  source === 'local' && styles.sourceButtonTextLocal,
                ]}
              >
                Source: {source === 'api' ? 'Live API' : 'Local Mock'}
              </Text>
            </TouchableOpacity>
          </View>

          <View style={styles.footer}>
            <Text style={styles.footerText}>
              Don't have an account?{' '}
              <Link href="/register" style={styles.registerLink}>
                Register here
              </Link>
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  keyboardView: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 28,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginTop: 40,
  },
  logo: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  logoText: {
    fontSize: 22,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
    marginTop: 10,
  },
  subtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 12,
    textAlign: 'center',
  },
  form: {
    marginTop: 28,
  },
  inputGroup: {
    marginBottom: 18,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 6,
  },
  label: {
    fontSize: 14,
    color: '#334155',
    marginBottom: 6,
  },
  optional: {
    fontSize: 12,
    color: '#64748B',
  },
  input: {
    height: 44,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#0F172A',
  },
  passwordContainer: {
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
  },
  passwordInput: {
    flex: 1,
    height: '100%',
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#0F172A',
  },
  eyeButton: {
    height: '100%',
    width: 45,
    alignItems: 'center',
    justifyContent: 'center',
  },
  signInButton: {
    height: 44,
    backgroundColor: '#2563EB',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    elevation: 2,
  },
  disabledButton: {
    opacity: 0.65,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  devButton: {
    marginTop: 14,
    height: 44,
    borderWidth: 1,
    borderColor: '#2563EB',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
  },
  devButtonText: {
    color: '#2563EB',
    fontSize: 14,
    fontWeight: '600',
  },
  sourceButton: {
    marginTop: 12,
    height: 38,
    borderRadius: 9,
    backgroundColor: '#E0F2FE',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  sourceButtonLocal: {
    backgroundColor: '#FEF3C7',
  },
  sourceButtonText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0369A1',
  },
  sourceButtonTextLocal: {
    color: '#92400E',
  },
  footer: {
    alignItems: 'center',
    marginTop: 24,
  },
  footerText: {
    fontSize: 14,
    color: '#64748B',
  },
  registerLink: {
    color: '#2563EB',
    textDecorationLine: 'underline',
  },
});