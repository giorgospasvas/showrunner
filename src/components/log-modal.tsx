import { useEffect, useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Cinema } from '@/constants/theme';
import { useStore } from '@/lib/store';
import type { TVMazeShow } from '@/lib/types';
import { StarRating } from './star-rating';

interface LogModalProps {
  visible: boolean;
  show: TVMazeShow | null;
  onClose: () => void;
}

function todayISO() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function LogModal({ visible, show, onClose }: LogModalProps) {
  const { addDiaryEntry, getRating } = useStore();
  const [watchedDate, setWatchedDate] = useState(todayISO());
  const [rating, setRating] = useState(0);
  const [review, setReview] = useState('');
  const [rewatch, setRewatch] = useState(false);

  useEffect(() => {
    if (visible && show) {
      // Reset the form each time the modal opens
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setWatchedDate(todayISO());
      setRating(getRating(show.id) ?? 0);
      setReview('');
      setRewatch(false);
    }
  }, [visible, show, getRating]);

  const handleSave = () => {
    if (!show) return;
    const date = /^\d{4}-\d{2}-\d{2}$/.test(watchedDate) ? watchedDate : todayISO();
    const added = addDiaryEntry(
      {
        showId: show.id,
        showName: show.name,
        poster: show.image?.medium ?? show.image?.original ?? null,
        watchedDate: date,
        rating: rating > 0 ? rating : null,
        review: review.trim(),
        rewatch,
      },
      show
    );
    if (!added) {
      Alert.alert(
        'Already logged',
        `You already logged "${show.name}" for ${date}. A series can only be logged once per day — choose a different date (e.g. for a rewatch).`
      );
      return;
    }
    onClose();
  };

  if (!show) return null;

  const ratingLabel = rating === 0 ? 'No rating' : `${rating.toFixed(1)} / 10`;

  return (
    <Modal visible={visible} animationType="slide" transparent onRequestClose={onClose}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}>
        <View style={styles.backdrop}>
          <Pressable style={styles.backdropTap} onPress={onClose} />
          <SafeAreaView edges={['bottom']} style={styles.sheet}>
            <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
              <View style={styles.handle} />
              <Text style={styles.title}>Log “{show.name}”</Text>
              <Text style={styles.subtitle}>Add to your diary</Text>

              <Text style={styles.label}>Watched date</Text>
              <TextInput
                value={watchedDate}
                onChangeText={setWatchedDate}
                placeholder="YYYY-MM-DD"
                placeholderTextColor={Cinema.textMuted}
                style={styles.input}
                autoCorrect={false}
                autoCapitalize="none"
              />

              <Text style={styles.label}>Your rating</Text>
              <View style={styles.rowBetween}>
                <StarRating value={rating} onChange={setRating} size={27} />
                <Text style={styles.ratingValue}>{ratingLabel}</Text>
              </View>

              <Text style={styles.label}>Review</Text>
              <TextInput
                value={review}
                onChangeText={setReview}
                placeholder="Write a short review…"
                placeholderTextColor={Cinema.textMuted}
                style={[styles.input, styles.reviewInput]}
                multiline
                textAlignVertical="top"
              />

              <View style={styles.rowBetween}>
                <Text style={styles.labelNoMargin}>Rewatch</Text>
                <Switch
                  value={rewatch}
                  onValueChange={setRewatch}
                  trackColor={{ false: '#223355', true: Cinema.blue }}
                  thumbColor={rewatch ? '#FFFFFF' : '#9AA5B8'}
                />
              </View>

              <Pressable onPress={handleSave} style={({ pressed }) => [styles.saveBtn, pressed && styles.pressed]}>
                <Text style={styles.saveBtnText}>Save to diary</Text>
              </Pressable>
              <Pressable onPress={onClose} style={styles.cancelBtn}>
                <Text style={styles.cancelBtnText}>Cancel</Text>
              </Pressable>
            </ScrollView>
          </SafeAreaView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.6)', justifyContent: 'flex-end' },
  backdropTap: { flex: 1 },
  sheet: {
    backgroundColor: Cinema.card,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    borderTopWidth: 1,
    borderColor: Cinema.border,
    maxHeight: '88%',
  },
  content: { padding: 20, paddingBottom: 28 },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 999,
    backgroundColor: '#2A3A5C',
    alignSelf: 'center',
    marginBottom: 16,
  },
  title: { color: Cinema.text, fontSize: 18, fontWeight: '700' },
  subtitle: { color: Cinema.textSecondary, fontSize: 13, marginTop: 2, marginBottom: 16 },
  label: { color: Cinema.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6, marginTop: 16, marginBottom: 8 },
  labelNoMargin: { color: Cinema.textSecondary, fontSize: 12, fontWeight: '700', textTransform: 'uppercase', letterSpacing: 0.6 },
  input: {
    backgroundColor: Cinema.background,
    borderWidth: 1,
    borderColor: Cinema.border,
    borderRadius: 10,
    color: Cinema.text,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 15,
  },
  reviewInput: { minHeight: 96 },
  rowBetween: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 8,
  },
  ratingValue: { color: Cinema.blue, fontWeight: '700', fontSize: 14 },
  saveBtn: {
    marginTop: 24,
    backgroundColor: Cinema.blue,
    borderRadius: 12,
    paddingVertical: 12,
    alignItems: 'center',
  },
  saveBtnText: { color: Cinema.background, fontWeight: '800', fontSize: 15 },
  cancelBtn: { marginTop: 10, paddingVertical: 10, alignItems: 'center' },
  cancelBtnText: { color: Cinema.textSecondary, fontWeight: '600' },
  pressed: { opacity: 0.8 },
});
