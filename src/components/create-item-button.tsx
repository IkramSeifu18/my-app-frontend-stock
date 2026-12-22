import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, Text } from 'react-native';

type CreateItemButtonProps = {
  title: string;
  onPress?: () => void;
};

export default function CreateItemButton({
  title,
  onPress,
}: CreateItemButtonProps) {
  return (
    <Pressable style={styles.button} onPress={onPress}>
      <Ionicons name="add" size={20} color="#FFFFFF" />
      <Text style={styles.text}>{title}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    alignSelf: 'flex-end',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#2563EB',
    paddingHorizontal: 18,
    paddingVertical: 12,
    borderRadius: 20,
    gap: 8,
    position: 'absolute',
    bottom: 120,
    right: 30,
  },
  text: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
});