import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ClapperLogo } from '@/components/clapper-logo';
import { Cinema } from '@/constants/theme';
import { useAuth } from '@/lib/auth';

export default function AuthScreen() {
  const { signIn, signUp, cloud } = useAuth();
  const [mode, setMode] = useState<'signin' | 'signup'>('signup');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    if (busy) return;
    setError(null);
    setBusy(true);
    try {
      const err =
        mode === 'signup'
          ? await signUp(username, email, password)
          : await signIn(email, password);
      if (err) setError(err);
    } catch {
      setError('Something went wrong. Try again.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom', 'left', 'right']}>
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={styles.content}>
          <View style={styles.logoRow}>
            <ClapperLogo size={72} />
          </View>
          <Text style={styles.brand}>SHOWRUNNER</Text>
          <Text style={styles.tagline}>Track every show you watch.</Text>

          <View style={styles.modeRow}>
            <Pressable
              onPress={() => {
                setMode('signin');
                setError(null);
              }}
              style={[styles.modeBtn, mode === 'signin' && styles.modeBtnActive]}>
              <Text style={[styles.modeText, mode === 'signin' && styles.modeTextActive]}>
                Sign in
              </Text>
            </Pressable>
            <Pressable
              onPress={() => {
                setMode('signup');
                setError(null);
              }}
              style={[styles.modeBtn, mode === 'signup' && styles.modeBtnActive]}>
              <Text style={[styles.modeText, mode === 'signup' && styles.modeTextActive]}>
                Create account
              </Text>
            </Pressable>
          </View>

          {mode === 'signup' && (
            <>
              <Text style={styles.label}>Username</Text>
              <TextInput
                value={username}
                onChangeText={setUsername}
                placeholder="e.g. cinephile99"
                placeholderTextColor={Cinema.textMuted}
                autoCapitalize="none"
                autoCorrect={false}
                style={styles.input}
              />
            </>
          )}

          <Text style={styles.label}>Email</Text>
          <TextInput
            value={email}
            onChangeText={setEmail}
            placeholder="you@example.com"
            placeholderTextColor={Cinema.textMuted}
            keyboardType="email-address"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          <Text style={styles.label}>Password</Text>
          <TextInput
            value={password}
            onChangeText={setPassword}
            placeholder={mode === 'signup' ? 'At least 4 characters' : 'Your password'}
            placeholderTextColor={Cinema.textMuted}
            secureTextEntry
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.input}
          />

          {error && <Text style={styles.error}>{error}</Text>}

          <Pressable
            onPress={submit}
            disabled={busy}
            style={({ pressed }) => [
              styles.submitBtn,
              (pressed || busy) && styles.submitBtnPressed,
            ]}>
            {busy ? (
              <ActivityIndicator color={Cinema.background} />
            ) : (
              <Text style={styles.submitText}>
                {mode === 'signup' ? 'Create account' : 'Sign in'}
              </Text>
            )}
          </Pressable>

          <Text style={styles.note}>
            {cloud
              ? 'Your ratings, diary, watchlist and episode progress sync to your account across devices.'
              : 'Cloud sync is not configured yet (see .env.example) — accounts are stored on this device for now.'}
          </Text>
        </View>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Cinema.background },
  flex: { flex: 1 },
  content: { flex: 1, justifyContent: 'center', paddingHorizontal: 24, paddingVertical: 32 },
  logoRow: { flexDirection: 'row', marginBottom: 16 },
  brand: {
    color: Cinema.text,
    fontSize: 30,
    fontWeight: '800',
    letterSpacing: 1.5,
  },
  tagline: { color: Cinema.textSecondary, fontSize: 14, marginTop: 6, marginBottom: 28 },
  modeRow: {
    flexDirection: 'row',
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    padding: 4,
    marginBottom: 22,
  },
  modeBtn: { flex: 1, borderRadius: 9, paddingVertical: 9, alignItems: 'center' },
  modeBtnActive: { backgroundColor: Cinema.blue },
  modeText: { color: Cinema.textSecondary, fontSize: 13, fontWeight: '700' },
  modeTextActive: { color: Cinema.text },
  label: {
    color: Cinema.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: 6,
    marginTop: 14,
  },
  input: {
    backgroundColor: Cinema.card,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 12,
    color: Cinema.text,
    fontSize: 15,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  error: { color: Cinema.sky, fontSize: 13, marginTop: 12 },
  submitBtn: {
    backgroundColor: Cinema.blue,
    borderRadius: 12,
    paddingVertical: 14,
    alignItems: 'center',
    marginTop: 22,
  },
  submitBtnPressed: { opacity: 0.7 },
  submitText: { color: Cinema.text, fontSize: 15, fontWeight: '800' },
  note: { color: Cinema.textMuted, fontSize: 12, lineHeight: 17, marginTop: 18, textAlign: 'center' },
});
