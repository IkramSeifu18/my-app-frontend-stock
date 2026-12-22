import { useThemeContext } from '@/context/theme-context';
import { useAuth } from '@/hooks/use-auth';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

export default function HubScreen() {
  const { user } = useAuth();
  const { theme } = useThemeContext();
  const isDark = theme === 'dark';

  const palette = isDark
    ? {
        bg: '#020617',
        card: '#0F172A',
        border: '#1E293B',
        text: '#F8FAFC',
        muted: '#94A3B8',
        avatarRingBorder: '#3B82F6',
        avatarRingBg: 'rgba(37, 99, 235, 0.16)',
        avatarIcon: '#60A5FA',
        reportsBadge: 'rgba(22, 163, 74, 0.2)',
        reportsIcon: '#4ADE80',
        auditBadge: 'rgba(37, 99, 235, 0.2)',
        auditIcon: '#60A5FA',
        billingBadge: 'rgba(234, 88, 12, 0.2)',
        billingIcon: '#FB923C',
        teamBadge: 'rgba(225, 29, 72, 0.2)',
        teamIcon: '#FB7185',
      }
    : {
        bg: '#F8FAFC',
        card: '#FFFFFF',
        border: '#E2E8F0',
        text: '#0F172A',
        muted: '#64748B',
        avatarRingBorder: '#93C5FD',
        avatarRingBg: '#EFF6FF',
        avatarIcon: '#2563EB',
        reportsBadge: '#DCFCE7',
        reportsIcon: '#16A34A',
        auditBadge: '#DBEAFE',
        auditIcon: '#2563EB',
        billingBadge: '#FFEDD5',
        billingIcon: '#EA580C',
        teamBadge: '#FEE2E2',
        teamIcon: '#E11D48',
      };

  const userObj = (user && typeof user === 'object' ? user : {}) as Record<
    string,
    any
  >;

  const displayName =
    String(
      userObj.full_name ||
        userObj.name ||
        userObj.username ||
        'John Doe'
    ).trim() || 'John Doe';

  const displayHandle =
    String(
      userObj.username ||
        userObj.handle ||
        userObj.organization_name ||
        'demo'
    ).trim() || 'demo';

  const displayRole =
    String(userObj.role || userObj.role_name || 'Admin').trim() || 'Admin';

  return (
    <SafeAreaView
      edges={['top', 'left', 'right']}
      style={[styles.safeArea, { backgroundColor: palette.bg }]}
    >
      {/* Top Bar: Back Arrow + Centered "Hub" */}
      <View style={[styles.topBar, { backgroundColor: palette.bg }]}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color={palette.text} />
        </Pressable>

        <Text style={[styles.topBarTitle, { color: palette.text }]}>Hub</Text>

        <View style={styles.topBarSpacer} />
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {/* Profile Section */}
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Profile
        </Text>
        <Pressable
          style={({ pressed }) => [
            styles.profileCard,
            { backgroundColor: palette.card, borderColor: palette.border },
            pressed && { opacity: 0.85 },
          ]}
          onPress={() => router.push('/hub/profile')}
        >
          <View
            style={[
              styles.avatarRing,
              {
                borderColor: palette.avatarRingBorder,
                backgroundColor: palette.avatarRingBg,
              },
            ]}
          >
            <Ionicons
              name="person-outline"
              size={30}
              color={palette.avatarIcon}
            />
          </View>

          <View style={styles.profileInfo}>
            <Text
              style={[styles.profileName, { color: palette.text }]}
              numberOfLines={1}
            >
              {displayName}
            </Text>
            <Text
              style={[styles.profileHandle, { color: palette.muted }]}
              numberOfLines={1}
            >
              {displayHandle}
            </Text>
            <Text
              style={[styles.profileRole, { color: palette.text }]}
              numberOfLines={1}
            >
              {displayRole}
            </Text>
          </View>
        </Pressable>

        {/* Intelligence Section */}
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Intelligence
        </Text>
        <View style={styles.gridRow}>
          <Pressable
            style={({ pressed }) => [
              styles.toolCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => router.push('/hub/reports-history')}
          >
            <View
              style={[
                styles.toolIconBadge,
                { backgroundColor: palette.reportsBadge },
              ]}
            >
              <Ionicons
                name="bar-chart-outline"
                size={20}
                color={palette.reportsIcon}
              />
            </View>

            <Text
              style={[styles.toolTitle, { color: palette.text }]}
              numberOfLines={1}
            >
              Reports/History
            </Text>

            <View style={styles.cardFooterRight}>
              <View
                style={[
                  styles.arrowCircle,
                  { backgroundColor: palette.reportsBadge },
                ]}
              >
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={palette.reportsIcon}
                />
              </View>
            </View>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.toolCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => router.push('/hub/audit-logs')}
          >
            <View
              style={[
                styles.toolIconBadge,
                { backgroundColor: palette.auditBadge },
              ]}
            >
              <Ionicons
                name="time-outline"
                size={20}
                color={palette.auditIcon}
              />
            </View>

            <Text
              style={[styles.toolTitle, { color: palette.text }]}
              numberOfLines={1}
            >
              Audit Logs
            </Text>

            <View style={styles.cardFooterRight}>
              <View
                style={[
                  styles.arrowCircle,
                  { backgroundColor: palette.auditBadge },
                ]}
              >
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={palette.auditIcon}
                />
              </View>
            </View>
          </Pressable>
        </View>

        {/* Setting Section */}
        <Text style={[styles.sectionTitle, { color: palette.text }]}>
          Setting
        </Text>
        <View style={styles.gridRow}>
          <Pressable
            style={({ pressed }) => [
              styles.toolCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => router.push('/hub/billing')}
          >
            <View
              style={[
                styles.toolIconBadge,
                { backgroundColor: palette.billingBadge },
              ]}
            >
              <Ionicons
                name="card-outline"
                size={20}
                color={palette.billingIcon}
              />
            </View>

            <Text
              style={[styles.toolTitle, { color: palette.text }]}
              numberOfLines={1}
            >
              Billing & Subscription
            </Text>

            <View style={styles.cardFooterRight}>
              <View
                style={[
                  styles.arrowCircle,
                  { backgroundColor: palette.billingBadge },
                ]}
              >
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={palette.billingIcon}
                />
              </View>
            </View>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.toolCard,
              { backgroundColor: palette.card, borderColor: palette.border },
              pressed && { opacity: 0.85 },
            ]}
            onPress={() => router.push('/hub/team-management')}
          >
            <View
              style={[
                styles.toolIconBadge,
                { backgroundColor: palette.teamBadge },
              ]}
            >
              <Ionicons
                name="people-outline"
                size={20}
                color={palette.teamIcon}
              />
            </View>

            <Text
              style={[styles.toolTitle, { color: palette.text }]}
              numberOfLines={1}
            >
              Team Management
            </Text>

            <View style={styles.cardFooterRight}>
              <View
                style={[
                  styles.arrowCircle,
                  { backgroundColor: palette.teamBadge },
                ]}
              >
                <Ionicons
                  name="arrow-forward"
                  size={14}
                  color={palette.teamIcon}
                />
              </View>
            </View>
          </Pressable>
        </View>
      </ScrollView>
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
  scrollContent: {
    paddingHorizontal: 20,
    paddingTop: 4,
    paddingBottom: 48,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 14,
    marginBottom: 12,
  },
  profileCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 18,
    gap: 16,
  },
  avatarRing: {
    width: 66,
    height: 66,
    borderRadius: 33,
    borderWidth: 1.5,
    borderColor: '#93C5FD',
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  profileInfo: {
    flex: 1,
    gap: 2,
  },
  profileName: {
    fontSize: 17,
    fontWeight: '700',
    color: '#0F172A',
  },
  profileHandle: {
    fontSize: 13,
    color: '#64748B',
    marginTop: 2,
  },
  profileRole: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 4,
  },
  gridRow: {
    flexDirection: 'row',
    gap: 12,
  },
  toolCard: {
    flex: 1,
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    minHeight: 118,
    justifyContent: 'space-between',
  },
  toolIconBadge: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  toolTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
    marginTop: 10,
  },
  cardFooterRight: {
    alignItems: 'flex-end',
    marginTop: 12,
  },
  arrowCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
});