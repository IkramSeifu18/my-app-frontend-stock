import { apiRequest } from '@/constants/api';
import { useState } from 'react';

import {
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';

import { Link } from 'expo-router';

export default function RegisterScreen() {
  const [organizationName, setOrganizationName] = useState('');
  const [workspaceCode, setWorkspaceCode] = useState('');
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  const handleRegister = async () => {
  if (!organizationName.trim()) {
  alert('Please enter your organization name');
  return;
}

if (!workspaceCode.trim()) {
  alert('Please enter your workspace code');
  return;
}

if (!firstName.trim()) {
  alert('Please enter your first name');
  return;
}

if (!lastName.trim()) {
  alert('Please enter your last name');
  return;
}

if (!email.trim()) {
  alert('Please enter your email address');
  return;
}

if (!password.trim()) {
  alert('Please enter your password');
  return;
}

  if (!email.includes('@')) {
    alert('Please enter a valid email address');
    return;
  }

  if (password.length < 8) {
    alert('Password must be at least 8 characters');
    return;
  }

  try {
  const result = await apiRequest('/register', 'POST', {
    organization_name: organizationName.trim(),
    workspace_code: workspaceCode.trim(),
    admin_first_name: firstName.trim(),
    admin_last_name: lastName.trim(),
    admin_email: email.trim(),
    admin_password: password,
  });

  console.log('Registration successful:', result);
  alert('Registration successful!');
} catch (error) {
  console.log('Registration error:', error);
  console.log('Error message:', error instanceof Error ? error.message : String(error));
  alert(error instanceof Error ? error.message : String(error));
}
};
  return (
    <ScrollView
      style={styles.container}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
    >
      {/* Header */}
      <View style={styles.header}>
        <Text style={styles.title}>Create your account</Text>
        <Text style={styles.subtitle}>
          Get started with your organization
        </Text>
      </View>

      {/* Registration Form */}
      <View style={styles.form}>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Organization Name</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter organization name"
            placeholderTextColor="#94A3B8"
            value={organizationName}
            onChangeText={setOrganizationName}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Workspace Code</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. bravo-tissue"
            placeholderTextColor="#94A3B8"
            autoCapitalize="none"
            value={workspaceCode}
            onChangeText={setWorkspaceCode}
          />
        </View>

        <View style={styles.nameRow}>
          <View style={styles.nameInput}>
            <Text style={styles.label}>First Name</Text>
            <TextInput
              style={styles.input}
              placeholder="First name"
              placeholderTextColor="#94A3B8"
              value={firstName}
              onChangeText={setFirstName}
            />
          </View>

          <View style={styles.nameInput}>
            <Text style={styles.label}>Last Name</Text>
            <TextInput
              style={styles.input}
              placeholder="Last name"
              placeholderTextColor="#94A3B8"
              value={lastName}
              onChangeText={setLastName}
            />
          </View>
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Email Address</Text>
          <TextInput
            style={styles.input}
            placeholder="Enter your email"
            placeholderTextColor="#94A3B8"
            keyboardType="email-address"
            autoCapitalize="none"
            value={email}
            onChangeText={setEmail}
          />
        </View>

        <View style={styles.inputGroup}>
          <Text style={styles.label}>Password</Text>
          <TextInput
            style={styles.input}
            placeholder="Create a password"
            placeholderTextColor="#94A3B8"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </View>

        {/* Create Account Button */}
        <TouchableOpacity
  style={styles.registerButton}
  onPress={handleRegister}
>
  <Text style={styles.buttonText}>Create Account</Text>
</TouchableOpacity>

      </View>

      {/* Footer */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Already have an account?{' '}
          <Link href="/login" style={styles.loginLink}>
            Sign in
          </Link>
        </Text>
      </View>

    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  content: {
    paddingHorizontal: 28,
    paddingTop: 65,
    paddingBottom: 40,
  },
  header: {
    alignItems: 'center',
    marginBottom: 30,
  },
  title: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 14,
    color: '#64748B',
    marginTop: 12,
  },
  form: {
    width: '100%',
  },
  inputGroup: {
    marginBottom: 18,
  },
  label: {
    fontSize: 14,
    color: '#334155',
    marginBottom: 6,
  },
  input: {
    height: 42,
    backgroundColor: '#FFFFFF',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 9,
    paddingHorizontal: 14,
    fontSize: 14,
    color: '#0F172A',
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    marginBottom: 18,
  },
  nameInput: {
    flex: 1,
  },
  registerButton: {
    height: 42,
    backgroundColor: '#2563EB',
    borderRadius: 9,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
    elevation: 2,
  },
  buttonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  footer: {
    alignItems: 'center',
    marginTop: 28,
  },
  footerText: {
    fontSize: 14,
    color: '#64748B',
  },
  loginLink: {
    color: '#2563EB',
    textDecorationLine: 'underline',
  },
});
