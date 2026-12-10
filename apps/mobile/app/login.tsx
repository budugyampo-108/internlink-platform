import { useState } from 'react';
import { ActivityIndicator, Image, KeyboardAvoidingView, Platform, Pressable, SafeAreaView, ScrollView, Text, TextInput, View } from 'react-native';
import { useAuth } from '../src/auth';

export default function Login() {
  const { signIn } = useAuth();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit() {
    if (!email.includes('@') || password.length < 1) return setError('Enter your email and password.');
    setBusy(true); setError('');
    try { await signIn(email.trim().toLowerCase(), password); }
    catch (e) { setError(e instanceof Error ? e.message : 'Could not sign in'); }
    finally { setBusy(false); }
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: '#eef2ff' }}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <ScrollView contentContainerStyle={{ flexGrow: 1, padding: 20, justifyContent: 'center' }} keyboardShouldPersistTaps="handled">
          <View style={{ alignItems: 'center', marginBottom: 18 }}>
            <Image
              source={require('../assets/pu-logo.jpg')}
              accessibilityLabel="Pentecost University logo"
              style={{ width: 88, height: 88, borderRadius: 44, borderWidth: 2, borderColor: '#e5e7eb', backgroundColor: '#fff' }}
              resizeMode="cover"
            />
            <Text accessibilityRole="header" style={{ fontSize: 32, fontWeight: '800', color: '#0f172a', marginTop: 14 }}>InternLink</Text>
            <Text style={{ color: '#334155', marginTop: 4, textAlign: 'center', fontWeight: '600' }}>Pentecost University</Text>
            <Text style={{ color: '#475569', marginTop: 6, textAlign: 'center', lineHeight: 22 }}>Find internships, manage applications, and stay connected wherever you are.</Text>
          </View>

          <View style={{ backgroundColor: '#ffffff', borderRadius: 24, padding: 20, gap: 12, shadowColor: '#0f172a', shadowOpacity: 0.08, shadowRadius: 18, elevation: 4 }}>
            <Text style={{ fontSize: 20, fontWeight: '800', color: '#0f172a' }}>Welcome back</Text>
            <Text style={{ color: '#64748b', marginTop: -4, marginBottom: 4 }}>Sign in as a student or organization representative.</Text>

            <Text accessibilityRole="text" style={{ fontWeight: '700', color: '#1e293b' }}>Email address</Text>
            <TextInput accessibilityLabel="Email" autoCapitalize="none" keyboardType="email-address" value={email} onChangeText={setEmail} placeholder="you@example.com" placeholderTextColor="#94a3b8"
              style={{ borderWidth: 1, borderColor: '#dbe3f0', backgroundColor: '#f8fafc', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, minHeight: 52, fontSize: 16, color: '#0f172a' }} />

            <Text accessibilityRole="text" style={{ fontWeight: '700', color: '#1e293b' }}>Password</Text>
            <TextInput accessibilityLabel="Password" secureTextEntry value={password} onChangeText={setPassword} placeholder="Enter your password" placeholderTextColor="#94a3b8"
              style={{ borderWidth: 1, borderColor: '#dbe3f0', backgroundColor: '#f8fafc', borderRadius: 14, paddingHorizontal: 14, paddingVertical: 14, minHeight: 52, fontSize: 16, color: '#0f172a' }} />

            {error ? <View style={{ backgroundColor: '#fef2f2', borderRadius: 12, padding: 12, borderWidth: 1, borderColor: '#fecaca' }}><Text accessibilityRole="alert" style={{ color: '#b91c1c', lineHeight: 20 }}>{error}</Text></View> : null}

            <Pressable accessibilityRole="button" accessibilityLabel="Sign in" onPress={submit} disabled={busy}
              style={({ pressed }) => ({ backgroundColor: busy ? '#818cf8' : '#4338ca', padding: 16, borderRadius: 14, minHeight: 52, alignItems: 'center', marginTop: 4, transform: [{ scale: pressed ? 0.99 : 1 }] })}>
              {busy ? <ActivityIndicator color="#fff" /> : <Text style={{ color: '#fff', fontWeight: '800', fontSize: 16 }}>Sign in</Text>}
            </Pressable>

            <Text style={{ color: '#64748b', fontSize: 12, textAlign: 'center', lineHeight: 18, marginTop: 4 }}>
              By signing in you agree to use InternLink responsibly. Password recovery is available on the web app.
            </Text>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}
