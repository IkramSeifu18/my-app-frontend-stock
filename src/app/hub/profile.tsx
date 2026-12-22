import { apiRequest } from '@/constants/api';
import { useThemeContext, type ThemeChoice } from '@/context/theme-context';
import { useAuth } from '@/hooks/use-auth';
import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Linking,
  Modal,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableWithoutFeedback,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

type ProfileTab = 'profile' | 'appearance' | 'security' | 'notification';

type NotificationItem = {
  id: string;
  title: string;
  message: string;
  type: string;
  is_read: boolean;
  created_at: string;
};

const TAB_ITEMS: { key: ProfileTab; label: string; headerTitle: string }[] = [
  { key: 'profile', label: 'Profile', headerTitle: 'Profile' },
  { key: 'appearance', label: 'Appearance', headerTitle: 'Appearance' },
  { key: 'security', label: 'Security', headerTitle: 'Security' },
  { key: 'notification', label: 'Notification', headerTitle: 'Notification' },
];

const formatRelativeDate = (raw: string): string => {
  if (!raw) return '';
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return raw;
  return parsed.toLocaleDateString('en-US', {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
  });
};

export default function HubProfileScreen() {
  const { user } = useAuth();
  const { theme, setTheme } = useThemeContext();
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        bg: '#020617',
        card: '#0F172A',
        border: '#1E293B',
        text: '#F8FAFC',
        label: '#CBD5E1',
        muted: '#94A3B8',
        inputBg: '#020617',
        inputBorder: '#334155',
        readOnlyBg: '#0B1220',
        readOnlyText: '#94A3B8',
        tileBg: '#1E293B',
        notifDivider: '#1E293B',
        notifBody: '#CBD5E1',
        backdrop: 'rgba(2, 6, 23, 0.72)',
      }
    : {
        bg: '#F8FAFC',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        label: '#334155',
        muted: '#64748B',
        inputBg: '#FFFFFF',
        inputBorder: '#CBD5E1',
        readOnlyBg: '#F8FAFC',
        readOnlyText: '#475569',
        tileBg: '#F1F5F9',
        notifDivider: '#F1F5F9',
        notifBody: '#475569',
        backdrop: 'rgba(15, 23, 42, 0.45)',
      };

  const [activeTab, setActiveTab] = useState<ProfileTab>('profile');
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Profile Tab Form State (prefilled from GET /me)
  const [fullName, setFullName] = useState('');
  const [organizationName, setOrganizationName] = useState('');
  const [emailAddress, setEmailAddress] = useState('');
  const [savingProfile, setSavingProfile] = useState(false);

  // Appearance Tab State
  const [selectedTheme, setSelectedTheme] = useState<ThemeChoice>(theme);
  const [savingTheme, setSavingTheme] = useState(false);

  // Security Tab & Change Password Modal State
  const [passwordModalVisible, setPasswordModalVisible] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [updatingPassword, setUpdatingPassword] = useState(false);

  // Notification Tab State (Telegram + GET /notifications)
  const [telegramConnected, setTelegramConnected] = useState(false);
  const [connectingTelegram, setConnectingTelegram] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);

  useEffect(() => {
    setSelectedTheme(theme);
  }, [theme]);

  const applyUserFields = useCallback(
    (raw: Record<string, any> | null | undefined) => {
      if (!raw || typeof raw !== 'object') return;
      const fName = String(raw.first_name ?? '').trim();
      const lName = String(raw.last_name ?? '').trim();
      const combined = `${fName} ${lName}`.trim();
      const resolvedName = String(
        raw.full_name || raw.name || combined || ''
      ).trim();
      const resolvedOrg = String(
        raw.organization_name || raw.orginization_name || ''
      ).trim();
      const resolvedEmail = String(raw.email || raw.username || '').trim();

      if (resolvedName) setFullName(resolvedName);
      if (resolvedOrg) setOrganizationName(resolvedOrg);
      if (resolvedEmail) setEmailAddress(resolvedEmail);
    },
    []
  );

  const loadData = useCallback(
    async (isRefresh = false) => {
      try {
        if (isRefresh) {
          setRefreshing(true);
        } else {
          setLoadingProfile(true);
        }

        // Prefill immediately from auth context while GET /me resolves
        applyUserFields(user as Record<string, any>);

        const [meRes, notifRes, tgStatusRes] = await Promise.all([
          apiRequest('/me', 'GET').catch(() => null),
          apiRequest('/notifications', 'GET').catch(() => null),
          apiRequest('/users/telegram/status', 'GET').catch(() => null),
        ]);

        if (meRes?.data && typeof meRes.data === 'object') {
          applyUserFields(meRes.data);
        }

        const rawNotifs: any[] = Array.isArray(notifRes?.data)
          ? notifRes.data
          : [];
        setNotifications(
          rawNotifs.map((n: any, idx: number) => ({
            id: String(n?.id || `notif-${idx + 1}`),
            title: String(n?.title || 'Alert'),
            message: String(n?.message || ''),
            type: String(n?.type || 'info'),
            is_read: Boolean(n?.is_read),
            created_at: String(n?.created_at || ''),
          }))
        );

        const isEnabled = Boolean(
          tgStatusRes?.data?.enabled ??
            tgStatusRes?.data?.connected ??
            tgStatusRes?.data?.is_connected ??
            false
        );
        setTelegramConnected(isEnabled);
      } finally {
        setLoadingProfile(false);
        setRefreshing(false);
      }
    },
    [applyUserFields, user]
  );

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const handleSaveProfile = async () => {
    if (!fullName.trim()) {
      Alert.alert('Validation', 'Please enter your full name.');
      return;
    }
    try {
      setSavingProfile(true);
      await AsyncStorage.setItem(
        'cached_profile_overrides',
        JSON.stringify({
          full_name: fullName.trim(),
          organization_name: organizationName.trim(),
          email: emailAddress.trim(),
        })
      );
      Alert.alert('Saved', 'Your profile changes have been saved locally.');
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveTheme = async () => {
    try {
      setSavingTheme(true);
      await setTheme(selectedTheme);
      Alert.alert(
        'Appearance Updated',
        `Theme preference set to ${selectedTheme === 'light' ? 'Light' : 'Dark'}.`
      );
    } finally {
      setSavingTheme(false);
    }
  };

  const handleUpdatePassword = async () => {
    if (newPassword.length < 6) {
      Alert.alert(
        'Weak Password',
        'Please enter a new password with at least 6 characters.'
      );
      return;
    }
    if (newPassword !== confirmPassword) {
      Alert.alert('Mismatch', 'New password and confirm password do not match.');
      return;
    }

    try {
      setUpdatingPassword(true);
      // Temporary placeholder until backend change-password endpoint is added
      await new Promise((resolve) => setTimeout(resolve, 400));
      setPasswordModalVisible(false);
      setNewPassword('');
      setConfirmPassword('');
      Alert.alert(
        'Password Updated',
        'Password change request recorded. Connect the backend password endpoint once available.'
      );
    } finally {
      setUpdatingPassword(false);
    }
  };

  const handleConnectTelegram = async () => {
    try {
      setConnectingTelegram(true);
      const res = await apiRequest('/users/telegram/link', 'POST');

      const code = String(res?.data?.code || '').trim();
      const deepLink = String(
        res?.data?.deep_link || res?.data?.url || res?.data?.link || ''
      ).trim();

      if (deepLink) {
        Alert.alert(
          'Connect Telegram',
          code
            ? `Verification code: ${code}\nOpening Telegram bot to finish linking.`
            : 'Opening Telegram bot to finish linking.',
          [
            { text: 'Cancel', style: 'cancel' },
            {
              text: 'Open Telegram',
              onPress: () => {
                void Linking.openURL(deepLink);
              },
            },
          ]
        );
      } else {
        Alert.alert(
          'Telegram Alerts',
          code
            ? `Verification code: ${code}`
            : res?.message || 'Telegram verification code generated.'
        );
      }
      await loadData(true);
    } catch (err) {
      Alert.alert(
        'Telegram Error',
        err instanceof Error
          ? err.message
          : 'Could not generate Telegram link.'
      );
    } finally {
      setConnectingTelegram(false);
    }
  };

  const currentHeaderTitle =
    TAB_ITEMS.find((t) => t.key === activeTab)?.headerTitle || 'Profile';

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: palette.bg }]}>
      {/* Top Bar */}
      <View style={[styles.topBar, { backgroundColor: palette.bg }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>

        <Text style={[styles.topBarTitle, { color: palette.text }]}>
          {currentHeaderTitle}
        </Text>

        <View style={styles.topBarSpacer} />
      </View>

      {/* Segmented Navigation Bar: Profile | Appearance | Security | Notification */}
      <View style={styles.tabBarWrapper}>
        <View
          style={[
            styles.tabBar,
            { backgroundColor: palette.card, borderColor: palette.border },
          ]}
        >
          {TAB_ITEMS.map((tab) => {
            const isActive = activeTab === tab.key;
            return (
              <Pressable
                key={tab.key}
                style={[styles.tabPill, isActive && styles.tabPillActive]}
                onPress={() => setActiveTab(tab.key)}
              >
                <Text
                  style={[
                    styles.tabPillText,
                    { color: palette.muted },
                    isActive && styles.tabPillTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {tab.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void loadData(true)}
            tintColor="#2563EB"
          />
        }
      >
        {loadingProfile ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 32 }}
          />
        ) : (
          <>
            {/* TAB 1: PROFILE */}
            {activeTab === 'profile' && (
              <>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.fieldLabel, { color: palette.label }]}>
                    Full Name
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        backgroundColor: palette.inputBg,
                        borderColor: palette.inputBorder,
                        color: palette.text,
                      },
                    ]}
                    placeholder="Enter full name"
                    placeholderTextColor={palette.muted}
                    value={fullName}
                    onChangeText={setFullName}
                  />

                  <Text style={[styles.fieldLabel, { color: palette.label }]}>
                    Organization
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      styles.readOnlyInput,
                      {
                        backgroundColor: palette.readOnlyBg,
                        borderColor: palette.inputBorder,
                        color: palette.readOnlyText,
                      },
                    ]}
                    placeholder="Organization name"
                    placeholderTextColor={palette.muted}
                    value={organizationName}
                    editable={false}
                  />

                  <Text style={[styles.fieldLabel, { color: palette.label }]}>
                    Email Address
                  </Text>
                  <TextInput
                    style={[
                      styles.input,
                      {
                        marginBottom: 4,
                        backgroundColor: palette.inputBg,
                        borderColor: palette.inputBorder,
                        color: palette.text,
                      },
                    ]}
                    placeholder="name@example.com"
                    placeholderTextColor={palette.muted}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={emailAddress}
                    onChangeText={setEmailAddress}
                  />
                </View>

                <Pressable
                  style={[
                    styles.primaryBtn,
                    savingProfile && { opacity: 0.65 },
                  ]}
                  onPress={handleSaveProfile}
                  disabled={savingProfile}
                >
                  {savingProfile ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.primaryBtnText}>Save Changes</Text>
                  )}
                </Pressable>
              </>
            )}

            {/* TAB 2: APPEARANCE */}
            {activeTab === 'appearance' && (
              <>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Appearance
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.muted }]}>
                    Theme
                  </Text>

                  {/* Light Theme Option Card */}
                  <Pressable
                    style={[
                      styles.themeCardLight,
                      selectedTheme === 'light' && styles.themeCardSelected,
                    ]}
                    onPress={() => setSelectedTheme('light')}
                  >
                    <View style={styles.themePreviewHeader}>
                      <View style={styles.lightBarDark} />
                      <Text style={styles.lightThemeLabel}>Light</Text>
                    </View>
                    <View style={styles.lightBarMuted} />
                    <View style={styles.themeBlueBar} />
                  </Pressable>

                  {/* Dark Theme Option Card */}
                  <Pressable
                    style={[
                      styles.themeCardDark,
                      selectedTheme === 'dark' && styles.themeCardSelected,
                    ]}
                    onPress={() => setSelectedTheme('dark')}
                  >
                    <View style={styles.themePreviewHeader}>
                      <View style={styles.darkBarMuted} />
                      <Text style={styles.darkThemeLabel}>Dark</Text>
                    </View>
                    <View style={styles.darkBarSub} />
                    <View style={styles.themeBlueBar} />
                  </Pressable>
                </View>

                <Pressable
                  style={[
                    styles.primaryBtn,
                    savingTheme && { opacity: 0.65 },
                  ]}
                  onPress={handleSaveTheme}
                  disabled={savingTheme}
                >
                  <Text style={styles.primaryBtnText}>Save Changes</Text>
                </Pressable>
              </>
            )}

            {/* TAB 3: SECURITY */}
            {activeTab === 'security' && (
              <>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Security
                  </Text>

                  {/* Change Password Row */}
                  <Pressable
                    style={[
                      styles.securityActionTile,
                      { backgroundColor: palette.tileBg },
                    ]}
                    onPress={() => setPasswordModalVisible(true)}
                  >
                    <Ionicons name="key-outline" size={20} color="#2563EB" />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tileTitle, { color: palette.text }]}>
                        Change Password
                      </Text>
                      <Text style={[styles.tileSub, { color: palette.muted }]}>
                        Update your account password
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={palette.muted} />
                  </Pressable>

                  {/* Two-Factor Authentication Row */}
                  <Pressable
                    style={[
                      styles.securityActionTile,
                      { marginBottom: 0, backgroundColor: palette.tileBg },
                    ]}
                    onPress={() =>
                      Alert.alert(
                        'Two-Factor Authentication',
                        '2FA configuration will be enabled when backend 2FA endpoints are connected.'
                      )
                    }
                  >
                    <Ionicons
                      name="shield-outline"
                      size={20}
                      color="#2563EB"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tileTitle, { color: palette.text }]}>
                        Two-Factor Authentication
                      </Text>
                      <Text style={[styles.tileSub, { color: palette.muted }]}>
                        Add an extra layer of security
                      </Text>
                    </View>
                    <Ionicons name="open-outline" size={16} color={palette.muted} />
                  </Pressable>
                </View>

                {/* Active Sessions Card */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Active Sessions
                  </Text>
                  <View
                    style={[
                      styles.sessionTile,
                      { backgroundColor: palette.tileBg },
                    ]}
                  >
                    <Ionicons
                      name="shield-checkmark-outline"
                      size={20}
                      color="#2563EB"
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tileTitle, { color: palette.text }]}>
                        This is your current session
                      </Text>
                      <Text style={[styles.tileSub, { color: palette.muted }]}>
                        Expo Mobile App · Active now
                      </Text>
                    </View>
                  </View>
                </View>
              </>
            )}

            {/* TAB 4: NOTIFICATION */}
            {activeTab === 'notification' && (
              <>
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <View style={styles.notifHeaderRow}>
                    <Text style={[styles.cardTitle, { color: palette.text }]}>
                      Notification Preferences
                    </Text>

                    <Pressable
                      style={[
                        styles.connectBtn,
                        telegramConnected && styles.connectedBtn,
                        connectingTelegram && { opacity: 0.65 },
                      ]}
                      onPress={handleConnectTelegram}
                      disabled={connectingTelegram}
                    >
                      {connectingTelegram ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <>
                          <Ionicons
                            name="paper-plane-outline"
                            size={14}
                            color="#FFFFFF"
                          />
                          <Text style={styles.connectBtnText}>
                            {telegramConnected ? 'Connected' : 'Connect'}
                          </Text>
                        </>
                      )}
                    </Pressable>
                  </View>

                  <View style={styles.telegramRow}>
                    <Ionicons
                      name="paper-plane-outline"
                      size={20}
                      color={palette.text}
                      style={{ marginTop: 2 }}
                    />
                    <View style={{ flex: 1 }}>
                      <Text style={[styles.tileTitle, { color: palette.text }]}>
                        Telegram Alerts
                      </Text>
                      <Text style={[styles.tileSub, { color: palette.muted }]}>
                        Receive instant alerts for low inventory thresholds and
                        important system notifications directly in Telegram.
                      </Text>
                    </View>
                  </View>
                </View>

                {/* Recent Alerts from GET /notifications */}
                <View
                  style={[
                    styles.card,
                    { backgroundColor: palette.card, borderColor: palette.border },
                  ]}
                >
                  <Text style={[styles.cardTitle, { color: palette.text }]}>
                    Recent Alerts
                  </Text>
                  <Text style={[styles.cardSub, { color: palette.muted }]}>
                    Latest inventory notifications for your organization.
                  </Text>

                  {notifications.length === 0 ? (
                    <Text
                      style={[styles.emptyNotifText, { color: palette.muted }]}
                    >
                      No notifications yet.
                    </Text>
                  ) : (
                    <View style={styles.notifList}>
                      {notifications.map((item) => (
                        <View
                          key={item.id}
                          style={[
                            styles.notifItem,
                            { borderTopColor: palette.notifDivider },
                          ]}
                        >
                          <View style={styles.notifDot} />
                          <View style={{ flex: 1 }}>
                            <View style={styles.notifTopLine}>
                              <Text
                                style={[
                                  styles.notifTitle,
                                  { color: palette.text },
                                ]}
                                numberOfLines={1}
                              >
                                {item.title}
                              </Text>
                              <Text
                                style={[
                                  styles.notifDate,
                                  { color: palette.muted },
                                ]}
                              >
                                {formatRelativeDate(item.created_at)}
                              </Text>
                            </View>
                            <Text
                              style={[
                                styles.notifMsg,
                                { color: palette.notifBody },
                              ]}
                            >
                              {item.message}
                            </Text>
                          </View>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </>
            )}
          </>
        )}
      </ScrollView>

      {/* Change Password Modal */}
      <Modal
        visible={passwordModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => {
          if (!updatingPassword) setPasswordModalVisible(false);
        }}
      >
        <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
          <KeyboardAvoidingView
            style={[
              styles.modalBackdrop,
              { backgroundColor: palette.backdrop },
            ]}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <View
              style={[
                styles.passwordModalCard,
                {
                  backgroundColor: palette.card,
                  borderColor: palette.border,
                  borderWidth: isDark ? 1 : 0,
                },
              ]}
            >
              <Text style={[styles.modalTitle, { color: palette.text }]}>
                Change Password
              </Text>
              <Text style={[styles.modalSub, { color: palette.muted }]}>
                Enter and confirm your new password below
              </Text>

              <Text style={[styles.fieldLabel, { color: palette.label }]}>
                New Password
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inputBg,
                    borderColor: palette.inputBorder,
                    color: palette.text,
                  },
                ]}
                placeholder="Enter New Password"
                placeholderTextColor={palette.muted}
                secureTextEntry
                value={newPassword}
                onChangeText={setNewPassword}
                editable={!updatingPassword}
              />

              <Text style={[styles.fieldLabel, { color: palette.label }]}>
                Confirm Password
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: palette.inputBg,
                    borderColor: palette.inputBorder,
                    color: palette.text,
                  },
                ]}
                placeholder="Confirm New Password"
                placeholderTextColor={palette.muted}
                secureTextEntry
                value={confirmPassword}
                onChangeText={setConfirmPassword}
                editable={!updatingPassword}
              />

              <View style={styles.modalBtnRow}>
                <Pressable
                  style={[
                    styles.modalCancelBtn,
                    { borderColor: palette.border },
                  ]}
                  onPress={() => {
                    if (!updatingPassword) {
                      setPasswordModalVisible(false);
                      setNewPassword('');
                      setConfirmPassword('');
                    }
                  }}
                  disabled={updatingPassword}
                >
                  <Text
                    style={[
                      styles.modalCancelText,
                      { color: palette.notifBody },
                    ]}
                  >
                    Cancel
                  </Text>
                </Pressable>

                <Pressable
                  style={[
                    styles.modalConfirmBtn,
                    updatingPassword && { opacity: 0.65 },
                  ]}
                  onPress={handleUpdatePassword}
                  disabled={updatingPassword}
                >
                  {updatingPassword ? (
                    <ActivityIndicator size="small" color="#FFFFFF" />
                  ) : (
                    <Text style={styles.modalConfirmText}>
                      Update Password
                    </Text>
                  )}
                </Pressable>
              </View>
            </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 12,
    backgroundColor: '#F8FAFC',
  },
  backBtn: {
    width: 34,
    height: 34,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBarTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
    textAlign: 'center',
  },
  topBarSpacer: {
    width: 34,
  },
  tabBarWrapper: {
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  tabBar: {
    flexDirection: 'row',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 4,
    gap: 4,
  },
  tabPill: {
    flex: 1,
    height: 32,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  tabPillActive: {
    backgroundColor: '#2563EB',
  },
  tabPillText: {
    fontSize: 11,
    fontWeight: '600',
    color: '#64748B',
  },
  tabPillTextActive: {
    color: '#FFFFFF',
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingBottom: 48,
    gap: 14,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 16,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  cardSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  fieldLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 42,
    fontSize: 13,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    marginBottom: 14,
  },
  readOnlyInput: {
    backgroundColor: '#F8FAFC',
    color: '#475569',
  },
  primaryBtn: {
    alignSelf: 'center',
    minWidth: 150,
    height: 42,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    marginTop: 4,
  },
  primaryBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '600',
  },
  themeCardLight: {
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 14,
    padding: 14,
    gap: 8,
    marginBottom: 12,
  },
  themeCardDark: {
    backgroundColor: '#020617',
    borderWidth: 1.5,
    borderColor: '#1E293B',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  themeCardSelected: {
    borderColor: '#2563EB',
    borderWidth: 2,
  },
  themePreviewHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lightBarDark: {
    width: 44,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#0F172A',
  },
  lightBarMuted: {
    width: '65%',
    height: 10,
    borderRadius: 999,
    backgroundColor: '#E2E8F0',
  },
  darkBarMuted: {
    width: 44,
    height: 10,
    borderRadius: 999,
    backgroundColor: '#475569',
  },
  darkBarSub: {
    width: '65%',
    height: 10,
    borderRadius: 999,
    backgroundColor: '#334155',
  },
  themeBlueBar: {
    width: '100%',
    height: 14,
    borderRadius: 999,
    backgroundColor: '#2563EB',
    marginTop: 2,
  },
  lightThemeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
  },
  darkThemeLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#F8FAFC',
  },
  securityActionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 14,
    gap: 12,
    marginTop: 12,
    marginBottom: 10,
  },
  sessionTile: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#F1F5F9',
    borderRadius: 12,
    padding: 14,
    gap: 12,
    marginTop: 12,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  tileSub: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
    lineHeight: 16,
  },
  notifHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginBottom: 14,
  },
  connectBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingHorizontal: 12,
    height: 32,
    borderRadius: 8,
  },
  connectedBtn: {
    backgroundColor: '#16A34A',
  },
  connectBtnText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  telegramRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
  },
  emptyNotifText: {
    fontSize: 12,
    color: '#94A3B8',
    textAlign: 'center',
    paddingVertical: 16,
  },
  notifList: {
    gap: 10,
  },
  notifItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
  },
  notifDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#F59E0B',
    marginTop: 5,
  },
  notifTopLine: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  notifTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F172A',
    flex: 1,
  },
  notifDate: {
    fontSize: 10,
    color: '#94A3B8',
  },
  notifMsg: {
    fontSize: 11,
    color: '#475569',
    marginTop: 2,
    lineHeight: 16,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.45)',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  passwordModalCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 20,
  },
  modalTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  modalSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 16,
  },
  modalBtnRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 10,
    marginTop: 6,
  },
  modalCancelBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCancelText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#475569',
  },
  modalConfirmBtn: {
    height: 38,
    paddingHorizontal: 16,
    borderRadius: 8,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalConfirmText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});