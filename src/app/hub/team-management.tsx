import { apiRequest } from '@/constants/api';
import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
    ActivityIndicator,
    Alert,
    Keyboard,
    KeyboardAvoidingView,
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

type RoleOption = {
  id: string;
  name: string;
  description: string;
};

type TeamUser = {
  id: string;
  fullName: string;
  username: string;
  initials: string;
  status: string;
  roleLabel: string;
  joinedDate: string;
};

const formatRoleName = (raw?: string): string => {
  const clean = String(raw ?? '').trim();
  if (!clean) return 'No Role';
  return clean
    .split('_')
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1).toLowerCase())
    .join(' ');
};

const getInitials = (
  firstName: string,
  lastName: string,
  username: string
): string => {
  const f = firstName.trim();
  const l = lastName.trim();
  if (f && l) {
    return `${f[0]}${l[0]}`.toUpperCase();
  }
  const source = f || l || username.trim() || 'U';
  const parts = source.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return source.slice(0, 2).toUpperCase();
};

const formatJoinedDate = (raw: unknown): string => {
  if (!raw) return '—';
  const str = String(raw).trim();
  const parsed = new Date(str);
  if (Number.isNaN(parsed.getTime())) return str;
  return `${parsed.getMonth() + 1}/${parsed.getDate()}/${parsed.getFullYear()}`;
};

export default function TeamManagementScreen() {
  const [users, setUsers] = useState<TeamUser[]>([]);
  const [roles, setRoles] = useState<RoleOption[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  // Invite User Modal State (POST /invite)
  const [addModalVisible, setAddModalVisible] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [selectedRole, setSelectedRole] = useState<RoleOption | null>(null);
  const [roleDropdownOpen, setRoleDropdownOpen] = useState(false);
  const [sendingInvite, setSendingInvite] = useState(false);

  const loadData = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      const [rolesRes, usersRes] = await Promise.all([
        apiRequest('/roles', 'GET').catch(() => null),
        apiRequest('/users', 'GET').catch(() => null),
      ]);

      const rawRoles: any[] = Array.isArray(rolesRes?.data)
        ? rolesRes.data
        : Array.isArray(rolesRes)
          ? rolesRes
          : [];

      const mappedRoles: RoleOption[] = rawRoles.map((r: any) => ({
        id: String(r?.id || ''),
        name: String(r?.name || ''),
        description: String(r?.description || ''),
      }));
      setRoles(mappedRoles);

      const roleById = new Map<string, string>(
        mappedRoles.map((r) => [r.id, r.name])
      );

      const rawUsers: any[] = Array.isArray(usersRes?.data)
        ? usersRes.data
        : Array.isArray(usersRes?.data?.users)
          ? usersRes.data.users
          : Array.isArray(usersRes)
            ? usersRes
            : [];

      const mappedUsers: TeamUser[] = rawUsers.map((u: any, idx: number) => {
        const fName = String(u?.first_name || '').trim();
        const lName = String(u?.last_name || '').trim();
        const combinedName = `${fName} ${lName}`.trim();
        const uname = String(u?.username || 'user').trim();
        const fullName =
          String(
            u?.full_name || u?.name || combinedName || uname || `User ${idx + 1}`
          ).trim();

        const rawRole =
          u?.role?.name ||
          u?.role_name ||
          (typeof u?.role === 'string' ? u.role : '') ||
          (u?.role_id ? roleById.get(String(u.role_id)) : '') ||
          '';

        return {
          id: String(u?.id || `user-${idx + 1}`),
          fullName,
          username: uname,
          initials: getInitials(fName, lName, uname),
          status: String(u?.status || 'ACTIVE').trim().toUpperCase(),
          roleLabel: formatRoleName(rawRole),
          joinedDate: formatJoinedDate(u?.created_at || u?.joined_at),
        };
      });

      setUsers(mappedUsers);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    void loadData(false);
  }, [loadData]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.fullName.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        u.roleLabel.toLowerCase().includes(q) ||
        u.status.toLowerCase().includes(q)
    );
  }, [users, searchQuery]);

  const resetForm = () => {
    setInviteEmail('');
    setSelectedRole(null);
    setRoleDropdownOpen(false);
  };

  const handleInviteUser = async () => {
    if (!inviteEmail.trim()) {
      Alert.alert('Missing Email', 'Please enter the user’s email address.');
      return;
    }
    if (!selectedRole?.id) {
      Alert.alert('Missing Role', 'Please select a role to assign.');
      return;
    }

    try {
      setSendingInvite(true);
      await apiRequest('/invite', 'POST', {
        email: inviteEmail.trim(),
        role_id: selectedRole.id,
      });

      setAddModalVisible(false);
      resetForm();
      await loadData(true);
      Alert.alert(
        'Invitation Sent',
        `An invitation has been sent to ${inviteEmail.trim()}.`
      );
    } catch (err) {
      Alert.alert(
        'Invite Failed',
        err instanceof Error ? err.message : 'Could not send invitation.'
      );
    } finally {
      setSendingInvite(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      {/* Top Bar: Back Arrow + Centered "Settings" */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => router.back()}
          style={styles.backBtn}
          hitSlop={10}
          accessibilityLabel="Go back"
        >
          <Ionicons name="arrow-back" size={22} color="#0F172A" />
        </Pressable>

        <Text style={styles.topBarTitle}>Settings</Text>

        <View style={styles.topBarSpacer} />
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
        <Text style={styles.pageHeading}>Team Management</Text>
        <Text style={styles.pageSubtext}>
          Manage your organization&apos;s users and roles.
        </Text>

        {/* Search Bar */}
        <View style={styles.searchBox}>
          <Ionicons name="search" size={16} color="#94A3B8" />
          <TextInput
            style={styles.searchInput}
            placeholder="Search users..."
            placeholderTextColor="#94A3B8"
            value={searchQuery}
            onChangeText={setSearchQuery}
          />
          {searchQuery.length > 0 && (
            <Pressable onPress={() => setSearchQuery('')} hitSlop={8}>
              <Ionicons name="close-circle" size={16} color="#94A3B8" />
            </Pressable>
          )}
        </View>

        {/* Users Section Header */}
        <View style={styles.usersSectionHeader}>
          <Ionicons name="people-outline" size={18} color="#0F172A" />
          <Text style={styles.usersSectionTitle}>Users</Text>
        </View>
        <Text style={styles.usersSectionSub}>
          A list of all users in your organization.
        </Text>

        {loading ? (
          <ActivityIndicator
            size="large"
            color="#2563EB"
            style={{ marginTop: 32 }}
          />
        ) : filteredUsers.length === 0 ? (
          <Text style={styles.emptyText}>
            No team members found. Tap + Add User to invite one.
          </Text>
        ) : (
          <View style={styles.usersList}>
            {filteredUsers.map((member) => {
              const isActive = member.status === 'ACTIVE';
              const isUninitialized = member.status === 'UNINITIALIZED';

              return (
                <View key={member.id} style={styles.userCard}>
                  <View style={styles.initialsCircle}>
                    <Text style={styles.initialsText}>{member.initials}</Text>
                  </View>

                  <View style={styles.userMiddle}>
                    <Text style={styles.userFullName} numberOfLines={1}>
                      {member.fullName}
                    </Text>
                    <Text style={styles.userHandle} numberOfLines={1}>
                      {member.username}
                    </Text>

                    <View style={styles.badgeRoleRow}>
                      <View
                        style={[
                          styles.statusPill,
                          isActive
                            ? styles.statusPillActive
                            : isUninitialized
                              ? styles.statusPillPending
                              : styles.statusPillInactive,
                        ]}
                      >
                        <Text
                          style={[
                            styles.statusPillText,
                            isActive
                              ? styles.statusTextActive
                              : isUninitialized
                                ? styles.statusTextPending
                                : styles.statusTextInactive,
                          ]}
                        >
                          {member.status}
                        </Text>
                      </View>

                      <Text style={styles.roleText} numberOfLines={1}>
                        {member.roleLabel}
                      </Text>
                    </View>
                  </View>

                  <View style={styles.userRight}>
                    <Text style={styles.joinedLabel}>Joined</Text>
                    <Text style={styles.joinedDate}>{member.joinedDate}</Text>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Floating "+ Add User" Pill Button */}
      <Pressable
        style={({ pressed }) => [
          styles.fabBtn,
          pressed && { opacity: 0.85, transform: [{ scale: 0.98 }] },
        ]}
        onPress={() => setAddModalVisible(true)}
      >
        <Ionicons name="add" size={20} color="#FFFFFF" />
        <Text style={styles.fabBtnText}>Add User</Text>
      </Pressable>

      {/* Invite User Modal (POST /invite) */}
      <Modal
        visible={addModalVisible}
        animationType="slide"
        onRequestClose={() => {
          if (!sendingInvite) {
            setAddModalVisible(false);
            resetForm();
          }
        }}
      >
        <SafeAreaView style={styles.modalSafeArea}>
          <KeyboardAvoidingView
            style={{ flex: 1 }}
            behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
          >
            <TouchableWithoutFeedback onPress={Keyboard.dismiss}>
              <View style={{ flex: 1 }}>
                {/* Modal Top Bar */}
                <View style={styles.topBar}>
                  <Pressable
                    onPress={() => {
                      if (!sendingInvite) {
                        setAddModalVisible(false);
                        resetForm();
                      }
                    }}
                    style={styles.backBtn}
                    hitSlop={10}
                  >
                    <Ionicons name="arrow-back" size={22} color="#0F172A" />
                  </Pressable>

                  <Text style={styles.topBarTitle}>Team Management</Text>

                  <View style={styles.topBarSpacer} />
                </View>

                <ScrollView
                  showsVerticalScrollIndicator={false}
                  contentContainerStyle={styles.modalScrollContent}
                  keyboardShouldPersistTaps="handled"
                >
                  <Text style={styles.pageHeading}>Invite Team Member</Text>
                  <Text style={styles.pageSubtext}>
                    Send an invitation email and assign a role for your
                    organization.
                  </Text>

                  <Text style={styles.fieldLabel}>Email Address</Text>
                  <TextInput
                    style={styles.input}
                    placeholder="manager@robotech.et"
                    placeholderTextColor="#94A3B8"
                    keyboardType="email-address"
                    autoCapitalize="none"
                    value={inviteEmail}
                    onChangeText={setInviteEmail}
                    editable={!sendingInvite}
                  />

                  {/* Role Dropdown populated from GET /roles */}
                  <Text style={styles.fieldLabel}>Role</Text>
                  <Pressable
                    style={styles.roleSelectTrigger}
                    onPress={() => setRoleDropdownOpen((prev) => !prev)}
                    disabled={sendingInvite}
                  >
                    <Text
                      style={[
                        styles.roleSelectText,
                        !selectedRole && { color: '#94A3B8' },
                      ]}
                    >
                      {selectedRole
                        ? formatRoleName(selectedRole.name)
                        : 'Select A role'}
                    </Text>
                    <Ionicons
                      name={roleDropdownOpen ? 'chevron-up' : 'chevron-down'}
                      size={16}
                      color="#64748B"
                    />
                  </Pressable>

                  {roleDropdownOpen && (
                    <View style={styles.roleOptionsBox}>
                      {roles.length === 0 ? (
                        <Text style={styles.noRolesText}>
                          No roles available.
                        </Text>
                      ) : (
                        roles.map((role) => {
                          const isSelected = selectedRole?.id === role.id;
                          return (
                            <Pressable
                              key={role.id}
                              style={[
                                styles.roleOptionItem,
                                isSelected && styles.roleOptionItemActive,
                              ]}
                              onPress={() => {
                                setSelectedRole(role);
                                setRoleDropdownOpen(false);
                              }}
                            >
                              <View style={{ flex: 1 }}>
                                <Text
                                  style={[
                                    styles.roleOptionTitle,
                                    isSelected && { color: '#2563EB' },
                                  ]}
                                >
                                  {formatRoleName(role.name)}
                                </Text>
                                {role.description ? (
                                  <Text style={styles.roleOptionDesc}>
                                    {role.description}
                                  </Text>
                                ) : null}
                              </View>
                              {isSelected && (
                                <Ionicons
                                  name="checkmark"
                                  size={16}
                                  color="#2563EB"
                                />
                              )}
                            </Pressable>
                          );
                        })
                      )}
                    </View>
                  )}

                  {/* Cancel & Send Invite Buttons */}
                  <View style={styles.modalActionsRow}>
                    <Pressable
                      style={styles.cancelBtn}
                      onPress={() => {
                        if (!sendingInvite) {
                          setAddModalVisible(false);
                          resetForm();
                        }
                      }}
                      disabled={sendingInvite}
                    >
                      <Text style={styles.cancelBtnText}>Cancel</Text>
                    </Pressable>

                    <Pressable
                      style={[
                        styles.createBtn,
                        sendingInvite && { opacity: 0.65 },
                      ]}
                      onPress={handleInviteUser}
                      disabled={sendingInvite}
                    >
                      {sendingInvite ? (
                        <ActivityIndicator size="small" color="#FFFFFF" />
                      ) : (
                        <Text style={styles.createBtnText}>Send Invite</Text>
                      )}
                    </Pressable>
                  </View>
                </ScrollView>
              </View>
            </TouchableWithoutFeedback>
          </KeyboardAvoidingView>
        </SafeAreaView>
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
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 4,
    paddingBottom: 100,
  },
  pageHeading: {
    fontSize: 16,
    fontWeight: '700',
    color: '#0F172A',
  },
  pageSubtext: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 14,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 10,
    paddingHorizontal: 12,
    height: 40,
    gap: 8,
    marginBottom: 16,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    color: '#0F172A',
  },
  usersSectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  usersSectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  usersSectionSub: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 2,
    marginBottom: 12,
  },
  emptyText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
    marginTop: 28,
  },
  usersList: {
    gap: 10,
  },
  userCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  initialsCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#EFF6FF',
    alignItems: 'center',
    justifyContent: 'center',
  },
  initialsText: {
    fontSize: 14,
    fontWeight: '700',
    color: '#2563EB',
  },
  userMiddle: {
    flex: 1,
  },
  userFullName: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  userHandle: {
    fontSize: 12,
    color: '#64748B',
    marginTop: 1,
  },
  badgeRoleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
  },
  statusPill: {
    paddingHorizontal: 10,
    paddingVertical: 2,
    borderRadius: 999,
    borderWidth: 1,
  },
  statusPillActive: {
    backgroundColor: '#DCFCE7',
    borderColor: '#16A34A',
  },
  statusPillPending: {
    backgroundColor: '#FEF3C7',
    borderColor: '#D97706',
  },
  statusPillInactive: {
    backgroundColor: '#F1F5F9',
    borderColor: '#94A3B8',
  },
  statusPillText: {
    fontSize: 10,
    fontWeight: '700',
  },
  statusTextActive: {
    color: '#15803D',
  },
  statusTextPending: {
    color: '#B45309',
  },
  statusTextInactive: {
    color: '#475569',
  },
  roleText: {
    fontSize: 11,
    fontWeight: '500',
    color: '#475569',
    flexShrink: 1,
  },
  userRight: {
    alignItems: 'flex-end',
    alignSelf: 'flex-end',
  },
  joinedLabel: {
    fontSize: 10,
    color: '#94A3B8',
  },
  joinedDate: {
    fontSize: 12,
    fontWeight: '600',
    color: '#0F172A',
    marginTop: 2,
  },
  fabBtn: {
    position: 'absolute',
    right: 20,
    bottom: 28,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    height: 44,
    borderRadius: 999,
    shadowColor: '#2563EB',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.25,
    shadowRadius: 8,
    elevation: 4,
  },
  fabBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  modalSafeArea: {
    flex: 1,
    backgroundColor: '#FFFFFF',
  },
  modalScrollContent: {
    paddingHorizontal: 18,
    paddingTop: 6,
    paddingBottom: 48,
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
  roleSelectTrigger: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    alignSelf: 'flex-start',
    minWidth: 170,
    height: 40,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  roleSelectText: {
    fontSize: 13,
    fontWeight: '500',
    color: '#0F172A',
    marginRight: 8,
  },
  roleOptionsBox: {
    marginTop: 8,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    backgroundColor: '#FFFFFF',
    overflow: 'hidden',
  },
  noRolesText: {
    padding: 12,
    fontSize: 12,
    color: '#64748B',
  },
  roleOptionItem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F1F5F9',
    gap: 8,
  },
  roleOptionItemActive: {
    backgroundColor: '#EFF6FF',
  },
  roleOptionTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#0F172A',
  },
  roleOptionDesc: {
    fontSize: 11,
    color: '#64748B',
    marginTop: 2,
  },
  modalActionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 16,
    marginTop: 48,
  },
  cancelBtn: {
    minWidth: 115,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#F1F5F9',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  cancelBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#475569',
  },
  createBtn: {
    minWidth: 125,
    height: 40,
    borderRadius: 10,
    backgroundColor: '#2563EB',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
  },
  createBtnText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});